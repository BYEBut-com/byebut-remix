/**
 * Tenant Middleware for Multi-Tenant Support (Phase 8)
 *
 * Responsibilities:
 * - Extract org_id from JWT claims, query params, or headers
 * - Verify user is member of the organization
 * - Set req.tenantId and req.organizationId for downstream use
 * - Handle both single-tenant and multi-tenant modes
 *
 * Usage:
 *   app.use('/api/v1/biological', tenantMiddleware)
 *   app.use('/api/v1/organizations', tenantMiddleware)
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';
import { Pool } from 'pg';

export interface TenantRequest extends Request {
  tenantId?: string; // UUID of tenant (user.id in single-tenant, org.id in multi-tenant)
  organizationId?: string; // UUID of organization (same as tenantId)
  orgMembership?: {
    role: 'owner' | 'admin' | 'member' | 'viewer';
    status: 'active' | 'pending' | 'inactive';
  };
}

/**
 * Extract and validate tenant context from request
 *
 * Priority for org_id extraction:
 * 1. JWT claim (org_id)
 * 2. Query parameter (?org_id=...)
 * 3. Header (X-Org-ID)
 * 4. User ID (single-tenant mode)
 */
export async function tenantMiddleware(req: TenantRequest, res: Response, next: NextFunction) {
  const user = (req as any).user;

  if (!user || !user.id) {
    logger.warn('tenantMiddleware: Missing user authentication', {
      path: req.path,
      ip: req.ip,
    });
    return res.status(401).json({
      error: 'unauthorized',
      message: 'Authentication required',
    });
  }

  const multiTenantEnabled = process.env.ENABLE_MULTI_TENANT === 'true';

  // Single-tenant mode: default to user.id
  if (!multiTenantEnabled) {
    req.tenantId = user.id;
    req.organizationId = user.id;
    return next();
  }

  // Multi-tenant mode: extract org_id from multiple sources
  const orgIdFromJwt = user.org_id as string | undefined;
  const orgIdFromQuery = req.query.org_id as string | undefined;
  const orgIdFromHeader = req.headers['x-org-id'] as string | undefined;

  const orgId = orgIdFromJwt || orgIdFromQuery || orgIdFromHeader;

  if (!orgId) {
    logger.warn('tenantMiddleware: Multi-tenant enabled but no org_id provided', {
      user_id: user.id,
      path: req.path,
    });
    return res.status(400).json({
      error: 'bad_request',
      message: 'org_id is required in multi-tenant mode',
      hint: 'Provide ?org_id=<uuid>, X-Org-ID header, or ensure org_id claim is in JWT',
    });
  }

  // Validate org_id format (UUID)
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(orgId)) {
    logger.warn('tenantMiddleware: Invalid org_id format', {
      user_id: user.id,
      org_id: orgId,
    });
    return res.status(400).json({
      error: 'bad_request',
      message: 'org_id must be a valid UUID',
      provided: orgId.substring(0, 8) + '...', // Log first 8 chars only
    });
  }

  // Verify user is member of organization (database check)
  try {
    const db = (req.app as any).db as Pool | undefined;
    if (!db) {
      logger.error('tenantMiddleware: Database pool not available', {
        user_id: user.id,
        org_id: orgId,
      });
      return res.status(503).json({
        error: 'service_unavailable',
        message: 'Database service is temporarily unavailable',
      });
    }

    const membershipResult = await db.query(
      `SELECT role, status
       FROM organization_members
       WHERE organization_id = $1 AND user_id = $2`,
      [orgId, user.id]
    );

    if (membershipResult.rows.length === 0) {
      logger.warn('tenantMiddleware: User not member of organization', {
        user_id: user.id,
        org_id: orgId,
      });
      return res.status(403).json({
        error: 'forbidden',
        message: 'You do not have access to this organization',
      });
    }

    const membership = membershipResult.rows[0];

    if (membership.status !== 'active') {
      logger.warn('tenantMiddleware: User membership not active', {
        user_id: user.id,
        org_id: orgId,
        status: membership.status,
      });
      return res.status(403).json({
        error: 'forbidden',
        message: `Your membership is ${membership.status}. Contact the organization admin.`,
      });
    }

    // Attach tenant context
    req.tenantId = orgId;
    req.organizationId = orgId;
    req.orgMembership = {
      role: membership.role,
      status: membership.status,
    };

    logger.debug('tenantMiddleware: Tenant context attached', {
      user_id: user.id,
      org_id: orgId,
      role: membership.role,
    });

    next();
  } catch (error) {
    logger.error('tenantMiddleware: Database error verifying membership', error, {
      user_id: user.id,
      org_id: orgId,
    });
    return res.status(503).json({
      error: 'service_unavailable',
      message: 'Failed to verify organization membership',
    });
  }
}

/**
 * Require multi-tenant mode to be enabled
 * Returns 503 Service Unavailable if ENABLE_MULTI_TENANT is false
 */
export function requireMultiTenant(req: Request, res: Response, next: NextFunction) {
  if (process.env.ENABLE_MULTI_TENANT !== 'true') {
    logger.warn('requireMultiTenant: Multi-tenant mode not enabled', {
      path: req.path,
      user_id: (req as any).user?.id,
    });
    return res.status(503).json({
      error: 'feature_disabled',
      message: 'Multi-tenant support is not enabled on this server',
      hint: 'Set ENABLE_MULTI_TENANT=true to enable multi-tenant features',
    });
  }
  next();
}

/**
 * Verify user has specific role in organization
 * Use after tenantMiddleware
 */
export function requireOrgRole(...allowedRoles: Array<'owner' | 'admin' | 'member' | 'viewer'>) {
  return (req: TenantRequest, res: Response, next: NextFunction) => {
    const membership = req.orgMembership;

    if (!membership) {
      logger.warn('requireOrgRole: No organization membership found', {
        path: req.path,
      });
      return res.status(403).json({
        error: 'forbidden',
        message: 'Organization membership required',
      });
    }

    if (!allowedRoles.includes(membership.role)) {
      logger.warn('requireOrgRole: User role not allowed', {
        user_role: membership.role,
        allowed_roles: allowedRoles,
        org_id: req.organizationId,
      });
      return res.status(403).json({
        error: 'forbidden',
        message: `This action requires one of these roles: ${allowedRoles.join(', ')}`,
        your_role: membership.role,
      });
    }

    next();
  };
}

/**
 * Optional tenant middleware: Attaches tenant context if available
 * Does not fail if org_id is missing
 */
export async function optionalTenantMiddleware(
  req: TenantRequest,
  res: Response,
  next: NextFunction
) {
  const user = (req as any).user;

  if (!user || !user.id) {
    return next(); // Skip if no user
  }

  const multiTenantEnabled = process.env.ENABLE_MULTI_TENANT === 'true';

  // Single-tenant: always use user.id
  if (!multiTenantEnabled) {
    req.tenantId = user.id;
    req.organizationId = user.id;
    return next();
  }

  // Multi-tenant: try to extract org_id, but don't fail if missing
  const orgId =
    (user.org_id as string | undefined) ||
    (req.query.org_id as string | undefined) ||
    (req.headers['x-org-id'] as string | undefined);

  if (!orgId) {
    // No org_id provided, default to user.id
    req.tenantId = user.id;
    req.organizationId = user.id;
    return next();
  }

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(orgId)) {
    // Invalid format, default to user.id
    req.tenantId = user.id;
    req.organizationId = user.id;
    return next();
  }

  // Try to verify membership (don't fail if DB is down)
  try {
    const db = (req.app as any).db as Pool | undefined;
    if (db) {
      const membershipResult = await db.query(
        `SELECT role, status
         FROM organization_members
         WHERE organization_id = $1 AND user_id = $2 AND status = 'active'`,
        [orgId, user.id]
      );

      if (membershipResult.rows.length > 0) {
        req.tenantId = orgId;
        req.organizationId = orgId;
        req.orgMembership = membershipResult.rows[0];
      } else {
        // Not a member, fall back to user.id
        req.tenantId = user.id;
        req.organizationId = user.id;
      }
    } else {
      // DB not available, default to user.id
      req.tenantId = user.id;
      req.organizationId = user.id;
    }
  } catch (error) {
    logger.debug('optionalTenantMiddleware: DB query failed, defaulting to user.id', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    req.tenantId = user.id;
    req.organizationId = user.id;
  }

  next();
}
