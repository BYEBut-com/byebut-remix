/**
 * Vertical Hub Items Routes — backend genérico para los verticales Tier-B
 * que consume `TierBHubDashboard` (landing-next).
 *
 * Contrato (espejo de lo que espera el frontend):
 *   GET    /api/v1/{vertical}/dashboard      → { stats: { total, active, totalValue } }
 *   GET    /api/v1/{vertical}/items          → { items: [...] }
 *   POST   /api/v1/{vertical}/items          → { title, category, status, value, description }
 *   PUT    /api/v1/{vertical}/items/:id      → update parcial
 *   DELETE /api/v1/{vertical}/items/:id
 *
 * Persiste en `vertical_hub_items` (columna `vertical` discrimina el vertical).
 * Auth: requireAuthDevBypass + org-scoping por membresía (mismo patrón que
 * energy.ts / fintech.ts — nunca confiar en org_id del cliente sin verificar).
 */

import { Router, Response } from 'express';
import { requireAuthDevBypass } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import {
  VERTICAL_HUB_STATUSES,
  type SessionOrg,
  type VerticalHubStatus,
} from '../../packages/contracts/src/index.js';

const TABLE = 'vertical_hub_items';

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

const VALID_STATUSES = new Set<string>(VERTICAL_HUB_STATUSES);

function cleanStatus(v: unknown): VerticalHubStatus {
  return typeof v === 'string' && VALID_STATUSES.has(v) ? (v as VerticalHubStatus) : 'active';
}

function cleanNumber(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Factory: crea un router Express para un vertical concreto.
 * Cada mount recibe su propio router (estado de middleware aislado).
 */
export function createVerticalHubRouter(vertical: string) {
  const router = Router();

  // GET /dashboard — KPIs para la tab Overview del hub
  router.get(
    '/dashboard',
    requireAuthDevBypass,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const org = await resolveSessionOrg(req, res);
        if (!org) return;

        const { data, error } = await supabaseAdmin
          .from(TABLE)
          .select('status, value')
          .eq('org_id', org.id)
          .eq('vertical', vertical);

        if (error) throw error;

        const rows = data || [];
        const stats = {
          total: rows.length,
          active: rows.filter((i: any) => i.status === 'active').length,
          pending: rows.filter((i: any) => i.status === 'pending').length,
          totalValue: rows.reduce((sum: number, i: any) => sum + (Number(i.value) || 0), 0),
        };

        res.json({ success: true, stats, organizationId: org.id });
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    }
  );

  // GET /items — listado
  router.get('/items', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;

      const { data, error } = await supabaseAdmin
        .from(TABLE)
        .select('*')
        .eq('org_id', org.id)
        .eq('vertical', vertical)
        .order('created_at', { ascending: false });

      if (error) throw error;
      res.json({ success: true, items: data });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /items — crear
  router.post('/items', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;

      const { title, category, status, value, description, metadata, data } = req.body ?? {};
      if (typeof title !== 'string' || !title.trim()) {
        res.status(400).json({ error: 'BAD_REQUEST', message: 'title es requerido' });
        return;
      }

      const extra =
        metadata && typeof metadata === 'object' && !Array.isArray(metadata)
          ? { metadata }
          : data && typeof data === 'object' && !Array.isArray(data)
            ? data
            : {};

      const { data: item, error } = await supabaseAdmin
        .from(TABLE)
        .insert({
          org_id: org.id,
          vertical,
          title: title.trim(),
          category: typeof category === 'string' && category.trim() ? category.trim() : null,
          status: cleanStatus(status),
          value: cleanNumber(value),
          description:
            typeof description === 'string' && description.trim() ? description.trim() : null,
          data: extra,
          created_by: req.user?.id ?? null,
        })
        .select()
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, item });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // PUT /items/:id — actualizar
  router.put(
    '/items/:id',
    requireAuthDevBypass,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const org = await resolveSessionOrg(req, res);
        if (!org) return;

        const { id } = req.params;
        const { title, category, status, value, description, metadata, data } = req.body ?? {};

        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (title !== undefined) {
          if (typeof title !== 'string' || !title.trim()) {
            res.status(400).json({ error: 'BAD_REQUEST', message: 'title inválido' });
            return;
          }
          patch.title = title.trim();
        }
        if (category !== undefined) patch.category = category?.trim() || null;
        if (status !== undefined) patch.status = cleanStatus(status);
        if (value !== undefined) patch.value = cleanNumber(value);
        if (description !== undefined)
          patch.description =
            typeof description === 'string' && description.trim() ? description.trim() : null;
        if (
          metadata !== undefined &&
          metadata &&
          typeof metadata === 'object' &&
          !Array.isArray(metadata)
        )
          patch.data = { metadata };
        else if (data !== undefined && data && typeof data === 'object' && !Array.isArray(data))
          patch.data = data;

        const { data: item, error } = await supabaseAdmin
          .from(TABLE)
          .update(patch)
          .eq('id', id)
          .eq('org_id', org.id)
          .eq('vertical', vertical)
          .select()
          .single();

        if (error) {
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
    }
  );

  // DELETE /items/:id — eliminar
  router.delete(
    '/items/:id',
    requireAuthDevBypass,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const org = await resolveSessionOrg(req, res);
        if (!org) return;

        const { id } = req.params;
        const { error } = await supabaseAdmin
          .from(TABLE)
          .delete()
          .eq('id', id)
          .eq('org_id', org.id)
          .eq('vertical', vertical);

        if (error) throw error;
        res.json({ success: true });
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    }
  );

  return router;
}

/** Verticales Tier-B que renderizan TierBHubDashboard en landing-next. */
export const TIER_B_VERTICALS = [
  'ads',
  'api',
  'content',
  'data',
  'government',
  'healthcare',
  'hospitality',
  'legal',
  'marketing',
  'nonprofit',
  'office',
  'pricing-intelligence',
  'retail',
  'revenue',
  'sales',
  'service',
] as const;

/**
 * Verticales con HubDashboard propio en landing-next que usan el MISMO
 * contrato items (title/category/status/value/description) pero que
 * históricamente tenían routers clonados con schema viejo (name/data/
 * revenue) — sus POST violaban NOT NULL de `name` y nunca funcionaron
 * desde la UI. Se sirven por este factory sobre `vertical_hub_items`.
 * Sus routers dedicados quedan montados después solo por endpoints
 * extra (p.ej. energy_discovery en /energy).
 */
export const HUB_CONTRACT_VERTICALS = [
  'energy',
  'fintech',
  'logistics',
  'manufacturing',
  'real-estate',
] as const;

export default createVerticalHubRouter;
