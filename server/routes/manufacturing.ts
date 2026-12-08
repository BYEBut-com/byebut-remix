/**
 * Manufacturing Hub API — vertical de manufactura y producción.
 *
 * CRUD de ítems, métricas y operación por organización.
 * Auth: JWT (requireAuthDevBypass) + org-scoping por membresía.
 */

import { Router, Response } from 'express';
import { requireAuthDevBypass } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();
const TABLE = 'manufacturing_items';

type SessionOrg = { id: string; name: string | null; role: string };

async function memberOrgsForUser(userId: string): Promise<SessionOrg[]> {
  const [{ data: owned }, { data: memberships }] = await Promise.all([
    supabaseAdmin
      .from('organizations')
      .select('id, name')
      .or(`owner_id.eq.${userId},owner_user_id.eq.${userId}`),
    supabaseAdmin
      .from('organization_members')
      .select('org_id, role, organizations(id, name)')
      .eq('user_id', userId)
      .not('accepted_at', 'is', null),
  ]);

  const orgs: SessionOrg[] = [];
  const seen = new Set<string>();

  for (const o of owned || []) {
    if (!seen.has(o.id)) {
      seen.add(o.id);
      orgs.push({ id: o.id, name: o.name ?? null, role: 'owner' });
    }
  }

  for (const m of memberships || []) {
    const org = m.organizations as any;
    if (org && !seen.has(org.id)) {
      seen.add(org.id);
      orgs.push({ id: org.id, name: org.name ?? null, role: m.role });
    }
  }

  return orgs;
}

async function resolveSessionOrg(
  req: AuthenticatedRequest,
  res: Response
): Promise<SessionOrg | null> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }

  const requested =
    typeof req.body?.org_id === 'string'
      ? req.body.org_id
      : typeof req.query?.org_id === 'string'
        ? req.query.org_id
        : null;

  const orgs = await memberOrgsForUser(userId);
  if (requested) {
    const match = orgs.find((o) => o.id === requested);
    if (!match) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'No sos miembro de esa organización',
      });
      return null;
    }
    return match;
  }

  if (orgs.length === 0) {
    res.status(404).json({ error: 'NO_ORGANIZATION' });
    return null;
  }

  return orgs[0] ?? null;
}

// GET /api/v1/manufacturing/dashboard — KPIs
router.get('/dashboard', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const { data, error } = await supabaseAdmin.from(TABLE).select('*').eq('org_id', org.id);

    if (error) throw error;

    const metrics = {
      total: data?.length || 0,
      active: data?.filter((i: any) => i.status === 'active').length || 0,
      revenue: data?.reduce((sum: number, i: any) => sum + (i.revenue || 0), 0) || 0,
    };

    res.json({ success: true, metrics, items: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/manufacturing/items — listado
router.get('/items', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .eq('org_id', org.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ success: true, items: data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/manufacturing/items — crear
router.post('/items', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const { name, data, status, revenue } = req.body;
    const { data: item, error } = await supabaseAdmin
      .from(TABLE)
      .insert({
        org_id: org.id,
        name,
        data: data ?? {},
        status: typeof status === 'string' && status.trim() ? status.trim() : 'active',
        revenue: Number.isFinite(Number(revenue)) ? Number(revenue) : 0,
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ success: true, item });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/v1/manufacturing/items/:id — actualizar
router.put('/items/:id', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const { id } = req.params;
    const { name, data, status, revenue } = req.body;

    const { data: item, error } = await supabaseAdmin
      .from(TABLE)
      .update({
        name,
        data,
        status,
        ...(revenue !== undefined
          ? { revenue: Number.isFinite(Number(revenue)) ? Number(revenue) : 0 }
          : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('org_id', org.id)
      .select()
      .single();

    if (error) {
      // PGRST116 = .single() sin filas: el item no existe o es de otra org.
      if ((error as { code?: string }).code === 'PGRST116') {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Registro no encontrado' });
        return;
      }
      throw error;
    }
    res.json({ success: true, item });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/manufacturing/items/:id — eliminar
router.delete(
  '/items/:id',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;

      const { id } = req.params;
      const { error } = await supabaseAdmin.from(TABLE).delete().eq('id', id).eq('org_id', org.id);

      if (error) throw error;
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
);

export default router;
