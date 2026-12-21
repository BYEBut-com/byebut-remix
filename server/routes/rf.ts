/**
 * RF Sensing API — vertical de radio definida por software (SDR).
 * Diseño: docs/RF_SENSING.md. Recepción pasiva únicamente.
 *
 * Dominio:
 * - Dispositivos SDR (rf_devices): dongles RTL-SDR y compatibles por org
 * - Lecturas demoduladas (rf_readings): eventos rtl_433/ADS-B/AIS/etc.
 * - Snapshots de espectro (rf_spectrum_snapshots): bins de potencia
 *
 * Auth: JWT (requireAuthDevBypass) + org-scoping por membresía — mismo
 * patrón que agro.ts. El device-agent edge usa el mismo contrato.
 */

import { Router, Response } from 'express';
import { z } from 'zod';
import { requireAuthDevBypass } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();
const DEVICES_TABLE = 'rf_devices';
const READINGS_TABLE = 'rf_readings';
const SPECTRUM_TABLE = 'rf_spectrum_snapshots';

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

// ─── KPIs del vertical ───────────────────────────────────────────────────────

// GET /api/v1/rf/dashboard
router.get('/dashboard', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const since24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const [{ data: devices }, { data: readings24h }, { count: readingsTotal }] = await Promise.all([
      supabaseAdmin.from(DEVICES_TABLE).select('*').eq('org_id', org.id),
      supabaseAdmin
        .from(READINGS_TABLE)
        .select('protocol, band_mhz')
        .eq('org_id', org.id)
        .gte('recorded_at', since24h),
      supabaseAdmin
        .from(READINGS_TABLE)
        .select('*', { count: 'exact', head: true })
        .eq('org_id', org.id),
    ]);

    const byProtocol = new Map<string, number>();
    const byBand = new Map<number, number>();
    for (const r of readings24h ?? []) {
      const p = String((r as any).protocol ?? 'unknown');
      byProtocol.set(p, (byProtocol.get(p) ?? 0) + 1);
      const b = Number((r as any).band_mhz);
      if (Number.isFinite(b)) {
        const key = Math.round(b * 10) / 10;
        byBand.set(key, (byBand.get(key) ?? 0) + 1);
      }
    }

    res.json({
      success: true,
      devices: devices ?? [],
      devices_active: (devices ?? []).filter((d: any) => d.status === 'active').length,
      readings_total: readingsTotal ?? 0,
      readings_24h: readings24h?.length ?? 0,
      top_protocols_24h: [...byProtocol.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([protocol, count]) => ({ protocol, count })),
      top_bands_24h: [...byBand.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([band_mhz, count]) => ({ band_mhz, count })),
    });
  } catch (err: any) {
    handleError(res, err);
  }
});

// ─── Dispositivos SDR ────────────────────────────────────────────────────────

const deviceSchema = z.object({
  name: z.string().min(1).max(120),
  sdr_model: z.string().max(80).nullish(),
  antenna: z.string().max(120).nullish(),
  capabilities: z.record(z.string(), z.any()).optional(),
  location: z.string().max(200).nullish(),
});

// GET /api/v1/rf/devices
router.get('/devices', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const { data, error } = await supabaseAdmin
      .from(DEVICES_TABLE)
      .select('*')
      .eq('org_id', org.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ success: true, devices: data });
  } catch (err: any) {
    handleError(res, err);
  }
});

// POST /api/v1/rf/devices
router.post('/devices', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const parsed = deviceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
      return;
    }

    const { data: device, error } = await supabaseAdmin
      .from(DEVICES_TABLE)
      .insert({
        org_id: org.id,
        name: parsed.data.name,
        sdr_model: parsed.data.sdr_model ?? null,
        antenna: parsed.data.antenna ?? null,
        capabilities: parsed.data.capabilities ?? {},
        location: parsed.data.location ?? null,
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ success: true, device });
  } catch (err: any) {
    handleError(res, err);
  }
});

// PATCH /api/v1/rf/devices/:id — heartbeat/status desde el edge
router.patch(
  '/devices/:id',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof req.body?.status === 'string') patch.status = req.body.status;
      if (typeof req.body?.last_seen === 'boolean' && req.body.last_seen) {
        patch.last_seen_at = new Date().toISOString();
      }
      if (typeof req.body?.location === 'string') patch.location = req.body.location;

      const { data, error } = await supabaseAdmin
        .from(DEVICES_TABLE)
        .update(patch)
        .eq('id', req.params.id)
        .eq('org_id', org.id)
        .select()
        .single();

      if (error) throw error;
      res.json({ success: true, device: data });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// ─── Lecturas demoduladas ────────────────────────────────────────────────────

const readingSchema = z.object({
  device_id: z.string().uuid().nullish(),
  device_label: z.string().max(120).nullish(),
  band_mhz: z.number().min(0).max(6000).nullish(),
  protocol: z.string().min(1).max(80),
  source_id: z.string().max(120).nullish(),
  metric: z.string().max(80).nullish(),
  value_num: z.number().nullish(),
  value_text: z.string().max(2000).nullish(),
  unit: z.string().max(30).nullish(),
  confidence: z.number().min(0).max(1).nullish(),
  raw: z.record(z.string(), z.any()).nullish(),
  recorded_at: z.string().nullish(),
  source: z.enum(['device', 'sim', 'api', 'manual']).optional(),
});

// GET /api/v1/rf/readings?protocol=&band_mhz=&device_id=&limit=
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

    if (typeof req.query.protocol === 'string' && req.query.protocol) {
      query = query.eq('protocol', req.query.protocol);
    }
    if (typeof req.query.device_id === 'string' && req.query.device_id) {
      query = query.eq('device_id', req.query.device_id);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.json({ success: true, readings: data });
  } catch (err: any) {
    handleError(res, err);
  }
});

// POST /api/v1/rf/readings — objeto único o array (bulk ingest del edge/sim)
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

    // device_id referenciados deben pertenecer a la org
    const deviceIds = [...new Set(parsed.data.map((r) => r.device_id).filter(Boolean))] as string[];
    if (deviceIds.length > 0) {
      const { data: devices, error: devicesError } = await supabaseAdmin
        .from(DEVICES_TABLE)
        .select('id')
        .eq('org_id', org.id)
        .in('id', deviceIds);
      if (devicesError) throw devicesError;
      const valid = new Set((devices ?? []).map((d: any) => d.id));
      if (deviceIds.some((id) => !valid.has(id))) {
        res
          .status(403)
          .json({ error: 'FORBIDDEN', message: 'device_id no pertenece a la organización' });
        return;
      }
    }

    const rows = parsed.data.map((r) => ({
      org_id: org.id,
      device_id: r.device_id ?? null,
      device_label: r.device_label ?? null,
      band_mhz: r.band_mhz ?? null,
      protocol: r.protocol,
      source_id: r.source_id ?? null,
      metric: r.metric ?? null,
      value_num: r.value_num ?? null,
      value_text: r.value_text ?? null,
      unit: r.unit ?? null,
      confidence: r.confidence ?? null,
      raw: r.raw ?? null,
      recorded_at: r.recorded_at ?? new Date().toISOString(),
      source: r.source ?? 'device',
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

// ─── Snapshots de espectro ──────────────────────────────────────────────────

const spectrumSchema = z.object({
  device_id: z.string().uuid().nullish(),
  center_mhz: z.number().min(0).max(6000),
  span_mhz: z.number().min(0.001).max(3000),
  bins: z.array(z.number()).min(2).max(4096),
  peak_mhz: z.number().min(0).max(6000).nullish(),
  noise_floor_dbm: z.number().nullish(),
  recorded_at: z.string().nullish(),
});

// GET /api/v1/rf/spectrum/latest?device_id=
router.get(
  '/spectrum/latest',
  requireAuthDevBypass,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveSessionOrg(req, res);
      if (!org) return;

      let query = supabaseAdmin
        .from(SPECTRUM_TABLE)
        .select('*')
        .eq('org_id', org.id)
        .order('recorded_at', { ascending: false })
        .limit(10);
      if (typeof req.query.device_id === 'string' && req.query.device_id) {
        query = query.eq('device_id', req.query.device_id);
      }

      const { data, error } = await query;
      if (error) throw error;
      res.json({ success: true, snapshots: data });
    } catch (err: any) {
      handleError(res, err);
    }
  }
);

// POST /api/v1/rf/spectrum — snapshot de bins de potencia
router.post('/spectrum', requireAuthDevBypass, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const org = await resolveSessionOrg(req, res);
    if (!org) return;

    const parsed = spectrumSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION', details: parsed.error.flatten() });
      return;
    }

    const { data: snapshot, error } = await supabaseAdmin
      .from(SPECTRUM_TABLE)
      .insert({
        org_id: org.id,
        device_id: parsed.data.device_id ?? null,
        center_mhz: parsed.data.center_mhz,
        span_mhz: parsed.data.span_mhz,
        bin_count: parsed.data.bins.length,
        bins: parsed.data.bins,
        peak_mhz: parsed.data.peak_mhz ?? null,
        noise_floor_dbm: parsed.data.noise_floor_dbm ?? null,
        recorded_at: parsed.data.recorded_at ?? new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ success: true, snapshot });
  } catch (err: any) {
    handleError(res, err);
  }
});

export default router;
