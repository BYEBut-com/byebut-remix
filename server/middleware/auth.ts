/**
 * Express Authentication Middleware
 *
 * Handles user authentication (Supabase JWT) and authorization (role checking).
 *
 * Task: 1.10 Create auth middleware for Express
 * Spec: specs/unified-platform-dashboard/design.md §6.2 API Authentication
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger';
import { supabaseAdmin, verifySupabaseToken } from '../services/supabaseClient.js';

// Constants
const AUTH_HEADER = 'authorization';
const BEARER_PREFIX = 'Bearer ';
const SESSION_COOKIE = 'byebut_session';
const SESSION_COOKIE_REGEX = /(?:^|;\s*)byebut_session=([^;]+)/;
const TOKEN_SOURCE_HEADER = 'header';
const TOKEN_SOURCE_COOKIE = 'cookie';

// ============================================
// TYPES
// ============================================

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    aud?: string;
    role?: string;
    metadata?: Record<string, unknown>;
    app_metadata?: Record<string, unknown>;
    user_metadata?: Record<string, unknown>;
  };
  jwt?: string;
  accountId?: string;
}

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
    const authHeader = req.headers[AUTH_HEADER];
    const cookieHeader = req.headers.cookie || '';
    const sessionCookieMatch = cookieHeader.match(SESSION_COOKIE_REGEX);
    const cookieValue = sessionCookieMatch?.[1];
    const tokenFromCookie = cookieValue ? decodeURIComponent(cookieValue) : null;

    const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : tokenFromCookie;

    if (!token) {
      logger.debug('Missing or malformed Authorization header or byebut_session cookie');
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Missing credentials',
      });
      return;
    }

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
      const user = await verifySupabaseToken(req.jwt);

      if (!user) {
        logger.warn('Invalid JWT token');
        res.status(401).json({
          error: 'UNAUTHORIZED',
          message: 'Invalid or expired token',
        });
        return;
      }

      req.user = {
        id: user.id,
        email: user.email || '',
        aud: user.aud,
        role: user.role,
        app_metadata: user.app_metadata,
        user_metadata: user.user_metadata,
      };
      Object.defineProperty(req.user, 'metadata', {
        value: user.user_metadata,
        enumerable: false,
      });

      logger.debug(`✓ User authenticated: ${user.id}`);
      next();
    } catch (error) {
      logger.error('JWT verification failed:', { error: String(error) });
      res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: 'Authentication service unavailable',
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
export function requireAccountAccess(getRoleRequired?: (req: AuthenticatedRequest) => string[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      logger.warn('No user found in request (authenticateUser not called?)');
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User not authenticated',
      });
    }

    const accountId =
      req.params.id ||
      req.body.account_id ||
      (typeof req.query.account_id === 'string' ? req.query.account_id : undefined);
    if (typeof accountId !== 'string' || !accountId) {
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
        logger.warn(`User ${req.user.id} does not have access to account ${accountId}`);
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
      return next();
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
export const requireAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  let authenticated = false;

  extractJWT()(req, res, () => {
    authenticated = true;
  });
  if (!authenticated) return;

  await authenticateUser()(req, res, next);
};

// Auth with admin requirement (checks user_metadata.role === 'admin')
export const requireAdmin = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  // Mismo criterio que requireAuthDevBypass: en desarrollo local el rol
  // admin se bypasea para no friccionar el trabajo diario. Nunca en prod.
  if (process.env.NODE_ENV === 'development') {
    req.user = {
      id: 'dev-admin-local',
      email: 'dev@byebut.local',
      role: 'admin',
      app_metadata: { role: 'admin' },
    } as AuthenticatedRequest['user'];
    return next();
  }

  // super_admin incluido: el frontend (isInternalAdmin) y los ADMIN_TOPICS
  // del websocketServer ya lo reconocen como admin del Control Center.
  const isAdminRole = (role: unknown) =>
    role === 'admin' || role === 'super_admin' || role === 'owner';

  if (req.user) {
    const role = req.user.app_metadata?.role || req.user.role || req.user.metadata?.role;
    if (isAdminRole(role)) {
      next();
      return;
    }
    res.status(403).json({ error: 'FORBIDDEN', message: 'Admin role required' });
    return;
  }

  let authenticated = false;

  extractJWT()(req, res, () => {
    authenticated = true;
  });
  if (!authenticated) return;

  await authenticateUser()(req, res, () => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const role = req.user.app_metadata?.role || req.user.role || req.user.metadata?.role;
    if (!isAdminRole(role)) {
      logger.warn(`User ${req.user.id} attempted admin-only route`);
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Admin role required',
      });
      return;
    }
    next();
  });
};

// Optional auth (doesn't fail if no JWT)
export const optionalAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  const cookieHeader = req.headers.cookie || '';
  const sessionCookieMatch = cookieHeader.match(/(?:^|;\s*)byebut_session=([^;]+)/);
  const cookieValue = sessionCookieMatch?.[1];
  const tokenFromCookie = cookieValue ? decodeURIComponent(cookieValue) : null;

  const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : tokenFromCookie;

  if (!token) {
    // No auth header or cookie, continue without user
    return next();
  }

  req.jwt = token;

  // Try to authenticate, but don't fail if invalid
  try {
    const user = await verifySupabaseToken(token);
    if (user) {
      req.user = {
        id: user.id,
        email: user.email || '',
        aud: user.aud,
        role: user.role,
        app_metadata: user.app_metadata,
        user_metadata: user.user_metadata,
      };
      Object.defineProperty(req.user, 'metadata', {
        value: user.user_metadata,
        enumerable: false,
      });
    }
  } catch {
    // Optional auth never blocks the request.
  }
  next();
};

export function requireRole(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'User not authenticated' });
      return;
    }

    const role =
      [req.user.app_metadata?.role, req.user.role, req.user.metadata?.role].find(
        (candidate): candidate is string => typeof candidate === 'string'
      ) || 'user';
    if (!roles.includes(role)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: `Requires one of roles: ${roles.join(', ')}`,
      });
      return;
    }

    next();
  };
}

// ============================================
// EXPORT
// ============================================

// Auth with development bypass (for local development without auth)
export const requireAuthDevBypass = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  // Bypass auth in development mode — but honor a real Bearer token when present
  // so E2E flows can exercise authenticated paths with real users.
  // NODE_ENV puede no estar seteado en Windows dev; usar !production como fallback
  const isDev = process.env.NODE_ENV !== 'production';
  if (isDev && !req.headers.authorization) {
    logger.debug('Development mode: auth bypassed');
    // Set a mock user for development
    req.user = {
      id: 'dev-user-123',
      email: 'dev@byebut.local',
      role: 'admin',
    };
    return next();
  }

  // In production, use regular auth
  let authenticated = false;

  extractJWT()(req, res, () => {
    authenticated = true;
  });
  if (!authenticated) return;

  await authenticateUser()(req, res, next);
};

// Extract JWT with development bypass
export function extractJWTDevBypass() {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    // Bypass in development mode
    if (process.env.NODE_ENV === 'development') {
      logger.debug('Development mode: JWT extraction bypassed');
      req.jwt = 'dev-jwt-token';
      return next();
    }

    // In production, use regular JWT extraction
    extractJWT()(req, res, next);
  };
}

// Authenticate user with development bypass
export function authenticateUserDevBypass() {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    // Bypass in development mode
    if (process.env.NODE_ENV === 'development') {
      logger.debug('Development mode: user authentication bypassed');
      req.user = {
        id: 'dev-user-123',
        email: 'dev@byebut.local',
        role: 'admin',
      };
      return next();
    }

    // In production, use regular authentication
    await authenticateUser()(req, res, next);
  };
}

export const authMiddleware = {
  extractJWT,
  authenticateUser,
  requireAccountAccess,
  compose: composeAuthMiddleware,
  isOwner: isAccountOwner,
  hasRole: hasAccountRole,
  hasAnyRole: hasAnyAccountRole,
  requireAuthDevBypass,
};

export default authMiddleware;
