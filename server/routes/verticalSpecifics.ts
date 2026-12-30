/**
 * Vertical Specifics Routes — datos de dominio propio por vertical.
 * GET /api/v1/{retail|government|healthcare}/specifics?organization_id=
 * Tablas: retail_stores/retail_sales, gov_programs, health_patients/health_appointments.
 * Si la tabla no existe aún (migración pendiente), responde available:false honesto.
 */
import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();
router.use(requireAuth);

async function resolveOrgId(userId: string, orgIdParam?: string): Promise<string | null> {
  if (orgIdParam) {
    // Real org-scoping: verify the authenticated user is a member or owner of orgIdParam
    const { data: membership } = await supabaseAdmin
      .from('organization_members')
      .select('org_id')
      .eq('org_id', orgIdParam)
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();
    if (membership?.org_id) return membership.org_id;
    const { data: owned } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('id', orgIdParam)
      .eq('owner_user_id', userId)
      .limit(1)
      .maybeSingle();
    return owned?.id ?? null;
  }
  const { data: membership } = await supabaseAdmin
    .from('organization_members')
    .select('org_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  if (membership?.org_id) return membership.org_id;
  const { data: owned } = await supabaseAdmin
    .from('organizations')
    .select('id')
    .eq('owner_user_id', userId)
    .limit(1)
    .maybeSingle();
  return owned?.id ?? null;
}

function tableMissing(error: any): boolean {
  return error && (error.code === '42P01' || /does not exist|relation/i.test(error.message || ''));
}

async function retailSpecifics(orgId: string) {
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: stores, error: e1 } = await supabaseAdmin
    .from('retail_stores')
    .select('id, name, city, status')
    .eq('org_id', orgId);
  if (tableMissing(e1))
    return { available: false, reason: 'Tabla retail_stores pendiente de migración' };
  const storeIds = (stores || []).map((s: any) => s.id);
  const { data: sales, error: e2 } = storeIds.length
    ? await supabaseAdmin
        .from('retail_sales')
        .select('id, amount, items_count, channel, sold_at, store_id')
        .in('store_id', storeIds)
        .gte('sold_at', since30)
        .order('sold_at', { ascending: false })
        .limit(200)
    : { data: [] as any[], error: null };
  if (tableMissing(e2))
    return { available: false, reason: 'Tabla retail_sales pendiente de migración' };
  const orgSales = (sales || []).slice(0, 50);
  const revenue30d = orgSales.reduce((a: number, s: any) => a + Number(s.amount || 0), 0);
  const units30d = orgSales.reduce((a: number, s: any) => a + (s.items_count || 0), 0);
  const byStore = new Map<string, number>();
  orgSales.forEach((s: any) =>
    byStore.set(s.store_id, (byStore.get(s.store_id) || 0) + Number(s.amount || 0))
  );
  const topStores = (stores || [])
    .map((s: any) => ({ ...s, revenue30d: Math.round((byStore.get(s.id) || 0) * 100) / 100 }))
    .sort((a: any, b: any) => b.revenue30d - a.revenue30d);
  return {
    available: true,
    stores: stores || [],
    summary: {
      storesTotal: (stores || []).length,
      storesActive: (stores || []).filter((s: any) => s.status === 'active').length,
      sales30d: orgSales.length,
      revenue30d: Math.round(revenue30d * 100) / 100,
      units30d,
      avgTicket: orgSales.length ? Math.round((revenue30d / orgSales.length) * 100) / 100 : 0,
    },
    topStores: topStores.slice(0, 5),
    recentSales: orgSales.slice(0, 10),
  };
}

async function governmentSpecifics(orgId: string) {
  const { data: programs, error } = await supabaseAdmin
    .from('gov_programs')
    .select('id, name, status, budget_allocated, budget_spent, period, created_at')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false });
  if (tableMissing(error))
    return { available: false, reason: 'Tabla gov_programs pendiente de migración' };
  const list = programs || [];
  const allocated = list.reduce((a: number, p: any) => a + Number(p.budget_allocated || 0), 0);
  const spent = list.reduce((a: number, p: any) => a + Number(p.budget_spent || 0), 0);
  return {
    available: true,
    programs: list,
    summary: {
      programsTotal: list.length,
      programsActive: list.filter((p: any) => p.status === 'active').length,
      budgetAllocated: Math.round(allocated * 100) / 100,
      budgetSpent: Math.round(spent * 100) / 100,
      budgetExecutionPct: allocated > 0 ? Math.round((spent / allocated) * 1000) / 10 : 0,
    },
  };
}

async function healthcareSpecifics(orgId: string) {
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const now = new Date().toISOString();
  const [{ data: patients, error: e1 }, { data: appts, error: e2 }] = await Promise.all([
    supabaseAdmin
      .from('health_patients')
      .select('id, full_name, status, created_at')
      .eq('org_id', orgId),
    supabaseAdmin
      .from('health_appointments')
      .select('id, professional_name, scheduled_at, status, patient_id')
      .eq('org_id', orgId)
      .order('scheduled_at', { ascending: false })
      .limit(50),
  ]);
  if (tableMissing(e1) || tableMissing(e2))
    return { available: false, reason: 'Tablas health pendientes de migración' };
  const list = appts || [];
  const upcoming = list.filter(
    (a: any) => a.scheduled_at >= now && a.status !== 'cancelled'
  ).length;
  const done30d = list.filter(
    (a: any) => a.status === 'completed' && a.scheduled_at >= since30
  ).length;
  const patientIds = new Set((patients || []).map((p: any) => p.id));
  const nameById = new Map((patients || []).map((p: any) => [p.id, p.full_name]));
  return {
    available: true,
    patients: patients || [],
    appointments: list.slice(0, 20).map((a: any) => ({
      ...a,
      patient_name: a.patient_id ? (nameById.get(a.patient_id) ?? null) : null,
      has_patient: a.patient_id ? patientIds.has(a.patient_id) : false,
    })),
    summary: {
      patientsTotal: (patients || []).length,
      patientsActive: (patients || []).filter((p: any) => p.status === 'active').length,
      appointmentsTotal: list.length,
      appointmentsUpcoming: upcoming,
      appointmentsCompleted30d: done30d,
    },
  };
}

router.get(
  '/specifics',
  asyncHandler(async (req: Request, res: Response) => {
    const orgId = await resolveOrgId(req.user!.id, req.query.organization_id as string | undefined);
    if (!orgId) {
      res.json({
        available: false,
        reason: 'Sin organización asociada — configurá tu organización primero',
      });
      return;
    }
    const vertical = req.baseUrl.split('/').filter(Boolean).pop();
    let data: any;
    if (vertical === 'retail') data = await retailSpecifics(orgId);
    else if (vertical === 'government') data = await governmentSpecifics(orgId);
    else if (vertical === 'healthcare') data = await healthcareSpecifics(orgId);
    else {
      res.status(404).json({ error: 'Vertical sin datos específicos' });
      return;
    }
    res.json({ ...data, organizationId: orgId });
  })
);

const VALID_STORE_STATUSES = new Set(['active', 'inactive', 'archived']);
const VALID_SALE_CHANNELS = new Set(['pos', 'online', 'phone', 'wholesale']);

function isRetailRequest(req: Request): boolean {
  return req.baseUrl.split('/').filter(Boolean).pop() === 'retail';
}

router.post(
  '/specifics/stores',
  asyncHandler(async (req: Request, res: Response) => {
    if (!isRetailRequest(req)) {
      res.status(404).json({ error: 'Escritura de specifics solo habilitada para retail' });
      return;
    }
    const orgIdParam =
      (req.body?.organization_id as string | undefined) ||
      (req.query.organization_id as string | undefined);
    const orgId = await resolveOrgId(req.user!.id, orgIdParam);
    if (!orgId) {
      res
        .status(403)
        .json({ error: 'Sin organización válida o sin permisos sobre la organización' });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() || null : null;
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : 'active';
    if (!name || name.length > 120) {
      res.status(400).json({ error: 'name es requerido (1-120 caracteres)' });
      return;
    }
    if (!VALID_STORE_STATUSES.has(status)) {
      res.status(400).json({ error: 'status inválido (active | inactive | archived)' });
      return;
    }
    const { data: store, error } = await supabaseAdmin
      .from('retail_stores')
      .insert({ org_id: orgId, name, city, status })
      .select('id, org_id, name, city, status, created_at')
      .single();
    if (tableMissing(error)) {
      res.status(503).json({ error: 'Tabla retail_stores pendiente de migración' });
      return;
    }
    if (error) throw error;
    res.status(201).json({ store });
  })
);

router.patch(
  '/specifics/stores/:id',
  asyncHandler(async (req: Request, res: Response) => {
    if (!isRetailRequest(req)) {
      res.status(404).json({ error: 'Escritura de specifics solo habilitada para retail' });
      return;
    }
    const orgIdParam =
      (req.body?.organization_id as string | undefined) ||
      (req.query.organization_id as string | undefined);
    const orgId = await resolveOrgId(req.user!.id, orgIdParam);
    if (!orgId) {
      res
        .status(403)
        .json({ error: 'Sin organización válida o sin permisos sobre la organización' });
      return;
    }
    const updates: Record<string, any> = {};
    if (req.body?.name !== undefined) {
      const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      if (!name || name.length > 120) {
        res.status(400).json({ error: 'name inválido (1-120 caracteres)' });
        return;
      }
      updates.name = name;
    }
    if (req.body?.city !== undefined) {
      updates.city = typeof req.body.city === 'string' ? req.body.city.trim() || null : null;
    }
    if (req.body?.status !== undefined) {
      const status = typeof req.body.status === 'string' ? req.body.status.trim() : '';
      if (!VALID_STORE_STATUSES.has(status)) {
        res.status(400).json({ error: 'status inválido (active | inactive | archived)' });
        return;
      }
      updates.status = status;
    }
    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'No hay campos válidos para actualizar' });
      return;
    }
    const { data: store, error } = await supabaseAdmin
      .from('retail_stores')
      .update(updates)
      .eq('id', req.params.id)
      .eq('org_id', orgId)
      .select('id, org_id, name, city, status, created_at')
      .maybeSingle();
    if (tableMissing(error)) {
      res.status(503).json({ error: 'Tabla retail_stores pendiente de migración' });
      return;
    }
    if (error) throw error;
    if (!store) {
      res.status(404).json({ error: 'Tienda no encontrada en esta organización' });
      return;
    }
    res.json({ store });
  })
);

router.post(
  '/specifics/sales',
  asyncHandler(async (req: Request, res: Response) => {
    if (!isRetailRequest(req)) {
      res.status(404).json({ error: 'Escritura de specifics solo habilitada para retail' });
      return;
    }
    const orgIdParam =
      (req.body?.organization_id as string | undefined) ||
      (req.query.organization_id as string | undefined);
    const orgId = await resolveOrgId(req.user!.id, orgIdParam);
    if (!orgId) {
      res
        .status(403)
        .json({ error: 'Sin organización válida o sin permisos sobre la organización' });
      return;
    }
    const storeId = typeof req.body?.store_id === 'string' ? req.body.store_id.trim() : '';
    const amount = Number(req.body?.amount);
    const itemsCount = req.body?.items_count === undefined ? 1 : Number(req.body.items_count);
    const channel = typeof req.body?.channel === 'string' ? req.body.channel.trim() : 'pos';
    if (!storeId) {
      res.status(400).json({ error: 'store_id es requerido' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      res.status(400).json({ error: 'amount debe ser un número >= 0' });
      return;
    }
    if (!Number.isInteger(itemsCount) || itemsCount < 0) {
      res.status(400).json({ error: 'items_count debe ser un entero >= 0' });
      return;
    }
    if (!VALID_SALE_CHANNELS.has(channel)) {
      res.status(400).json({ error: 'channel inválido (pos | online | phone | wholesale)' });
      return;
    }
    // Verify store belongs to the authenticated user's org
    const { data: store, error: storeErr } = await supabaseAdmin
      .from('retail_stores')
      .select('id')
      .eq('id', storeId)
      .eq('org_id', orgId)
      .maybeSingle();
    if (tableMissing(storeErr)) {
      res.status(503).json({ error: 'Tabla retail_stores pendiente de migración' });
      return;
    }
    if (storeErr) throw storeErr;
    if (!store) {
      res.status(404).json({ error: 'Tienda no encontrada en esta organización' });
      return;
    }
    const soldAt =
      typeof req.body?.sold_at === 'string' && !Number.isNaN(Date.parse(req.body.sold_at))
        ? new Date(req.body.sold_at).toISOString()
        : new Date().toISOString();
    const { data: sale, error } = await supabaseAdmin
      .from('retail_sales')
      .insert({ store_id: storeId, amount, items_count: itemsCount, channel, sold_at: soldAt })
      .select('id, store_id, amount, items_count, channel, sold_at, created_at')
      .single();
    if (tableMissing(error)) {
      res.status(503).json({ error: 'Tabla retail_sales pendiente de migración' });
      return;
    }
    if (error) throw error;
    res.status(201).json({ sale });
  })
);

export default router;
