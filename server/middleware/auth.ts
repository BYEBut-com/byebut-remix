/**
 * Express Authentication Middleware
 * 
 * Handles user authentication (Supabase JWT) and authorization (role checking).
 * 
 * Task: 1.10 Create auth middleware for Express
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.2 API Authentication
 */

import { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';
import { logger } from '../services/logger';

// ============================================
// TYPES
// ============================================

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role?: string;
    metadata?: Record<string, any>;
  };
  jwt?: string;
  accountId?: string;
}



// ============================================
// SUPABASE ADMIN CLIENT (Server-side)
// ============================================

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRole) {
  throw new Error(
    'Missing Supabase configuration. ' +
    'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'
  );
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRole, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
  global: {
    headers: {
      'X-Client-Info': 'byebut-api/1.0.0',
    },
  },
});

// ============================================
// MIDDLEWARE: EXTRACT JWT
// ============================================

/**
 * Extract and validate JWT from Authorization header
 * 
 * Expected format: "Bearer <jwt>"
 * 
 * Sets req.jwt if valid, otherwise returns 401
 */
export function extractJWT() {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      logger.debug('Missing or malformed Authorization header');
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Missing or invalid JWT',
      });
      return;
    }

    const token = authHeader.substring(7); // Remove "Bearer " prefix
    req.jwt = token;
    next();
  };
}

// ============================================
// MIDDLEWARE: AUTHENTICATE USER
// ============================================

/**
 * Authenticate user from JWT
 * 
 * Validates JWT against Supabase and extracts user info.
 * Sets req.user with authenticated user data.
 * 
 * Requires extractJWT() to be called first
 * 
 * @example
 * app.get('/api/dashboard', extractJWT(), authenticateUser(), (req, res) => {
 *   const userId = req.user.id;
 *   // ...
 * });
 */
export function authenticateUser() {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.jwt) {
      logger.warn('No JWT found in request');
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Missing JWT token',
      });
      return;
    }

    try {
      const {
        data: { user },
        error,
      } = await supabaseAdmin.auth.getUser(req.jwt);

      if (error || !user) {
        logger.warn('Invalid JWT token:', { message: error?.message });
        res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid or expired JWT',
        });
        return;
      }

      req.user = {
        id: user.id,
        email: user.email || '',
        metadata: user.user_metadata,
      };

      logger.debug(`✓ User authenticated: ${user.id}`);
      next();
    } catch (error) {
      logger.error('JWT verification failed:', { error: String(error) });
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication failed',
      });
      return;
    }
  };
}

// ============================================
// MIDDLEWARE: REQUIRE ACCOUNT ACCESS
// ============================================

/**
 * Verify user has access to account
 * 
 * Checks RLS policies by querying account_members table.
 * Sets req.accountId for route use.
 * 
 * Requires authenticateUser() to be called first
 * 
 * @param getRoleRequired - Optional function to get required role from request
 * 
 * @example
 * app.get('/api/accounts/:id', 
 *   extractJWT(), 
 *   authenticateUser(), 
 *   requireAccountAccess(),
 *   (req, res) => { ... }
 * );
 */
export function requireAccountAccess(
  getRoleRequired?: (req: AuthenticatedRequest) => string[]
) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      logger.warn('No user found in request (authenticateUser not called?)');
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User not authenticated',
      });
    }

    const accountId = req.params.id || req.body.account_id;
    if (!accountId) {
      logger.warn('No account ID provided');
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id is required',
      });
    }

    try {
      // Query account_members table to verify access
      const { data: membership, error } = await supabaseAdmin
        .from('account_members')
        .select('member_role, status')
        .eq('account_id', accountId)
        .eq('user_id', req.user.id)
        .eq('status', 'active')
        .single();

      if (error || !membership) {
        logger.warn(
          `User ${req.user.id} does not have access to account ${accountId}`
        );
        return res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have access to this account',
        });
      }

      // Check role if required
      const rolesRequired = getRoleRequired?.(req);
      if (rolesRequired && !rolesRequired.includes(membership.member_role)) {
        logger.warn(
          `User ${req.user.id} has role '${membership.member_role}' but required roles are: ${rolesRequired.join(', ')}`
        );
        return res.status(403).json({
          error: 'Forbidden',
          message: `This operation requires one of these roles: ${rolesRequired.join(', ')}`,
        });
      }

      req.accountId = accountId;
      logger.debug(
        `✓ User ${req.user.id} verified for account ${accountId} (role: ${membership.member_role})`
      );
      next();
    } catch (error) {
      logger.error('Account access verification failed:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to verify account access',
      });
    }
  };
}

// ============================================
// MIDDLEWARE: ERROR HANDLING
// ============================================

/**
 * Compose multiple auth middleware
 * 
 * @example
 * const middleware = composeAuthMiddleware({
 *   extractJWT: true,
 *   authenticate: true,
 *   requireAccountAccess: { getRoleRequired: () => ['owner', 'admin'] }
 * });
 * 
 * app.post('/api/accounts/:id', ...middleware, (req, res) => { ... });
 */
export function composeAuthMiddleware(options: {
  extractJWT?: boolean;
  authenticate?: boolean;
  requireAccountAccess?: boolean | { getRoleRequired?: (req: AuthenticatedRequest) => string[] };
}) {
  const middleware = [];

  if (options.extractJWT) {
    middleware.push(extractJWT());
  }

  if (options.authenticate) {
    middleware.push(authenticateUser());
  }

  if (options.requireAccountAccess) {
    const getRoleRequired = 
      typeof options.requireAccountAccess === 'object'
        ? options.requireAccountAccess.getRoleRequired
        : undefined;
    middleware.push(requireAccountAccess(getRoleRequired));
  }

  return middleware;
}

// ============================================
// AUTHORIZATION HELPERS
// ============================================

/**
 * Check if user is account owner
 * 
 * @param userId - User ID to check
 * @param accountId - Account ID
 * 
 * @returns true if user is owner
 */
export async function isAccountOwner(userId: string, accountId: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('accounts')
      .select('owner_id')
      .eq('id', accountId)
      .single();

    if (error || !data) {
      return false;
    }

    return data.owner_id === userId;
  } catch (error) {
    logger.error('Failed to check account owner:', error);
    return false;
  }
}

/**
 * Check if user has specific role in account
 * 
 * @param userId - User ID
 * @param accountId - Account ID
 * @param role - Role to check
 * 
 * @returns true if user has the role
 */
export async function hasAccountRole(
  userId: string,
  accountId: string,
  role: string
): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('account_members')
      .select('member_role')
      .eq('account_id', accountId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (error || !data) {
      return false;
    }

    return data.member_role === role;
  } catch (error) {
    logger.error('Failed to check account role:', error);
    return false;
  }
}

/**
 * Check if user has any of multiple roles
 * 
 * @param userId - User ID
 * @param accountId - Account ID
 * @param roles - Array of roles to check
 * 
 * @returns true if user has any of the roles
 */
export async function hasAnyAccountRole(
  userId: string,
  accountId: string,
  roles: string[]
): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('account_members')
      .select('member_role')
      .eq('account_id', accountId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (error || !data) {
      return false;
    }

    return roles.includes(data.member_role);
  } catch (error) {
    logger.error('Failed to check account roles:', error);
    return false;
  }
}

// ============================================
// CONVENIENCE EXPORTS (for legacy imports)
// ============================================

// Combined middleware for most common case
export const requireAuth = [extractJWT(), authenticateUser()];

// Auth with admin requirement (checks user_metadata.role === 'admin')
export const requireAdmin = [
  extractJWT(),
  authenticateUser(),
  (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const role = req.user.metadata?.role || req.user.role;
    if (role !== 'admin') {
      logger.warn(`User ${req.user.id} attempted admin-only route`);
      return res.status(403).json({ 
        error: 'Forbidden', 
        message: 'Admin access required' 
      });
    }
    next();
  }
];

// Optional auth (doesn't fail if no JWT)
export const optionalAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // No auth header, continue without user
    return next();
  }

  const token = authHeader.substring(7);
  req.jwt = token;

  // Try to authenticate, but don't fail if invalid
  supabaseAdmin.auth.getUser(token)
    .then(({ data: { user }, error }) => {
      if (user && !error) {
        req.user = {
          id: user.id,
          email: user.email || '',
          metadata: user.user_metadata,
        };
      }
      next();
    })
    .catch(() => next()); // Silently continue on error
};

// ============================================
// EXPORT
// ============================================

export const authMiddleware = {
  extractJWT,
  authenticateUser,
  requireAccountAccess,
  compose: composeAuthMiddleware,
  isOwner: isAccountOwner,
  hasRole: hasAccountRole,
  hasAnyRole: hasAnyAccountRole,
};

export default authMiddleware;
