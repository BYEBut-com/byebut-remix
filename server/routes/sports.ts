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

// Esquema base flexible: acepta tanto campos nuevos (title, value) como
// tradicionales (name, category, etc.). El refine queda solo en el schema
// completo — en Zod 4 `.partial()` no se puede usar sobre schemas con
// refinements, así que PUT valida contra la base.
const sportItemBase = z.object({
  org_id: z.string().uuid().optional(),
  name: z.string().min(3, 'El nombre debe tener al menos 3 caracteres').optional(),
  title: z.string().optional(),
  category: z.string().min(2, 'La categoría es requerida').optional(),
  status: z.enum(['activo', 'pausado', 'finalizado', 'active', 'paused', 'completed']).optional(),
  engagement: z.number().nonnegative().optional(),
  revenue: z.number().nonnegative().optional(),
  value: z.number().nonnegative().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

const sportItemSchema = sportItemBase.refine((data) => data.name || data.title, {
  message: 'Se requiere un nombre o título para el elemento deportivo',
  path: ['name'],
});

// La DB solo acepta estados en español (CHECK en sports_items); el schema
// admite alias en inglés por compatibilidad pero se normalizan acá.
const STATUS_ALIASES: Record<string, string> = {
  active: 'activo',
  paused: 'pausado',
  completed: 'finalizado',
};

function normalizeStatus(status: string | undefined): string {
  if (!status) return 'activo';
  return STATUS_ALIASES[status] ?? status;
}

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
 * Retorna tanto { metrics, items } como { stats, items } para máxima compatibilidad con dashboards y tests.
 */
router.get('/dashboard', async (req: OrgScopedRequest, res: Response) => {
  try {
    const orgId = getOrgId(req);

    const { data, error, count } = await supabaseAdmin
      .from('sports_items')
      .select('*', { count: 'exact' })
      .eq('org_id', orgId);

    if (error) {
      throw error;
    }

    const items = data ?? [];
    const totalItems = count ?? items.length;
    const activeItems = items.filter(
      (item: { status: string }) => item.status === 'activo' || item.status === 'active'
    ).length;

    const totalRevenue = items.reduce(
      (total: number, item: { revenue?: number | string | null; value?: number | string | null }) =>
        total + Number(item.revenue ?? item.value ?? 0),
      0
    );

    const totalEngagement = items.reduce(
      (total: number, item: { engagement?: number | null }) => total + (item.engagement ?? 0),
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
      stats: kpis,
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
 * Crea un nuevo elemento en el Sports Hub normalizando los campos de entrada/salida.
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

    const bodyData = validationResult.data;
    const name = bodyData.name ?? bodyData.title ?? 'Elemento Deportivo';
    const category = bodyData.category ?? 'general';
    const status = normalizeStatus(bodyData.status);
    const engagement = bodyData.engagement ?? 0;
    const revenue = bodyData.revenue ?? bodyData.value ?? 0;
    const metaData = bodyData.data || {};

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
          data: metaData,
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
 * Actualiza un elemento deportivo existente con soporte para campos parciales y alternativos.
 */
router.put('/items/:id', async (req: OrgScopedRequest, res: Response) => {
  try {
    const orgId = getOrgId(req);
    const itemId = req.params.id;

    const validationResult = sportItemBase.partial().safeParse(req.body);

    if (!validationResult.success) {
      return res.status(400).json({
        success: false,
        error: 'Datos de actualización inválidos',
        details: validationResult.error.format(),
      });
    }

    const rawUpdates = validationResult.data;
    const updates: Record<string, any> = {};

    if (rawUpdates.name !== undefined) updates.name = rawUpdates.name;
    else if (rawUpdates.title !== undefined) updates.name = rawUpdates.title;

    if (rawUpdates.category !== undefined) updates.category = rawUpdates.category;
    if (rawUpdates.status !== undefined) updates.status = normalizeStatus(rawUpdates.status);
    if (rawUpdates.engagement !== undefined) updates.engagement = rawUpdates.engagement;

    if (rawUpdates.revenue !== undefined) updates.revenue = rawUpdates.revenue;
    else if (rawUpdates.value !== undefined) updates.revenue = rawUpdates.value;

    if (rawUpdates.data !== undefined) updates.data = rawUpdates.data;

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
