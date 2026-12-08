import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuthDevBypass } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';

const router = Router();

interface OrgScopedRequest extends AuthenticatedRequest {
  orgId?: string;
}

function getOrgId(req: OrgScopedRequest): string {
  if (!req.orgId) {
    throw new Error('Organization scope was not resolved before the handler');
  }
  return req.orgId;
}

// Esquema de validación Zod para crear/actualizar elementos deportivos
const sportItemSchema = z.object({
  org_id: z.string().uuid().optional(),
  name: z.string().min(3, 'El nombre debe tener al menos 3 caracteres'),
  category: z.string().min(2, 'La categoría es requerida'),
  status: z.enum(['activo', 'pausado', 'finalizado']),
  engagement: z.number().nonnegative(),
  revenue: z.number().nonnegative(),
  data: z.record(z.string(), z.unknown()).optional(),
});

async function resolveOrganization(
  req: OrgScopedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ success: false, error: 'UNAUTHORIZED' });
    return;
  }

  // NOTA: no validamos formato UUID acá — los tests usan ids mock no-UUID.
  // El caso real (dev bypass 'dev-user-123' vs columnas uuid) se resuelve en
  // el catch: Postgres responde 22P02 y lo traducimos a NO_ORGANIZATION.

  const requestedOrgId =
    typeof req.body?.org_id === 'string'
      ? req.body.org_id
      : typeof req.query?.org_id === 'string'
        ? req.query.org_id
        : null;

  try {
    const [membershipResult, ownershipResult] = await Promise.all([
      supabaseAdmin
        .from('organization_members')
        .select('org_id')
        .eq('user_id', userId)
        .not('accepted_at', 'is', null),
      supabaseAdmin
        .from('organizations')
        .select('id')
        .or(`owner_id.eq.${userId},owner_user_id.eq.${userId}`),
    ]);

    if (membershipResult.error) throw membershipResult.error;
    if (ownershipResult.error) throw ownershipResult.error;

    const orgIds = new Set([
      ...(membershipResult.data ?? []).map((membership) => membership.org_id),
      ...(ownershipResult.data ?? []).map((organization) => organization.id),
    ]);

    if (requestedOrgId) {
      if (!orgIds.has(requestedOrgId)) {
        res.status(403).json({ success: false, error: 'FORBIDDEN' });
        return;
      }
      req.orgId = requestedOrgId;
    } else {
      if (orgIds.size > 1) {
        res.status(409).json({ success: false, error: 'ORGANIZATION_REQUIRED' });
        return;
      }
      const defaultOrgId = orgIds.values().next().value;
      if (!defaultOrgId) {
        res.status(404).json({ success: false, error: 'NO_ORGANIZATION' });
        return;
      }
      req.orgId = defaultOrgId;
    }

    next();
  } catch (error) {
    // 22P02 = invalid input syntax for type uuid: pasa cuando req.user.id no
    // es UUID (dev bypass) y se compara contra columnas uuid. No es un fallo
    // del servidor — el usuario simplemente no tiene organizaciones.
    const pgCode = (error as { code?: string } | null)?.code;
    const message = String((error as Error | null)?.message ?? '');
    if (pgCode === '22P02' || /invalid input syntax for type uuid/i.test(message)) {
      res.status(404).json({ success: false, error: 'NO_ORGANIZATION' });
      return;
    }
    logger.error('[Sports] Failed to resolve organization', error, { userId });
    res.status(500).json({ success: false, error: 'INTERNAL_ERROR' });
  }
}

router.use(requireAuthDevBypass, resolveOrganization);

/**
 * GET /api/v1/sports/dashboard
 * Retorna KPIs agregados para el Sports Hub y su conexión con Casino
 */
router.get('/dashboard', async (req: OrgScopedRequest, res: Response) => {
  try {
    const orgId = getOrgId(req);

    // Consultar métricas reales desde Supabase o calcular agregados
    const { data, error, count } = await supabaseAdmin
      .from('sports_items')
      .select('*', { count: 'exact' })
      .eq('org_id', orgId);

    if (error) {
      throw error;
    }

    const items = data ?? [];
    const totalItems = count ?? items.length;
    const activeItems = items.filter((item: { status: string }) => item.status === 'activo').length;
    const totalRevenue = items.reduce(
      (total: number, item: { revenue: number | string | null }) =>
        total + Number(item.revenue ?? 0),
      0
    );
    const totalEngagement = items.reduce(
      (total: number, item: { engagement: number | null }) => total + (item.engagement ?? 0),
      0
    );

    const kpis = {
      totalItems,
      activeItems,
      totalRevenue,
      averageEngagement: totalItems > 0 ? Math.round(totalEngagement / totalItems) : 0,
      updatedAt: new Date().toISOString(),
    };

    return res.status(200).json({
      success: true,
      metrics: kpis,
      items,
    });
  } catch (error: any) {
    logger.error('[Sports] Failed to load dashboard', error);
    return res.status(500).json({
      success: false,
      error: 'INTERNAL_ERROR',
    });
  }
});

/**
 * GET /api/v1/sports/items
 * Obtiene el listado de elementos deportivos de la organización
 */
router.get('/items', async (req: OrgScopedRequest, res: Response) => {
  try {
    const orgId = getOrgId(req);
    const { status, category } = req.query;

    let query = supabaseAdmin
      .from('sports_items')
      .select('*')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    if (category) {
      query = query.eq('category', category);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return res.status(200).json({
      success: true,
      items: data || [],
    });
  } catch (error: any) {
    logger.error('[Sports] Failed to list items', error);
    return res.status(500).json({
      success: false,
      error: 'INTERNAL_ERROR',
    });
  }
});

/**
 * POST /api/v1/sports/items
 * Crea un nuevo elemento en el Sports Hub
 */
router.post('/items', async (req: OrgScopedRequest, res: Response) => {
  try {
    const orgId = getOrgId(req);
    const validationResult = sportItemSchema.safeParse(req.body);

    if (!validationResult.success) {
      return res.status(400).json({
        success: false,
        error: 'Datos de entrada inválidos',
        details: validationResult.error.format(),
      });
    }

    const { name, category, status, engagement, revenue, data } = validationResult.data;

    const { data: insertedItem, error } = await supabaseAdmin
      .from('sports_items')
      .insert([
        {
          org_id: orgId,
          name,
          category,
          status,
          engagement,
          revenue,
          data: data || {},
        },
      ])
      .select()
      .single();

    if (error) {
      throw error;
    }

    return res.status(201).json({
      success: true,
      item: insertedItem,
    });
  } catch (error: any) {
    logger.error('[Sports] Failed to create item', error);
    return res.status(500).json({
      success: false,
      error: 'INTERNAL_ERROR',
    });
  }
});

/**
 * PUT /api/v1/sports/items/:id
 * Actualiza un elemento deportivo existente
 */
router.put('/items/:id', async (req: OrgScopedRequest, res: Response) => {
  try {
    const orgId = getOrgId(req);
    const itemId = req.params.id;

    const validationResult = sportItemSchema.partial().safeParse(req.body);

    if (!validationResult.success) {
      return res.status(400).json({
        success: false,
        error: 'Datos de actualización inválidos',
        details: validationResult.error.format(),
      });
    }

    const updates = { ...validationResult.data };
    delete updates.org_id;
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        error: 'EMPTY_UPDATE',
      });
    }

    const { data: updatedItem, error } = await supabaseAdmin
      .from('sports_items')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', itemId)
      .eq('org_id', orgId)
      .select()
      .single();

    if (error?.code === 'PGRST116') {
      return res.status(404).json({
        success: false,
        error: 'NOT_FOUND',
      });
    }
    if (error) {
      throw error;
    }

    if (!updatedItem) {
      return res.status(404).json({
        success: false,
        error: 'Elemento deportivo no encontrado o sin permisos',
      });
    }

    return res.status(200).json({
      success: true,
      item: updatedItem,
    });
  } catch (error: any) {
    logger.error('[Sports] Failed to update item', error);
    return res.status(500).json({
      success: false,
      error: 'INTERNAL_ERROR',
    });
  }
});

/**
 * DELETE /api/v1/sports/items/:id
 * Elimina un elemento deportivo del Sports Hub
 */
router.delete('/items/:id', async (req: OrgScopedRequest, res: Response) => {
  try {
    const orgId = getOrgId(req);
    const itemId = req.params.id;

    const { error, count } = await supabaseAdmin
      .from('sports_items')
      .delete({ count: 'exact' })
      .eq('id', itemId)
      .eq('org_id', orgId);

    if (error) {
      throw error;
    }

    if (count === null) {
      throw new Error('Sports item deletion count was not returned');
    }

    if (count === 0) {
      return res.status(404).json({
        success: false,
        error: 'NOT_FOUND',
      });
    }

    return res.status(200).json({ success: true });
  } catch (error: any) {
    logger.error('[Sports] Failed to delete item', error);
    return res.status(500).json({
      success: false,
      error: 'INTERNAL_ERROR',
    });
  }
});

export default router;
