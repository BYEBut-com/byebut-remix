/**
 * Admin Authentication Middleware
 *
 * Protects routes that require admin or owner role.
 * Only users with role 'admin' or 'owner' can access protected routes.
 */

import type { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './auth.js';

/**
 * Middleware to require admin or owner role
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

  if (user.role !== 'admin' && user.role !== 'owner') {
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

    if (!user.role || !allowedRoles.includes(user.role)) {
      res.status(403).json({
        error: 'Forbidden',
        message: `Role '${user.role ?? 'unknown'}' is not allowed. Required: ${allowedRoles.join(', ')}`,
      });
      return;
    }

    next();
  };
}
