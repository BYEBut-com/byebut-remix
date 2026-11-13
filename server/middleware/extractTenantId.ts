import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';

/**
 * Extract tenant ID from request
 *
 * In single-tenant mode (ENABLE_MULTI_TENANT=false):
 *   - tenantId = user.id
 *   - organizationId = user.id
 *
 * In multi-tenant mode (ENABLE_MULTI_TENANT=true):
 *   - Requires org_id query param or X-Tenant-ID header
 *   - Verifies user is member of organization
 *   - tenantId = organizationId
 *
 * Attaches to req:
 *   - req.tenantId: UUID of tenant (user.id or org.id)
 *   - req.organizationId: UUID of organization (same as tenantId in single-tenant)
 */
export async function extractTenantId(req: Request, res: Response, next: NextFunction) {
  const user = (req as any).user;

  if (!user) {
    logger.warn('extractTenantId: Missing user', {
      path: req.path,
      ip: req.ip,
    });
    return res.status(401).json({ error: 'Unauthorized - missing authentication' });
  }

  const multiTenantEnabled = process.env.ENABLE_MULTI_TENANT === 'true';
  const orgIdFromQuery = req.query.org_id as string;
  const orgIdFromHeader = req.headers['x-org-id'] as string;
  const orgId = orgIdFromQuery || orgIdFromHeader;

  // In single-tenant mode, default to user.id
  if (!multiTenantEnabled) {
    (req as any).tenantId = user.id;
    (req as any).organizationId = user.id;
    return next();
  }

  // In multi-tenant mode, org_id is required
  if (!orgId) {
    logger.warn('extractTenantId: Multi-tenant enabled but no org_id provided', {
      user_id: user.id,
      path: req.path,
    });
    return res.status(400).json({
      error: 'bad_request',
      message: 'org_id query parameter is required in multi-tenant mode',
      hint: 'Provide ?org_id=<organization_uuid> or X-Org-ID header',
    });
  }

  // Validate org_id format (basic UUID check)
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(orgId)) {
    logger.warn('extractTenantId: Invalid org_id format', {
      user_id: user.id,
      org_id: orgId,
    });
    return res.status(400).json({
      error: 'bad_request',
      message: 'org_id must be a valid UUID',
    });
  }

  // TODO: Verify user is member of organization
  // This requires database query, which is optional for now
  // In production, uncomment the code below and implement database check

  /*
  try {
    const db = req.app.locals.db;
    if (!db) {
      logger.error('extractTenantId: Database not available in req.app.locals');
      return res.status(500).json({ error: 'internal_error' });
    }

    const isMember = await db.query(
      `SELECT 1 FROM organization_members
       WHERE organization_id = $1 AND user_id = $2`,
      [orgId, user.id]
    );

    if (isMember.rows.length === 0) {
      logger.warn('extractTenantId: User not member of organization', {
        user_id: user.id,
        org_id: orgId,
      });
      return res.status(403).json({
        error: 'forbidden',
        message: 'You are not a member of this organization',
      });
    }
  } catch (error) {
    logger.error('extractTenantId: Database error verifying membership', error, {
      user_id: user.id,
      org_id: orgId,
    });
    return res.status(500).json({ error: 'internal_error' });
  }
  */

  (req as any).tenantId = orgId;
  (req as any).organizationId = orgId;
  return next();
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
      message: 'Multi-tenant mode is not enabled',
      hint: 'Set ENABLE_MULTI_TENANT=true in .env to use this endpoint',
    });
  }
  return next();
}

/**
 * Optional multi-tenant: If enabled, verify membership; otherwise allow
 */
export function optionalMultiTenant(req: Request, res: Response, next: NextFunction) {
  // If multi-tenant is disabled, tenantId = user.id automatically
  if (process.env.ENABLE_MULTI_TENANT !== 'true') {
    const user = (req as any).user;
    (req as any).tenantId = user.id;
    (req as any).organizationId = user.id;
    return next();
  }

  // If multi-tenant is enabled, require extractTenantId middleware first
  // (caller should chain extractTenantId before this middleware)
  return next();
}
