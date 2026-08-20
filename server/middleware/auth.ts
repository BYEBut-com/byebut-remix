/**
 * ByeBut Backend - Auth Middleware (Supabase JWT)
 *
 * Verifies Supabase JWT tokens on protected routes.
 * Uses the service_role client to validate tokens without RLS bypass.
 *
 * Usage:
 *   import { requireAuth } from './middleware/auth';
 *   router.get('/protected', requireAuth, handler);
 */

import { Request, Response, NextFunction } from 'express';
import { verifySupabaseToken } from '../services/supabaseClient.js';

// Extend Express Request to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        aud: string;
        role: string;
        app_metadata?: Record<string, any>;
        user_metadata?: Record<string, any>;
      };
    }
  }
}

/**
 * Middleware que requiere un token JWT válido de Supabase
 * 
 * Verifica el token en el header Authorization y adjunta la información del usuario
 * al objeto request. Retorna 401 si el token falta o es inválido.
 * 
 * @param req - Objeto de solicitud Express
 * @param res - Objeto de respuesta Express
 * @param next - Función next de Express para continuar al siguiente middleware
 * @returns Promise<void>
 * 
 * @example
 * ```typescript
 * router.get('/protected', requireAuth, handler);
 * ```
 */
/**
 * Extrae el token de sesión del header Authorization o de la httpOnly cookie.
 * La cookie es el mecanismo principal (XSS-safe); el header queda para
 * clientes no-browser (device agents, tests).
 */
function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }
  const cookieToken = (req as Request & { cookies?: Record<string, string> }).cookies?.['byebut_session'];
  return cookieToken || null;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Missing credentials. Provide Authorization: Bearer <token> or the byebut_session cookie.',
      });
      return;
    }

    const user = await verifySupabaseToken(token);

    if (!user) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired token. Please login again.',
      });
      return;
    }

    // Attach user to request for downstream handlers
    req.user = {
      id: user.id,
      email: user.email || '',
      aud: user.aud || '',
      role: user.role || '',
      app_metadata: user.app_metadata,
      user_metadata: user.user_metadata,
    };

    next();
  } catch (error) {
    console.error('[Auth Middleware] Error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Authentication service error. Please try again.',
    });
  }
}

/**
 * Middleware: Optional auth - attaches user if token present, continues anyway
 */
export async function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractSessionToken(req);
    if (token) {
      const user = await verifySupabaseToken(token);
      if (user) {
        req.user = {
          id: user.id,
          email: user.email || '',
          aud: user.aud || '',
          role: user.role || '',
          app_metadata: user.app_metadata,
          user_metadata: user.user_metadata,
        };
      }
    }
    next();
  } catch {
    // Silently continue without user
    next();
  }
}

/**
 * Middleware: Requires specific role
 * Must be used AFTER requireAuth
 */
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
      return;
    }

    const userRole = req.user.role || req.user.app_metadata?.['role'] || 'user';
    if (!roles.includes(userRole)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: `Requires one of roles: ${roles.join(', ')}`,
        userRole,
      });
      return;
    }

    next();
  };
}

/**
 * Middleware: Requires admin role
 * Must be used AFTER requireAuth
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Authentication required',
    });
    return;
  }

  const userRole = req.user.role || req.user.app_metadata?.['role'] || 'user';
  if (userRole !== 'admin') {
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'Admin role required',
      userRole,
    });
    return;
  }

  next();
}
