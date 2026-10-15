/**
 * ByeBut Backend - Tenant Isolation Middleware
 *
 * Middleware para multi-tenancy basado en header x-tenant-id.
 * Aísla datos, caches y recursos por tenant para enterprise customers.
 *
 * Quick Win P2-1 - Multi-tenancy
 * Applied: 2026-10-15
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';

// Constants
const TENANT_HEADER = 'x-tenant-id';
const DEFAULT_TENANT = 'default';

declare module 'express-serve-static-core' {
  interface Request {
    tenantId?: string;
    isTenantContext?: boolean;
  }
}

/**
 * Middleware: Require tenant context
 *
 * Extrae tenant_id del header x-tenant-id.
 * Si no está presente, usa 'default' tenant.
 *
 * Returns 400 si el header está presente pero vacío.
 */
export function requireTenant(req: Request, res: Response, next: NextFunction): void {
  const tenantId = req.headers[TENANT_HEADER];

  if (tenantId === undefined) {
    // No header provided - use default tenant (single-tenant mode)
    req.tenantId = DEFAULT_TENANT;
    req.isTenantContext = false;
    logger.debug('[Tenant] No tenant header provided, using default tenant');
    return next();
  }

  if (typeof tenantId !== 'string' || tenantId.trim() === '') {
    res.status(400).json({
      error: 'INVALID_TENANT_ID',
      message: 'x-tenant-id header must be a non-empty string',
    });
    return;
  }

  // Validate tenant_id format (alphanumeric + hyphens + underscores)
  const tenantIdClean = tenantId.trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(tenantIdClean)) {
    res.status(400).json({
      error: 'INVALID_TENANT_ID',
      message: 'x-tenant-id must contain only alphanumeric characters, hyphens, and underscores',
    });
    return;
  }

  req.tenantId = tenantIdClean;
  req.isTenantContext = true;
  logger.debug(`[Tenant] Tenant context: ${tenantIdClean}`);
  next();
}

/**
 * Middleware: Optional tenant context
 *
 * Similar a requireTenant, pero no falla si no hay header.
 * Útil para endpoints que funcionan en ambos modos (single-tenant y multi-tenant).
 */
export function optionalTenant(req: Request, res: Response, next: NextFunction): void {
  const tenantId = req.headers[TENANT_HEADER];

  if (tenantId === undefined) {
    req.tenantId = DEFAULT_TENANT;
    req.isTenantContext = false;
    return next();
  }

  if (typeof tenantId === 'string' && tenantId.trim() !== '') {
    const tenantIdClean = tenantId.trim();
    if (/^[a-zA-Z0-9_-]+$/.test(tenantIdClean)) {
      req.tenantId = tenantIdClean;
      req.isTenantContext = true;
      return next();
    }
  }

  // Invalid format - ignore and use default
  req.tenantId = DEFAULT_TENANT;
  req.isTenantContext = false;
  next();
}

/**
 * Helper: Agregar tenant_id a query Supabase
 *
 * Si el request tiene tenant context, agrega filtro por tenant_id.
 * Útil para queries que deben respetar aislamiento de tenant.
 *
 * @param req - Request Express
 * @param query - Query Supabase
 * @returns Query con filtro de tenant_id agregado si aplica
 */
export function applyTenantFilter<T extends any>(req: Request, query: T): T {
  if (req.tenantId && req.isTenantContext && req.tenantId !== DEFAULT_TENANT) {
    // Assumir que query tiene método eq() (como Supabase queries)
    // En TypeScript, usamos any para evitar problemas de tipo
    return (query as any).eq('tenant_id', req.tenantId);
  }
  return query;
}

/**
 * Helper: Generar cache key con tenant isolation
 *
 * Agrega tenant_id al cache key para asegurar que caches estén aislados por tenant.
 *
 * @param baseKey - Cache key base (ej: 'devices:list')
 * @param req - Request Express
 * @returns Cache key con tenant_id
 */
export function getTenantCacheKey(baseKey: string, req: Request): string {
  const tenantId = req.tenantId || DEFAULT_TENANT;
  return `${baseKey}:tenant:${tenantId}`;
}

/**
 * Helper: Validar que el usuario tiene acceso al tenant
 *
 * Verifica que el usuario pertenece al tenant especificado.
 * Esto requiere una tabla de tenant_members en Supabase.
 *
 * @param userId - User ID
 * @param tenantId - Tenant ID
 * @returns true si el usuario tiene acceso al tenant
 */
export async function validateTenantAccess(userId: string, tenantId: string): Promise<boolean> {
  try {
    const { supabaseAdmin } = await import('../services/supabaseClient.js');

    // Verificar en tabla tenant_members (debe existir)
    const { data, error } = await supabaseAdmin
      .from('tenant_members')
      .select('role')
      .eq('user_id', userId)
      .eq('tenant_id', tenantId)
      .eq('status', 'active')
      .single();

    if (error || !data) {
      logger.warn(`[Tenant] User ${userId} does not have access to tenant ${tenantId}`);
      return false;
    }

    return true;
  } catch (err) {
    logger.error('[Tenant] Error validating tenant access', {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

/**
 * Middleware: Require tenant access validation
 *
 * Valida que el usuario autenticado tiene acceso al tenant especificado.
 * Requiere que el usuario esté autenticado (requireAuth debe venir antes).
 */
export async function requireTenantAccess(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'User must be authenticated to access tenant resources',
    });
    return;
  }

  if (!req.tenantId || req.tenantId === DEFAULT_TENANT) {
    // Default tenant - no validation needed
    return next();
  }

  const hasAccess = await validateTenantAccess(req.user.id, req.tenantId);

  if (!hasAccess) {
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'You do not have access to this tenant',
    });
    return;
  }

  next();
}
