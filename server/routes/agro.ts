/**
 * Agro Hub API — vertical de producción agrícola.
 *
 * Dominio:
 * - CRUD de registros genéricos (agro_items)
 * - Campos productivos (agro_fields) con coordenadas
 * - Lecturas de sensores (agro_sensor_readings) — ingest manual o device
 * - Trazabilidad por lote (agro_trace_events)
 * - Mercado: indicadores macro WB (PIB agro, tierra, rinde)
 * - Clima: Open-Meteo para coordenadas de campo
 *
 * Auth: JWT (requireAuthDevBypass) + org-scoping por membresía.
 */

import { Router, Response, type NextFunction } from 'express';
import { z } from 'zod';
import { requireAuthDevBypass } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { getAgroMacroIndicators, getFieldWeather, toIso3 } from '../services/agroService.js';
import {
  getCattlePricesUY,
  getDicoseSummary,
  getGrainPricesUY,
  getIniaStationSummary,
  getInumetLatest,
  getLandPricesUY,
  getMarketUY,
  getSoilWater,
  nearestIniaStation,
  searchAgroDatasets,
  INIA_STATIONS,
} from '../services/agroUruguay.js';
import {
  ensureHistorySynced,
  listHistorySeries,
  queryHistory,
  syncHistory,
  syncIniaCell,
} from '../services/agroHistory.js';
import { validateApiKey } from '../services/apiKeys.js';
import { createAgroAlertsRouter } from './agroAlerts.js';
import { createAgroYieldRouter } from './agroYield.js';
import { createAgroScoutingRouter } from './agroScouting.js';
import { createAgroPublicVerifyRouter, createAgroAttestRouter } from './agroPublic.js';

const router = Router();
const TABLE = 'agro_items';
const FIELDS_TABLE = 'agro_fields';
const READINGS_TABLE = 'agro_sensor_readings';
const TRACE_TABLE = 'agro_trace_events';

type SessionOrg = { id: string; name: string | null; role: string; country: string | null };

async function memberOrgsForUser(userId: string): Promise<SessionOrg[]> {
  const [{ data: owned }, { data: memberships }] = await Promise.all([
    supabaseAdmin
      .from('organizations')
      .select('id, name, country')
      .or(`owner_id.eq.${userId},owner_user_id.eq.${userId}`),
    supabaseAdmin
      .from('organization_members')
      .select('org_id, role, organizations(id, name, country)')
      .eq('user_id', userId)
      .not('accepted_at', 'is', null),
  ]);

  const orgs: SessionOrg[] = [];
  const seen = new Set<string>();

  for (const o of owned || []) {
    if (!seen.has(o.id)) {
      seen.add(o.id);
      orgs.push({ id: o.id, name: o.name ?? null, role: 'owner', country: o.country ?? null });
    }
  }

  for (const m of memberships || []) {
    const org = m.organizations as any;
    if (org && !seen.has(org.id)) {
      seen.add(org.id);
      orgs.push({
        id: org.id,
        name: org.name ?? null,
        role: m.role,
        country: org.country ?? null,
      });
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
        : typeof req.headers?.['x-organization-id'] === 'string'
          ? (req.headers['x-organization-id'] as string)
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

function handleError(res: Response, err: any) {
  res.status(500).json({ error: err?.message ?? 'Internal error' });
}

// ─── Registros genéricos (agro_items) ────────────────────────────────────────

// GET /api/v1/agro/dashboard — KPIs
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
    handleError(res, err);
  }
});

// GET /api/v1/agro/items — listado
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
    handleError(res, err);
  }
});

// POST /api/v1/agro/items — crear
router.post('/items', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const { name, data } = req.body;
    const { data: item, error } = await supabaseAdmin
      .from(TABLE)
      .insert({ org_id: org.id, name, data, status: 'active' })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ success: true, item });
  } catch (err: any) {
    handleError(res, err);
  }
});

// PUT /api/v1/agro/items/:id — actualizar
router.put('/items/:id', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const { id } = req.params;
    const { name, data, status } = req.body;

    const { data: item, error } = await supabaseAdmin
      .from(TABLE)
      .update({ name, data, status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('org_id', org.id)
      .select()
      .single();

    if (error) throw error;
    res.json({ success: true, item });
  } catch (err: any) {
    handleError(res, err);
  }
});

// DELETE /api/v1/agro/items/:id — eliminar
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
      handleError(res, err);
    }
  }
);

// ─── Campos productivos (agro_fields) ────────────────────────────────────────

const fieldSchema = z.object({
  name: z.string().min(1).max(255),
  crop_type: z.string().max(120).nullish(),
  variety: z.string().max(120).nullish(),
  hectares: z.number().nonnegative().nullish(),
  lat: z.number().min(-90).max(90).nullish(),
  lng: z.number().min(-180).max(180).nullish(),
  season: z.string().max(60).nullish(),
  status: z.enum(['active', 'fallow', 'harvested', 'inactive']).optional(),
  yield_estimate: z.number().nonnegative().nullish(),
  planted_at: z.string().nullish(),
  expected_harvest_at: z.string().nullish(),
  data: z.record(z.string(), z.unknown()).optional(),
});

function fieldPayload(body: z.infer<typeof fieldSchema>) {
  return {
    name: body.name,
    crop_type: body.crop_type ?? null,
    variety: body.variety ?? null,
    hectares: body.hectares ?? null,
    lat: body.lat ?? null,
    lng: body.lng ?? null,
    season: body.season ?? null,
    status: body.status ?? 'active',
    yield_estimate: body.yield_estimate ?? null,
    planted_at: body.planted_at ?? null,
    expected_harvest_at: body.expected_harvest_at ?? null,
    data: body.data ?? {},
  };
}

// GET /api/v1/agro/fields
router.get('/fields', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const { data, error } = await supabaseAdmin
      .from(FIELDS_TABLE)
      .select('*')
      .eq('org_id', org.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ success: true, fields: data });
  } catch (err: any) {
    handleError(res, err);
  }
});

// POST /api/v1/agro/fields
router.post('/fields', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const parsed = fieldSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
      return;
    }

    const { data: field, error } = await supabaseAdmin
      .from(FIELDS_TABLE)
      .insert({ org_id: org.id, ...fieldPayload(parsed.data) })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ success: true, field });
  } catch (err: any) {
    handleError(res, err);
  }
});

// PUT /api/v1/agro/fields/:id
router.put(
  '/fields/:id',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;

      const parsed = fieldSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
        return;
      }
      if (parsed.data.name === undefined && Object.keys(parsed.data).length === 0) {
        res.status(400).json({ error: 'VALIDATION', message: 'Nada para actualizar' });
        return;
      }

      const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (parsed.data.name !== undefined) payload.name = parsed.data.name;
      for (const key of [
        'crop_type',
        'variety',
        'hectares',
        'lat',
        'lng',
        'season',
        'yield_estimate',
        'planted_at',
        'expected_harvest_at',
      ] as const) {
        if (parsed.data[key] !== undefined) payload[key] = parsed.data[key] ?? null;
      }
      if (parsed.data.status !== undefined) payload.status = parsed.data.status;
      if (parsed.data.data !== undefined) payload.data = parsed.data.data;

      const { data: field, error } = await supabaseAdmin
        .from(FIELDS_TABLE)
        .update(payload)
        .eq('id', req.params.id)
        .eq('org_id', org.id)
        .select()
        .single();

      if (error) throw error;
      res.json({ success: true, field });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// DELETE /api/v1/agro/fields/:id
router.delete(
  '/fields/:id',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;

      const { error } = await supabaseAdmin
        .from(FIELDS_TABLE)
        .delete()
        .eq('id', req.params.id)
        .eq('org_id', org.id);

      if (error) throw error;
      res.json({ success: true });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// ─── Lecturas de sensores (agro_sensor_readings) ─────────────────────────────

const readingSchema = z.object({
  field_id: z.string().uuid().nullish(),
  device_id: z.string().max(120).nullish(),
  metric: z.string().min(1).max(80),
  value: z.number(),
  unit: z.string().max(30).nullish(),
  recorded_at: z.string().nullish(),
  source: z.enum(['manual', 'device', 'api']).optional(),
});

const SENSOR_METRICS = [
  'soil_moisture',
  'soil_temperature',
  'air_temperature',
  'humidity',
  'rainfall',
  'wind_speed',
  'solar_radiation',
  'ndvi',
  'ph',
  'ec',
] as const;

// GET /api/v1/agro/readings?field_id=&metric=&limit=
router.get('/readings', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    let query = supabaseAdmin
      .from(READINGS_TABLE)
      .select('*')
      .eq('org_id', org.id)
      .order('recorded_at', { ascending: false })
      .limit(Math.min(Number(req.query.limit) || 100, 500));

    if (typeof req.query.field_id === 'string' && req.query.field_id) {
      query = query.eq('field_id', req.query.field_id);
    }
    if (typeof req.query.metric === 'string' && req.query.metric) {
      query = query.eq('metric', req.query.metric);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Última lectura por métrica (resumen para el dashboard)
    const latestByMetric = new Map<string, unknown>();
    for (const row of data ?? []) {
      const key = String((row as any).metric);
      if (!latestByMetric.has(key)) latestByMetric.set(key, row);
    }

    res.json({
      success: true,
      readings: data,
      latest_by_metric: Object.fromEntries(latestByMetric),
      metric_catalog: SENSOR_METRICS,
    });
  } catch (err: any) {
    handleError(res, err);
  }
});

// POST /api/v1/agro/readings — acepta objeto único o array (bulk ingest de devices)
router.post('/readings', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const raw = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.readings)
        ? req.body.readings
        : [req.body];
    if (raw.length === 0 || raw.length > 500) {
      res.status(400).json({ error: 'VALIDATION', message: 'Entre 1 y 500 lecturas por request' });
      return;
    }

    const parsed = z.array(readingSchema).safeParse(raw);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
      return;
    }

    // Validar que los field_id referenciados pertenezcan a la org
    const fieldIds = [...new Set(parsed.data.map((r) => r.field_id).filter(Boolean))] as string[];
    if (fieldIds.length > 0) {
      const { data: fields, error: fieldsError } = await supabaseAdmin
        .from(FIELDS_TABLE)
        .select('id')
        .eq('org_id', org.id)
        .in('id', fieldIds);
      if (fieldsError) throw fieldsError;
      const valid = new Set((fields ?? []).map((f: any) => f.id));
      if (fieldIds.some((id) => !valid.has(id))) {
        res
          .status(403)
          .json({ error: 'FORBIDDEN', message: 'field_id no pertenece a la organización' });
        return;
      }
    }

    const rows = parsed.data.map((r) => ({
      org_id: org.id,
      field_id: r.field_id ?? null,
      device_id: r.device_id ?? null,
      metric: r.metric,
      value: r.value,
      unit: r.unit ?? null,
      recorded_at: r.recorded_at ?? new Date().toISOString(),
      source: r.source ?? 'manual',
    }));

    const { data: inserted, error } = await supabaseAdmin
      .from(READINGS_TABLE)
      .insert(rows)
      .select();

    if (error) throw error;
    res.status(201).json({ success: true, inserted: inserted?.length ?? 0, readings: inserted });
  } catch (err: any) {
    handleError(res, err);
  }
});

// ─── Trazabilidad por lote (agro_trace_events) ───────────────────────────────

const TRACE_EVENT_TYPES = [
  'sowing',
  'germination',
  'irrigation',
  'fertilization',
  'treatment',
  'scouting',
  'harvest',
  'drying',
  'storage',
  'shipment',
  'sale',
  'certification',
  'other',
] as const;

const traceSchema = z.object({
  lot_code: z.string().min(1).max(120),
  field_id: z.string().uuid().nullish(),
  event_type: z.enum(TRACE_EVENT_TYPES),
  notes: z.string().max(2000).nullish(),
  occurred_at: z.string().nullish(),
  data: z.record(z.string(), z.unknown()).optional(),
});

// GET /api/v1/agro/trace?lot_code=&limit=
router.get('/trace', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    let query = supabaseAdmin
      .from(TRACE_TABLE)
      .select('*, agro_fields(name, crop_type)')
      .eq('org_id', org.id)
      .order('occurred_at', { ascending: false })
      .limit(Math.min(Number(req.query.limit) || 100, 500));

    if (typeof req.query.lot_code === 'string' && req.query.lot_code) {
      query = query.eq('lot_code', req.query.lot_code);
    }

    const { data, error } = await query;
    if (error) throw error;

    const lots = [...new Set((data ?? []).map((e: any) => e.lot_code))];
    res.json({ success: true, events: data, lots, event_types: TRACE_EVENT_TYPES });
  } catch (err: any) {
    handleError(res, err);
  }
});

// POST /api/v1/agro/trace
router.post('/trace', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const parsed = traceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
      return;
    }

    if (parsed.data.field_id) {
      const { data: field, error: fieldError } = await supabaseAdmin
        .from(FIELDS_TABLE)
        .select('id')
        .eq('id', parsed.data.field_id)
        .eq('org_id', org.id)
        .maybeSingle();
      if (fieldError) throw fieldError;
      if (!field) {
        res
          .status(403)
          .json({ error: 'FORBIDDEN', message: 'field_id no pertenece a la organización' });
        return;
      }
    }

    const { data: event, error } = await supabaseAdmin
      .from(TRACE_TABLE)
      .insert({
        org_id: org.id,
        lot_code: parsed.data.lot_code,
        field_id: parsed.data.field_id ?? null,
        event_type: parsed.data.event_type,
        notes: parsed.data.notes ?? null,
        occurred_at: parsed.data.occurred_at ?? new Date().toISOString(),
        data: parsed.data.data ?? {},
        created_by: req.user?.id ?? null,
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ success: true, event });
  } catch (err: any) {
    handleError(res, err);
  }
});

// ─── Mercado y clima (fuentes externas) ──────────────────────────────────────

// GET /api/v1/agro/market?country=UY — indicadores macro agro (World Bank)
router.get('/market', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const countryParam =
      typeof req.query.country === 'string' && req.query.country.trim()
        ? req.query.country
        : org.country;
    const indicators = await getAgroMacroIndicators(countryParam);

    res.json({
      success: true,
      country: toIso3(countryParam),
      indicators,
      source: 'worldbank',
    });
  } catch (err: any) {
    handleError(res, err);
  }
});

// GET /api/v1/agro/weather?field_id= | ?lat=&lng= — clima Open-Meteo
router.get('/weather', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    let lat: number | null = null;
    let lng: number | null = null;

    if (typeof req.query.field_id === 'string' && req.query.field_id) {
      const { data: field, error } = await supabaseAdmin
        .from(FIELDS_TABLE)
        .select('id, lat, lng')
        .eq('id', req.query.field_id)
        .eq('org_id', org.id)
        .maybeSingle();
      if (error) throw error;
      if (!field) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Campo no encontrado' });
        return;
      }
      lat = field.lat !== null ? Number(field.lat) : null;
      lng = field.lng !== null ? Number(field.lng) : null;
    } else if (req.query.lat !== undefined && req.query.lng !== undefined) {
      lat = Number(req.query.lat);
      lng = Number(req.query.lng);
    }

    if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) {
      res.status(400).json({
        error: 'VALIDATION',
        message: 'Se requiere field_id o lat/lng para consultar el clima',
      });
      return;
    }

    const weather = await getFieldWeather(lat, lng);
    if (!weather) {
      res.status(502).json({ error: 'UPSTREAM', message: 'Open-Meteo no respondió' });
      return;
    }
    res.json({ success: true, weather });
  } catch (err: any) {
    handleError(res, err);
  }
});

// ─── Overview agregado ───────────────────────────────────────────────────────

// GET /api/v1/agro/overview — KPIs + clima + mercado + sensores en una llamada
router.get('/overview', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const [fieldsRes, itemsRes, readingsRes, traceRes, market] = await Promise.all([
      supabaseAdmin.from(FIELDS_TABLE).select('*').eq('org_id', org.id),
      supabaseAdmin.from(TABLE).select('id, name, status, revenue').eq('org_id', org.id),
      supabaseAdmin
        .from(READINGS_TABLE)
        .select('*')
        .eq('org_id', org.id)
        .order('recorded_at', { ascending: false })
        .limit(200),
      supabaseAdmin
        .from(TRACE_TABLE)
        .select('id', { count: 'exact', head: true })
        .eq('org_id', org.id),
      getAgroMacroIndicators(org.country),
    ]);

    for (const res_ of [fieldsRes, itemsRes, readingsRes, traceRes]) {
      if (res_.error) throw res_.error;
    }

    const fields = fieldsRes.data ?? [];
    const items = itemsRes.data ?? [];
    const readings = readingsRes.data ?? [];

    const latestByMetric = new Map<string, any>();
    for (const row of readings) {
      const key = String(row.metric);
      if (!latestByMetric.has(key)) latestByMetric.set(key, row);
    }

    // Clima del primer campo con coordenadas
    const geoField =
      fields.find((f: any) => f.lat !== null && f.lng !== null && f.status === 'active') ??
      fields.find((f: any) => f.lat !== null && f.lng !== null);
    const weather = geoField
      ? await getFieldWeather(Number(geoField.lat), Number(geoField.lng))
      : null;

    const totalHectares = fields.reduce(
      (sum: number, f: any) => sum + (Number(f.hectares) || 0),
      0
    );
    const activeFields = fields.filter((f: any) => f.status === 'active').length;

    res.json({
      success: true,
      org: { id: org.id, name: org.name, country: org.country },
      metrics: {
        fields_total: fields.length,
        fields_active: activeFields,
        total_hectares: totalHectares,
        items_total: items.length,
        items_active: items.filter((i: any) => i.status === 'active').length,
        items_revenue: items.reduce((sum: number, i: any) => sum + (Number(i.revenue) || 0), 0),
        readings_total: readings.length,
        trace_events_total: traceRes.count ?? 0,
      },
      fields,
      items,
      latest_by_metric: Object.fromEntries(latestByMetric),
      metric_catalog: SENSOR_METRICS,
      trace_event_types: TRACE_EVENT_TYPES,
      weather,
      weather_field_id: geoField?.id ?? null,
      market: { country: toIso3(org.country), indicators: market, source: 'worldbank' },
    });
  } catch (err: any) {
    handleError(res, err);
  }
});

// ─── Uruguay open data (/uy/*) ───────────────────────────────────────────────
// Datos públicos nacionales: auth requerida pero sin org-scoping (no son datos de la org).

// GET /api/v1/agro/uy/soil-water?lat=&lng= | ?field_id=
router.get(
  '/uy/soil-water',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      let lat: number | null = null;
      let lng: number | null = null;

      if (typeof req.query.field_id === 'string' && req.query.field_id) {
        const org = await resolveSessionOrg(req, res);
        if (!org) return;
        const { data: field, error } = await supabaseAdmin
          .from(FIELDS_TABLE)
          .select('id, lat, lng')
          .eq('id', req.query.field_id)
          .eq('org_id', org.id)
          .maybeSingle();
        if (error) throw error;
        if (!field) {
          res.status(404).json({ error: 'NOT_FOUND', message: 'Campo no encontrado' });
          return;
        }
        lat = field.lat !== null ? Number(field.lat) : null;
        lng = field.lng !== null ? Number(field.lng) : null;
      } else {
        lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
        lng = req.query.lng !== undefined ? Number(req.query.lng) : null;
      }

      if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) {
        res.status(400).json({ error: 'VALIDATION', message: 'Se requiere field_id o lat/lng' });
        return;
      }

      const [soil, station] = await Promise.all([
        getSoilWater(lat, lng),
        Promise.resolve(nearestIniaStation(lat, lng)),
      ]);
      // Persiste la serie histórica de la celda (on-demand, cacheada; no bloquea)
      void syncIniaCell(lat, lng, 3).catch((e) =>
        console.warn('[Agro] syncIniaCell failed', String(e))
      );
      res.json({ success: true, soil_water: soil, nearest_inia_station: station });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// GET /api/v1/agro/uy/inia-stations — catálogo + estación más cercana opcional (?lat&lng)
router.get(
  '/uy/inia-stations',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : null;
    res.json({
      success: true,
      stations: INIA_STATIONS,
      nearest:
        lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng)
          ? nearestIniaStation(lat, lng)
          : null,
    });
  }
);

// GET /api/v1/agro/uy/inia-stations/:key/latest — resumen diario de una estación
router.get(
  '/uy/inia-stations/:key/latest',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const summary = await getIniaStationSummary(String(req.params.key));
      if (!summary) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Estación no encontrada' });
        return;
      }
      res.json({ success: true, summary });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// GET /api/v1/agro/uy/inumet/latest — observaciones horarias INUMET (WIS2)
router.get(
  '/uy/inumet/latest',
  requireAuthDevBypass,
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const stations = await getInumetLatest();
      res.json({ success: true, count: stations.length, stations, source: 'INUMET WIS2' });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// GET /api/v1/agro/uy/market — pizarra granos + ganado + precio tierra
router.get(
  '/uy/market',
  requireAuthDevBypass,
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const market = await getMarketUY();
      res.json({ success: true, market });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// GET /api/v1/agro/uy/livestock — resumen DICOSE por departamento
router.get(
  '/uy/livestock',
  requireAuthDevBypass,
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const summary = await getDicoseSummary();
      if (!summary) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'DICOSE no disponible' });
        return;
      }
      res.json({ success: true, dicose: summary });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// GET /api/v1/agro/uy/datasets?q=&organization= — buscador CKAN
router.get(
  '/uy/datasets',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await searchAgroDatasets({
        q: typeof req.query.q === 'string' ? req.query.q : 'agro',
        organization:
          typeof req.query.organization === 'string' ? req.query.organization : undefined,
        rows: typeof req.query.rows === 'string' ? Number(req.query.rows) : 20,
      });
      res.json({
        success: true,
        count: result.count,
        datasets: result.results.map((p) => ({
          id: p.id,
          name: p.name,
          title: p.title ?? p.name,
          organization: p.organization?.title ?? p.organization?.name ?? null,
          modified: p.metadata_modified ?? null,
          resources: (p.resources ?? [])
            .filter((r) => r.format)
            .map((r) => ({ name: r.name ?? null, format: r.format, url: r.url })),
        })),
      });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// ─── Histórico open data (/uy/history*) ──────────────────────────────────────

let lastEnsureAt = 0;
const ENSURE_GATE_MS = 10 * 60 * 1000;

// GET /api/v1/agro/uy/history?source=&metric=&dims=&from=&to=&limit=
// dims: JSON string {"grain":"Soja"} o pares k=v separados por coma
router.get(
  '/uy/history',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const dims: Record<string, string> = {};
      if (typeof req.query.dims === 'string' && req.query.dims) {
        try {
          const parsed = JSON.parse(req.query.dims);
          if (parsed && typeof parsed === 'object') Object.assign(dims, parsed);
        } catch {
          for (const pair of req.query.dims.split(',')) {
            const [k, v] = pair.split('=');
            if (k && v) dims[k.trim()] = v.trim();
          }
        }
      }

      // Sync en background si alguna fuente está stale (no bloquea la respuesta)
      if (Date.now() - lastEnsureAt > ENSURE_GATE_MS) {
        lastEnsureAt = Date.now();
        void ensureHistorySynced().catch(() => {});
      }

      const points = await queryHistory({
        source: typeof req.query.source === 'string' ? req.query.source : undefined,
        metric: typeof req.query.metric === 'string' ? req.query.metric : undefined,
        dims: Object.keys(dims).length > 0 ? dims : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined,
      });
      res.json({ success: true, count: points.length, points });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// GET /api/v1/agro/uy/history/series — series disponibles para gráficos
router.get(
  '/uy/history/series',
  requireAuthDevBypass,
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const series = await listHistorySeries();
      res.json({ success: true, count: series.length, series });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// POST /api/v1/agro/uy/sync — fuerza sincronización (body opcional {sources:[...]})
router.post('/uy/sync', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const sources = Array.isArray(req.body?.sources) ? req.body.sources.map(String) : undefined;
    const results = await syncHistory(sources);
    res.json({ success: true, results });
  } catch (err: any) {
    handleError(res, err);
  }
});

// ─── Ingest de sensores (/ingest) ────────────────────────────────────────────
// Auth dual: X-API-Key (org-scoped, devices/edge) o sesión JWT.
// Body: objeto único, {readings:[...]}, o array — mismos campos que POST /readings.

const ingestAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
  if (req.headers['x-api-key']) {
    next();
    return;
  }
  void requireAuthDevBypass(req, res, next);
};

router.post('/ingest', ingestAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Resolver org: API key primero, sesión después
    let org: SessionOrg | null = null;
    let via: 'api_key' | 'session' = 'session';
    const apiKey = req.headers['x-api-key'];
    if (typeof apiKey === 'string' && apiKey) {
      const validation = await validateApiKey(apiKey);
      if (!validation.valid || !validation.organizationId) {
        res
          .status(401)
          .json({ error: 'UNAUTHORIZED', message: 'API key inválida o cuota excedida' });
        return;
      }
      const orgRow = validation.organization as
        { id?: string; name?: string; country?: string } | undefined;
      org = {
        id: validation.organizationId,
        name: orgRow?.name ?? null,
        role: 'api_key',
        country: orgRow?.country ?? null,
      };
      via = 'api_key';
    } else {
      org = await resolveSessionOrg(req, res);
      if (!org) return;
    }

    const raw = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.readings)
        ? req.body.readings
        : [req.body];
    if (raw.length === 0 || raw.length > 500) {
      res.status(400).json({ error: 'VALIDATION', message: 'Entre 1 y 500 lecturas por request' });
      return;
    }

    const parsed = z.array(readingSchema).safeParse(raw);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
      return;
    }

    const fieldIds = [...new Set(parsed.data.map((r) => r.field_id).filter(Boolean))] as string[];
    if (fieldIds.length > 0) {
      const { data: fields, error: fieldsError } = await supabaseAdmin
        .from(FIELDS_TABLE)
        .select('id')
        .eq('org_id', org.id)
        .in('id', fieldIds);
      if (fieldsError) throw fieldsError;
      const valid = new Set((fields ?? []).map((f: any) => f.id));
      if (fieldIds.some((id) => !valid.has(id))) {
        res
          .status(403)
          .json({ error: 'FORBIDDEN', message: 'field_id no pertenece a la organización' });
        return;
      }
    }

    const rows = parsed.data.map((r) => ({
      org_id: org!.id,
      field_id: r.field_id ?? null,
      device_id: r.device_id ?? null,
      metric: r.metric,
      value: r.value,
      unit: r.unit ?? null,
      recorded_at: r.recorded_at ?? new Date().toISOString(),
      source: via === 'api_key' ? 'device' : (r.source ?? 'device'),
    }));

    const { data: inserted, error } = await supabaseAdmin
      .from(READINGS_TABLE)
      .insert(rows)
      .select();
    if (error) throw error;
    res.status(201).json({ success: true, via, inserted: inserted?.length ?? 0 });
  } catch (err: any) {
    handleError(res, err);
  }
});

// ─── Sub-routers agro (alertas, rinde, scouting, atestación) ─────────────────
// El verify de lote es público (la prueba son los eventos + hash determinista);
// el resto pasa por requireAuthDevBypass + resolveSessionOrg (membresía verificada).
router.use(createAgroPublicVerifyRouter());
router.use(requireAuthDevBypass, createAgroAlertsRouter(supabaseAdmin, resolveSessionOrg));
router.use(requireAuthDevBypass, createAgroYieldRouter(supabaseAdmin, resolveSessionOrg));
router.use(requireAuthDevBypass, createAgroScoutingRouter(supabaseAdmin, resolveSessionOrg));
router.use(requireAuthDevBypass, createAgroAttestRouter(resolveSessionOrg));

export default router;
