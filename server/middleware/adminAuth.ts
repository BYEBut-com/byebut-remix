/**
 * Admin Authentication Middleware
 *
 * Protects routes that require admin, super_admin or owner role.
 * Only users with role 'admin', 'super_admin' or 'owner' can access protected routes.
 */

import type { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './auth.js';

/**
 * Middleware to require admin, super_admin or owner role
 *
 * @param req - Express request
 * @param res - Express response
 * @param next - Express next function
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = (req as AuthenticatedRequest).user;

  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  // Mismo criterio que requireAdmin de auth.ts: el rol puede vivir
  // en app_metadata.role (claim de Supabase), user.role o user_metadata.role.
  // super_admin incluido para alinear con el frontend (page.tsx
  // isInternalAdmin) y los ADMIN_TOPICS del websocketServer.
  const rawRole =
    user.app_metadata?.role ?? user.role ?? user.metadata?.role ?? user.user_metadata?.role;
  const role = typeof rawRole === 'string' ? rawRole : undefined;
  if (role !== 'admin' && role !== 'super_admin' && role !== 'owner') {
    res.status(403).json({ error: 'Forbidden: Admin or owner role required' });
    return;
  }

  next();
}

/**
 * Middleware to require specific role
 *
 * @param allowedRoles - Array of allowed roles
 * @returns Express middleware function
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;

    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const rawRole =
      user.app_metadata?.role ?? user.role ?? user.metadata?.role ?? user.user_metadata?.role;
    const role = typeof rawRole === 'string' ? rawRole : undefined;
    if (!role || !allowedRoles.includes(role)) {
      res.status(403).json({
        error: 'Forbidden',
        message: `Role '${role ?? 'unknown'}' is not allowed. Required: ${allowedRoles.join(', ')}`,
      });
      return;
    }

    next();
  };
}
