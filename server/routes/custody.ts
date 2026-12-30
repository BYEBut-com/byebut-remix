/**
 * Custody Scan-Chain Routes — dominio logístico/custodia.
 *
 * Diseño: docs/CUSTODY_SCAN_CHAIN_DESIGN.md
 *
 * Dos superficies:
 *   custodyRouter  (auth)  → /api/v1/custody/*   CRUD shipments + ingest de eventos
 *   trackRouter    (público) → /api/v1/track/*   timeline + verify sin login
 *
 * Auth dual en custodyRouter:
 *   - `x-api-key` → validateApiKey (couriers/scanners integrados, org-scoped)
 *   - JWT         → requireAuthDevBypass + org por membresía (dashboard)
 *
 * El evento de escaneo es EL producto: seq + prev_hash + payload_hash +
 * event_hash por shipment (custodyChain.ts). Anomalías → custody_flags,
 * nunca bloquean la cadena (la cadena es testigo, no juez).
 */

import { Router, Response } from 'express';
import { requireAuthDevBypass } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { validateApiKey } from '../services/apiKeys.js';
import {
  buildChainEvent,
  checkEventTransition,
  detectAnomalies,
  verifyChain,
  EVENT_TYPES,
  SECTIONS,
  type CustodyEventInput,
  type ChainEvent,
  type ShipmentStatus,
} from '../services/custodyChain.js';

// ─── Auth dual ──────────────────────────────────────────────────────────────

interface CustodyActor {
  orgId: string;
  actorType: 'user' | 'api_key';
  actorId: string;
  apiKeyId?: string;
}

type OrgRow = { id: string; name: string | null; role: string };

async function memberOrgsForUser(userId: string): Promise<OrgRow[]> {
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

  const orgs: OrgRow[] = [];
  const seen = new Set<string>();
  for (const o of owned || []) {
    if (!seen.has(o.id)) {
      seen.add(o.id);
      orgs.push({ id: o.id, name: o.name ?? null, role: 'owner' });
    }
  }
  for (const m of memberships || []) {
    const rel = m.organizations as
      { id: string; name: string | null } | { id: string; name: string | null }[] | null;
    const org = Array.isArray(rel) ? rel[0] : rel;
    if (org && !seen.has(org.id)) {
      seen.add(org.id);
      orgs.push({ id: org.id, name: org.name ?? null, role: m.role });
    }
  }
  return orgs;
}

/** Resuelve org + actor: API key primero, JWT después. Null si no autenticado. */
async function resolveCustodyActor(req: AuthenticatedRequest): Promise<CustodyActor | null> {
  const apiKey = req.headers['x-api-key'];
  if (typeof apiKey === 'string' && apiKey.length > 0) {
    const v = await validateApiKey(apiKey);
    if (v.valid && v.organizationId) {
      return {
        orgId: v.organizationId,
        actorType: 'api_key',
        actorId: v.apiKeyId ?? 'unknown',
        apiKeyId: v.apiKeyId,
      };
    }
    return null; // key presente pero inválida → no caer a JWT silenciosamente
  }

  const userId = req.user?.id;
  if (!userId) return null;
  const requested =
    (typeof req.body?.org_id === 'string' && req.body.org_id) ||
    (typeof req.query?.org_id === 'string' && req.query.org_id) ||
    null;
  const orgs = await memberOrgsForUser(userId);
  const org = requested ? orgs.find((o) => o.id === requested) : orgs[0];
  if (!org) return null;
  return { orgId: org.id, actorType: 'user', actorId: userId };
}

function actorMiddleware() {
  return async (req: AuthenticatedRequest, res: Response, next: () => void) => {
    // API key path no necesita JWT
    if (typeof req.headers['x-api-key'] === 'string' && req.headers['x-api-key']) {
      const actor = await resolveCustodyActor(req);
      if (!actor) {
        res.status(401).json({ error: 'INVALID_API_KEY' });
        return;
      }
      (req as AuthenticatedRequest & { custodyActor?: CustodyActor }).custodyActor = actor;
      next();
      return;
    }
    // JWT path
    requireAuthDevBypass(req, res, async () => {
      const actor = await resolveCustodyActor(req);
      if (!actor) {
        res.status(401).json({ error: 'UNAUTHORIZED' });
        return;
      }
      (req as AuthenticatedRequest & { custodyActor?: CustodyActor }).custodyActor = actor;
      next();
    });
  };
}

function getActor(req: AuthenticatedRequest): CustodyActor {
  return (req as AuthenticatedRequest & { custodyActor: CustodyActor }).custodyActor;
}

// ─── Helpers DB ─────────────────────────────────────────────────────────────

async function getShipmentForOrg(shipmentId: string, orgId: string) {
  const { data, error } = await supabaseAdmin
    .from('shipments')
    .select('*')
    .eq('id', shipmentId)
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function findShipmentsByTracking(trackingNumber: string) {
  // tracking_number es UNIQUE por (org_id, tracking_number) — el mismo
  // número puede existir en varias orgs. El track público no puede
  // adivinar la org: si hay más de un match se rechaza como ambiguo
  // (limit 2 alcanza para detectarlo sin traer todo).
  const { data, error } = await supabaseAdmin
    .from('shipments')
    .select('*')
    .eq('tracking_number', trackingNumber)
    .order('created_at', { ascending: false })
    .limit(2);
  if (error) throw error;
  return data ?? [];
}

async function lastChainEvent(shipmentId: string): Promise<ChainEvent | null> {
  const { data } = await supabaseAdmin
    .from('custody_events')
    .select(
      'seq, event_type, section, actor_type, actor_id, payload_hash, prev_hash, event_hash, created_at'
    )
    .eq('shipment_id', shipmentId)
    .order('seq', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as ChainEvent | null) ?? null;
}

async function priorChainEvents(shipmentId: string): Promise<ChainEvent[]> {
  const { data } = await supabaseAdmin
    .from('custody_events')
    .select(
      'seq, event_type, section, actor_type, actor_id, payload_hash, prev_hash, event_hash, created_at, quantity'
    )
    .eq('shipment_id', shipmentId)
    .order('seq', { ascending: true });
  return (data as unknown as ChainEvent[]) ?? [];
}

// ─── Validación de input ────────────────────────────────────────────────────

function parseEventInput(body: Record<string, unknown>): CustodyEventInput | { error: string } {
  const et = body.event_type;
  if (typeof et !== 'string' || !EVENT_TYPES.includes(et as never)) {
    return { error: `event_type inválido — válidos: ${EVENT_TYPES.join(', ')}` };
  }
  const actorType = body.actor_type;
  if (
    actorType !== undefined &&
    !['device', 'user', 'api_key', 'webhook', 'system'].includes(actorType as string)
  ) {
    return { error: 'actor_type inválido' };
  }
  const section = body.section;
  if (section !== undefined && section !== null && !SECTIONS.includes(section as never)) {
    return { error: `section inválida — válidas: ${SECTIONS.join(', ')}` };
  }
  return {
    event_type: et as CustodyEventInput['event_type'],
    actor_type: (actorType as CustodyEventInput['actor_type']) ?? 'system',
    actor_id: String(body.actor_id ?? ''),
    location: (body.location as Record<string, unknown>) ?? null,
    section: (section as CustodyEventInput['section']) ?? null,
    quantity: body.quantity != null ? Number(body.quantity) : null,
    condition: (body.condition as string) ?? null,
    notes: (body.notes as string) ?? null,
    occurred_at: typeof body.occurred_at === 'string' ? body.occurred_at : undefined,
  };
}

// ─── Router autenticado ─────────────────────────────────────────────────────

export const custodyRouter = Router();
custodyRouter.use(actorMiddleware());

// POST /shipments — crear envío
custodyRouter.post('/shipments', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = getActor(req);
    const b = req.body ?? {};
    if (!b.tracking_number || typeof b.tracking_number !== 'string') {
      return res.status(400).json({ error: 'tracking_number requerido' });
    }
    const { data, error } = await supabaseAdmin
      .from('shipments')
      .insert({
        org_id: actor.orgId,
        tracking_number: String(b.tracking_number).trim(),
        kind: b.kind ?? 'package',
        description: b.description ?? null,
        origin: b.origin ?? null,
        destination: b.destination ?? null,
        mode: b.mode ?? 'road',
        carrier_id: b.carrier_id ?? null,
        weight_kg: b.weight_kg ?? null,
        volume_m3: b.volume_m3 ?? null,
        declared_value: b.declared_value ?? null,
        currency: b.currency ?? 'UYU',
        metadata: b.metadata ?? {},
        status: 'created',
      })
      .select()
      .single();
    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'tracking_number ya existe en esta org' });
      }
      throw error;
    }
    // Evento genesis 'created' en la cadena
    await ingestEventInternal(data, actor, {
      event_type: 'created',
      actor_type: actor.actorType === 'api_key' ? 'api_key' : 'user',
      actor_id: actor.actorId,
      section: null,
      location: null,
      quantity: null,
      condition: null,
      notes: b.description ? String(b.description).slice(0, 500) : null,
    });
    return res.status(201).json({ shipment: data });
  } catch (e) {
    console.error('[custody] create shipment:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

// GET /shipments — listar del org
custodyRouter.get('/shipments', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = getActor(req);
    let q = supabaseAdmin
      .from('shipments')
      .select(
        'id, tracking_number, kind, status, mode, origin, destination, carrier_id, weight_kg, declared_value, currency, created_at, updated_at'
      )
      .eq('org_id', actor.orgId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (typeof req.query.status === 'string') q = q.eq('status', req.query.status);
    if (typeof req.query.tracking_number === 'string') {
      q = q.ilike('tracking_number', `%${req.query.tracking_number}%`);
    }
    const { data, error } = await q;
    if (error) throw error;
    return res.json({ shipments: data ?? [] });
  } catch (e) {
    console.error('[custody] list shipments:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

// GET /shipments/:id — detalle + últimos eventos
custodyRouter.get('/shipments/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = getActor(req);
    const shipment = await getShipmentForOrg(String(req.params.id), actor.orgId);
    if (!shipment) return res.status(404).json({ error: 'shipment_not_found' });
    const { data: events } = await supabaseAdmin
      .from('custody_events')
      .select(
        'id, seq, event_type, section, actor_type, actor_id, location, quantity, condition, notes, event_hash, prev_hash, anomalies, created_at'
      )
      .eq('shipment_id', shipment.id)
      .order('seq', { ascending: false })
      .limit(50);
    const { data: flags } = await supabaseAdmin
      .from('custody_flags')
      .select('*')
      .eq('shipment_id', shipment.id)
      .is('resolved_at', null);
    return res.json({ shipment, events: events ?? [], open_flags: flags ?? [] });
  } catch (e) {
    console.error('[custody] get shipment:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

// GET /shipments/:id/events — timeline completo
custodyRouter.get('/shipments/:id/events', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = getActor(req);
    const shipment = await getShipmentForOrg(String(req.params.id), actor.orgId);
    if (!shipment) return res.status(404).json({ error: 'shipment_not_found' });
    const { data, error } = await supabaseAdmin
      .from('custody_events')
      .select(
        'id, seq, event_type, section, actor_type, actor_id, location, quantity, condition, notes, payload_hash, prev_hash, event_hash, l1_anchor, anomalies, created_at'
      )
      .eq('shipment_id', shipment.id)
      .order('seq', { ascending: true });
    if (error) throw error;
    return res.json({ events: data ?? [], head_hash: shipment.head_hash });
  } catch (e) {
    console.error('[custody] events:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

// POST /shipments/:id/events — ★ ingestar evento de escaneo
custodyRouter.post('/shipments/:id/events', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = getActor(req);
    const shipment = await getShipmentForOrg(String(req.params.id), actor.orgId);
    if (!shipment) return res.status(404).json({ error: 'shipment_not_found' });
    if (shipment.status === 'delivered' || shipment.status === 'returned') {
      return res.status(409).json({ error: `shipment_${shipment.status}_es_terminal` });
    }

    const parsed = parseEventInput(req.body ?? {});
    if ('error' in parsed) return res.status(400).json({ error: parsed.error });
    // El actor autenticado es la fuente de verdad — el body no puede suplantarlo
    parsed.actor_type = actor.actorType === 'api_key' ? 'api_key' : 'user';
    parsed.actor_id = actor.actorId;

    const idempotencyKey =
      (typeof req.headers['idempotency-key'] === 'string' &&
        req.headers['idempotency-key'].trim()) ||
      (typeof req.body?.idempotency_key === 'string' && req.body.idempotency_key.trim()) ||
      null;

    const result = await ingestEventInternal(shipment, actor, parsed, {
      idempotency_key: idempotencyKey,
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error, anomalies: result.anomalies });
    }
    return res.status(result.idempotent ? 200 : 201).json(result);
  } catch (e) {
    console.error('[custody] ingest event:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

// POST /shipments/:id/custody-transfer — traspaso formal de custodia
custodyRouter.post(
  '/shipments/:id/custody-transfer',
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const shipment = await getShipmentForOrg(String(req.params.id), actor.orgId);
      if (!shipment) return res.status(404).json({ error: 'shipment_not_found' });
      const b = req.body ?? {};
      const parsed = parseEventInput({
        ...b,
        event_type: 'custody_transfer',
        notes: b.notes ?? `transfer to ${b.to_actor_id ?? 'unknown'}`,
      });
      if ('error' in parsed) return res.status(400).json({ error: parsed.error });
      parsed.actor_type = actor.actorType === 'api_key' ? 'api_key' : 'user';
      parsed.actor_id = actor.actorId;
      const idempotencyKey =
        (typeof req.headers['idempotency-key'] === 'string' &&
          req.headers['idempotency-key'].trim()) ||
        (typeof b.idempotency_key === 'string' && b.idempotency_key.trim()) ||
        null;
      const result = await ingestEventInternal(shipment, actor, parsed, {
        to_actor_id: b.to_actor_id ?? null,
        to_actor_type: b.to_actor_type ?? null,
        idempotency_key: idempotencyKey,
      });
      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.status(result.idempotent ? 200 : 201).json(result);
    } catch (e) {
      console.error('[custody] transfer:', e);
      return res.status(500).json({ error: 'internal_error' });
    }
  }
);

// GET /shipments/:id/verify — verificación de cadena (auth)
custodyRouter.get('/shipments/:id/verify', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = getActor(req);
    const shipment = await getShipmentForOrg(String(req.params.id), actor.orgId);
    if (!shipment) return res.status(404).json({ error: 'shipment_not_found' });
    const { data: rows } = await supabaseAdmin
      .from('custody_events')
      .select(
        'seq, event_type, actor_type, actor_id, location, section, quantity, condition, notes, occurred_at, payload_hash, prev_hash, event_hash'
      )
      .eq('shipment_id', shipment.id)
      .order('seq', { ascending: true });
    const result = verifyChain(shipment, (rows ?? []) as never[]);
    return res.json({
      shipment_id: shipment.id,
      tracking_number: shipment.tracking_number,
      ...result,
    });
  } catch (e) {
    console.error('[custody] verify:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

// ─── Carriers (mínimo) ──────────────────────────────────────────────────────

custodyRouter.get('/carriers', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = getActor(req);
    const { data, error } = await supabaseAdmin
      .from('carriers')
      .select('*')
      .eq('org_id', actor.orgId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return res.json({ carriers: data ?? [] });
  } catch (e) {
    console.error('[custody] carriers:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

custodyRouter.post('/carriers', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = getActor(req);
    const b = req.body ?? {};
    if (!b.name) return res.status(400).json({ error: 'name requerido' });
    const { data, error } = await supabaseAdmin
      .from('carriers')
      .insert({
        org_id: actor.orgId,
        name: String(b.name),
        kind: b.kind ?? 'courier',
        api_key_id: b.api_key_id ?? null,
        config: b.config ?? {},
      })
      .select()
      .single();
    if (error) throw error;
    return res.status(201).json({ carrier: data });
  } catch (e) {
    console.error('[custody] create carrier:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

// ─── Núcleo: ingestEventInternal ────────────────────────────────────────────

interface IngestOk {
  event: Record<string, unknown>;
  shipment_status: ShipmentStatus;
  anomalies: unknown[];
  seq: number;
  event_hash: string;
  idempotent?: boolean;
}
interface IngestErr {
  error: string;
  status: number;
  anomalies?: unknown[];
}

async function ingestEventInternal(
  shipment: {
    id: string;
    tracking_number: string;
    status: string;
    mode?: string | null;
    org_id?: string;
  },
  actor: CustodyActor,
  input: CustodyEventInput,
  extra?: {
    to_actor_id?: string | null;
    to_actor_type?: string | null;
    idempotency_key?: string | null;
  }
): Promise<IngestOk | IngestErr> {
  const occurredAt =
    input.occurred_at && !Number.isNaN(Date.parse(input.occurred_at))
      ? new Date(input.occurred_at).toISOString()
      : new Date().toISOString();

  const [prev, priors] = await Promise.all([
    lastChainEvent(shipment.id),
    priorChainEvents(shipment.id),
  ]);

  // State machine
  const check = checkEventTransition(shipment.status as ShipmentStatus, input, priors);
  const anomalies = detectAnomalies(shipment, input, priors, occurredAt);
  for (const e of check.errors) {
    anomalies.push({ rule: 'state_machine', severity: 'crit', detail: { error: e } });
  }

  if (!check.ok) {
    // Registrar el intento rechazado como flag (visibilidad) y devolver error
    await supabaseAdmin.from('custody_flags').insert(
      anomalies.map((a) => ({
        shipment_id: shipment.id,
        rule: a.rule,
        severity: a.severity,
        detail: { ...a.detail, rejected_event: input.event_type, occurred_at: occurredAt },
      }))
    );
    return { error: check.errors[0] ?? 'transicion_invalida', status: 422, anomalies };
  }

  // Construir evento de cadena
  const chain = buildChainEvent(
    { id: shipment.id, tracking_number: shipment.tracking_number },
    prev,
    input,
    occurredAt
  );

  // Flags de anomalías warn/crit (las info quedan solo en el evento)
  const flagRows = anomalies
    .filter((a) => a.severity !== 'info')
    .map((a) => ({
      rule: a.rule,
      severity: a.severity,
      detail: {
        ...a.detail,
        ...(extra?.to_actor_id
          ? { to_actor_id: extra.to_actor_id, to_actor_type: extra.to_actor_type }
          : {}),
      },
    }));

  // Persistir evento + actualizar shipment + flags en una sola transacción
  // (advisory lock por shipment_id + idempotency_key opcional).
  const newStatus = check.newStatus;
  const { data: rpcResult, error: rpcErr } = await supabaseAdmin.rpc(
    'custody_ingest_event_atomic',
    {
      p_shipment_id: shipment.id,
      p_seq: chain.seq,
      p_event_type: input.event_type,
      p_actor_type: input.actor_type,
      p_actor_id: input.actor_id,
      p_location: input.location ?? null,
      p_section: input.section ?? null,
      p_quantity: input.quantity ?? null,
      p_condition: input.condition ?? null,
      p_notes: input.notes ?? null,
      p_payload_hash: chain.payload_hash,
      p_prev_hash: chain.prev_hash,
      p_event_hash: chain.event_hash,
      p_anomalies: anomalies.length ? anomalies : [],
      p_occurred_at: occurredAt,
      p_new_status: newStatus,
      p_flags: flagRows,
      p_to_actor_id: extra?.to_actor_id ?? null,
      p_to_actor_type: extra?.to_actor_type ?? null,
      p_idempotency_key: extra?.idempotency_key ?? null,
    }
  );

  if (rpcErr) {
    if (rpcErr.code === '23505') {
      return { error: 'seq_conflict_retry', status: 409 };
    }
    throw rpcErr;
  }

  const resObj = rpcResult as {
    ok?: boolean;
    error?: string;
    idempotent?: boolean;
    event?: Record<string, unknown>;
    shipment_status?: ShipmentStatus;
    seq?: number;
    event_hash?: string;
  };

  if (!resObj?.ok) {
    if (resObj?.error === 'seq_conflict_retry') {
      return { error: 'seq_conflict_retry', status: 409 };
    }
    return { error: resObj?.error ?? 'internal_error', status: 500 };
  }

  return {
    event: resObj.event ?? {},
    shipment_status: resObj.shipment_status ?? newStatus,
    anomalies,
    seq: resObj.seq ?? chain.seq,
    event_hash: resObj.event_hash ?? chain.event_hash,
    ...(resObj.idempotent ? { idempotent: true } : {}),
  };
}

// ─── Router público (/api/v1/track) ─────────────────────────────────────────

// Rate limit simple en memoria para el endpoint público
const trackHits = new Map<string, number[]>();
const TRACK_WINDOW_MS = 60_000;
const TRACK_MAX = 30;
function trackRateOk(ip: string): boolean {
  const now = Date.now();
  const arr = (trackHits.get(ip) ?? []).filter((t) => now - t < TRACK_WINDOW_MS);
  if (arr.length >= TRACK_MAX) {
    trackHits.set(ip, arr);
    return false;
  }
  arr.push(now);
  trackHits.set(ip, arr);
  return true;
}

export const trackRouter = Router();

// GET /track/:tracking_number — timeline público (sin auth, rate-limited)
trackRouter.get('/:tracking_number', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const ip = req.ip ?? 'unknown';
    if (!trackRateOk(ip)) {
      return res.status(429).json({ error: 'rate_limited' });
    }
    const tn = String(req.params.tracking_number ?? '').trim();
    if (!tn || tn.length > 100) return res.status(400).json({ error: 'invalid_tracking_number' });

    const matches = await findShipmentsByTracking(tn);
    if (matches.length === 0) return res.status(404).json({ error: 'shipment_not_found' });
    if (matches.length > 1) {
      return res.status(409).json({ error: 'tracking_number_ambiguous' });
    }
    const shipment = matches[0];

    const { data: events } = await supabaseAdmin
      .from('custody_events')
      .select(
        'seq, event_type, section, actor_type, location, quantity, condition, notes, event_hash, anomalies, created_at'
      )
      .eq('shipment_id', shipment.id)
      .order('seq', { ascending: true });

    // Vista pública: sin actor_id interno ni hashes internos — solo lo que
    // el destinatario necesita ver + el head hash para verificación manual.
    return res.json({
      tracking_number: shipment.tracking_number,
      status: shipment.status,
      kind: shipment.kind,
      mode: shipment.mode,
      origin: shipment.origin,
      destination: shipment.destination,
      head_hash: shipment.head_hash,
      event_count: events?.length ?? 0,
      events: (events ?? []).map((e) => ({
        seq: e.seq,
        event_type: e.event_type,
        section: e.section,
        location: e.location,
        quantity: e.quantity,
        condition: e.condition,
        notes: e.notes,
        event_hash: e.event_hash,
        has_anomalies: Array.isArray(e.anomalies) && e.anomalies.length > 0,
        created_at: e.created_at,
      })),
      verify_url: `/api/v1/track/${encodeURIComponent(tn)}/verify`,
    });
  } catch (e) {
    console.error('[track] public:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});

// GET /track/:tracking_number/verify — verificación criptográfica pública
trackRouter.get('/:tracking_number/verify', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const ip = req.ip ?? 'unknown';
    if (!trackRateOk(ip)) return res.status(429).json({ error: 'rate_limited' });
    const tn = String(req.params.tracking_number ?? '').trim();
    const matches = await findShipmentsByTracking(tn);
    if (matches.length === 0) return res.status(404).json({ error: 'shipment_not_found' });
    if (matches.length > 1) {
      return res.status(409).json({ error: 'tracking_number_ambiguous' });
    }
    const shipment = matches[0];

    const { data: rows } = await supabaseAdmin
      .from('custody_events')
      .select(
        'seq, event_type, actor_type, actor_id, location, section, quantity, condition, notes, occurred_at, payload_hash, prev_hash, event_hash'
      )
      .eq('shipment_id', shipment.id)
      .order('seq', { ascending: true });

    const result = verifyChain(shipment, (rows ?? []) as never[]);
    return res.json({
      tracking_number: shipment.tracking_number,
      head_hash: shipment.head_hash,
      chain_valid: result.valid,
      events_checked: result.checked,
      broken_at_seq: result.broken_at_seq,
      errors: result.errors,
      verified_at: new Date().toISOString(),
    });
  } catch (e) {
    console.error('[track] verify:', e);
    return res.status(500).json({ error: 'internal_error' });
  }
});
