/**
 * Proof-of-Uptime — ingest de checks + status público verificable.
 *
 * - POST /api/v1/internal/uptime/checks — ingest batch desde
 *   UptimeSentryAgent (rust-autonomous-sidecar). Auth: x-internal-token
 *   (INTERNAL_QUEUE_TOKEN), mismo patrón que publish-queue.
 * - GET  /api/v1/status — agregado público: uptime 24h/7d/30d por
 *   servicio + último checkpoint firmado + clave pública Ed25519.
 * - GET  /api/v1/status/verify — material de verificación de un
 *   checkpoint puntual (firma + hash canónico + prev_hash).
 *
 * La firma la genera el agente Rust (UPTIME_SIGNING_KEY); acá solo se
 * almacena y se sirve. La verificación es offline con la pubkey.
 */

import { Router, Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { resolveInternalToken } from '../middleware/internalToken.js';
import { logger } from '../services/logger.js';

const router = Router();

interface UptimeCheck {
  service_name: string;
  // 'asleep' = servicio dormido por el Power Governor — no es falla
  // y queda fuera del denominador de uptime_pct.
  status: 'up' | 'down' | 'degraded' | 'asleep';
  latency_ms?: number | null;
  http_status?: number | null;
  error?: string | null;
  checked_at?: string;
  checked_at_ms?: number | null;
  signature?: string | null;
  prev_hash?: string | null;
  checkpoint_hash?: string | null;
}

function internalAuth(req: Request, res: Response): boolean {
  const token = req.headers['x-internal-token'];
  const expected = resolveInternalToken();
  if (!expected) {
    res.status(503).json({ error: 'Internal token not configured' });
    return false;
  }
  if (token !== expected) {
    res.status(403).json({ error: 'Forbidden' });
    return false;
  }
  return true;
}

/** POST /internal/uptime/checks — batch de checks firmados. */
router.post('/internal/uptime/checks', async (req: Request, res: Response) => {
  if (!internalAuth(req, res)) return;

  const checks = req.body?.checks;
  if (!Array.isArray(checks) || checks.length === 0 || checks.length > 100) {
    return res.status(400).json({ error: 'checks must be a non-empty array (max 100)' });
  }

  const rows = checks
    .filter(
      (c): c is UptimeCheck =>
        c &&
        typeof c.service_name === 'string' &&
        ['up', 'down', 'degraded', 'asleep'].includes(c.status)
    )
    .map((c) => ({
      service_name: c.service_name.slice(0, 100),
      status: c.status,
      latency_ms: typeof c.latency_ms === 'number' ? Math.round(c.latency_ms) : null,
      http_status: typeof c.http_status === 'number' ? c.http_status : null,
      error: typeof c.error === 'string' ? c.error.slice(0, 200) : null,
      checked_at: c.checked_at || new Date().toISOString(),
      checked_at_ms: typeof c.checked_at_ms === 'number' ? Math.round(c.checked_at_ms) : null,
      signature: c.signature || null,
      prev_hash: c.prev_hash || null,
      checkpoint_hash: c.checkpoint_hash || null,
    }));

  if (rows.length === 0) {
    return res.status(400).json({ error: 'no valid checks in payload' });
  }

  const { error } = await supabaseAdmin.from('uptime_checks').insert(rows);
  if (error) {
    logger.error('[Uptime] insert failed', { error: error.message });
    return res.status(500).json({ error: 'persist_failed' });
  }

  // La pubkey viaja una vez por batch (sobre del POST), no por check.
  const pubkey = req.body?.public_key;
  if (typeof pubkey === 'string' && /^[0-9a-f]{64}$/i.test(pubkey)) {
    const { error: metaErr } = await supabaseAdmin.from('uptime_proof_meta').upsert(
      {
        key: 'signing_public_key',
        value: pubkey.toLowerCase(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (metaErr) logger.warn('[Uptime] pubkey meta upsert failed', { error: metaErr.message });
  }

  return res.status(201).json({ inserted: rows.length });
});

interface UptimeCheckRow {
  service_name: string;
  status: string;
  latency_ms: number | null;
  checked_at: string;
}

interface WindowStats {
  checks_total: number;
  checks_up: number;
  checks_down: number;
  checks_asleep: number;
  uptime_pct: number | null;
  avg_latency_ms: number | null;
  last_status: string | null;
  last_checked_at: string | null;
  last_latency_ms: number | null;
}

function computeWindowStats(rows: UptimeCheckRow[]): WindowStats {
  if (rows.length === 0) {
    return {
      checks_total: 0,
      checks_up: 0,
      checks_down: 0,
      checks_asleep: 0,
      uptime_pct: null,
      avg_latency_ms: null,
      last_status: null,
      last_checked_at: null,
      last_latency_ms: null,
    };
  }

  let up = 0;
  let down = 0;
  let asleep = 0;
  let latencySum = 0;
  let latencyCount = 0;
  for (const r of rows) {
    if (r.status === 'up') up++;
    else if (r.status === 'down') down++;
    else if (r.status === 'asleep') asleep++;
    if (typeof r.latency_ms === 'number') {
      latencySum += r.latency_ms;
      latencyCount++;
    }
  }
  const latest = rows[0];
  // uptime_pct = disponibilidad MIENTRAS ESTÁ DESPIERTO: los checks
  // 'asleep' no cuentan ni como up ni como down (dormir no es falla).
  const awakeChecks = rows.length - asleep;

  return {
    checks_total: rows.length,
    checks_up: up,
    checks_down: down,
    checks_asleep: asleep,
    uptime_pct: awakeChecks > 0 ? Math.round((up / awakeChecks) * 10000) / 100 : null,
    avg_latency_ms: latencyCount > 0 ? Math.round(latencySum / latencyCount) : null,
    last_status: latest?.status ?? null,
    last_checked_at: latest?.checked_at ?? null,
    last_latency_ms: latest?.latency_ms ?? null,
  };
}

const STATUS_CACHE_TTL_MS = 15_000;
let statusCache: { expiresAt: number; payload: Record<string, unknown> } | null = null;
let statusInflight: Promise<Record<string, unknown>> | null = null;

async function fetch30dChecks(sinceIso: string): Promise<UptimeCheckRow[]> {
  const rows: UptimeCheckRow[] = [];
  const PAGE = 1000;
  for (let page = 0; page < 5; page++) {
    const from = page * PAGE;
    const { data, error } = await supabaseAdmin
      .from('uptime_checks')
      .select('service_name, status, latency_ms, checked_at')
      .gte('checked_at', sinceIso)
      .order('checked_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) {
      throw new Error(error.message);
    }
    if (!data || data.length === 0) break;
    rows.push(...(data as UptimeCheckRow[]));
    if (data.length < PAGE) break;
  }
  return rows;
}

async function buildStatusPayload(): Promise<Record<string, unknown>> {
  const now = Date.now();
  const windows = {
    '24h': new Date(now - 24 * 3600 * 1000).toISOString(),
    '7d': new Date(now - 7 * 24 * 3600 * 1000).toISOString(),
    '30d': new Date(now - 30 * 24 * 3600 * 1000).toISOString(),
  };

  // Eliminamos el N+1 (3*N queries secuenciales): traemos los checks 30d + checkpoint + pubkey en paralelo.
  const [checks30d, lastChecksRes, metaRes] = await Promise.all([
    fetch30dChecks(windows['30d']),
    supabaseAdmin
      .from('uptime_checks')
      .select('service_name, checkpoint_hash, signature, prev_hash, checked_at')
      .not('checkpoint_hash', 'is', null)
      .order('checked_at', { ascending: false })
      .limit(20),
    supabaseAdmin
      .from('uptime_proof_meta')
      .select('value')
      .eq('key', 'signing_public_key')
      .maybeSingle(),
  ]);

  const byService = new Map<string, UptimeCheckRow[]>();
  for (const row of checks30d) {
    let list = byService.get(row.service_name);
    if (!list) {
      list = [];
      byService.set(row.service_name, list);
    }
    list.push(row);
  }

  const perService: Record<string, Record<string, WindowStats>> = {};
  for (const [svc, rows30] of byService.entries()) {
    const rows24 = rows30.filter((r) => r.checked_at >= windows['24h']);
    const rows7 = rows30.filter((r) => r.checked_at >= windows['7d']);
    perService[svc] = {
      '24h': computeWindowStats(rows24),
      '7d': computeWindowStats(rows7),
      '30d': computeWindowStats(rows30),
    };
  }

  const lastChecks = lastChecksRes.data || [];
  const chainHead = lastChecks.find((c) => c.checkpoint_hash)?.checkpoint_hash || null;
  const publicKey = metaRes.data?.value || process.env.UPTIME_PUBLIC_KEY || null;

  return {
    generated_at: new Date().toISOString(),
    services: perService,
    proof: {
      algorithm: 'Ed25519 + SHA-256 hash-chain',
      public_key: publicKey,
      chain_head: chainHead,
      latest_signed_checks: lastChecks.slice(0, 5),
      note: 'Cada checkpoint_hash encadena el anterior (prev_hash). Verificable offline con proof.public_key (Ed25519).',
    },
  };
}

/** GET /status — público. Agregado 24h/7d/30d + último checkpoint. */
router.get('/status', async (req: Request, res: Response) => {
  try {
    const bypassCache = req.query.fresh === '1' || req.query.fresh === 'true';
    const now = Date.now();
    if (!bypassCache && statusCache && now < statusCache.expiresAt) {
      return res.json(statusCache.payload);
    }
    if (!bypassCache && statusInflight) {
      const payload = await statusInflight;
      return res.json(payload);
    }
    const work = buildStatusPayload();
    if (!bypassCache) statusInflight = work;
    try {
      const payload = await work;
      statusCache = { expiresAt: Date.now() + STATUS_CACHE_TTL_MS, payload };
      return res.json(payload);
    } finally {
      if (statusInflight === work) statusInflight = null;
    }
  } catch (e) {
    logger.error('[Uptime] status failed', { error: String(e) });
    return res.status(500).json({ error: 'status_failed' });
  }
});

/** GET /status/verify — material para verificar un checkpoint. */
router.get('/status/verify', async (req: Request, res: Response) => {
  const hash = typeof req.query.hash === 'string' ? req.query.hash : null;
  if (!hash) {
    return res.status(400).json({ error: 'hash query param required' });
  }
  const { data, error } = await supabaseAdmin
    .from('uptime_checks')
    .select('*')
    .eq('checkpoint_hash', hash)
    .limit(1);
  if (error || !data || data.length === 0) {
    return res.status(404).json({ error: 'checkpoint_not_found' });
  }
  const c = data[0];
  return res.json({
    checkpoint: c,
    canonical_fields: [
      'service_name',
      'status',
      'latency_ms',
      'http_status',
      'checked_at',
      'error',
      'prev_hash',
    ],
    verify_hint:
      'checkpoint_hash = SHA-256(JSON canónico de los campos). signature = Ed25519(checkpoint_hash) con UPTIME_SIGNING_KEY.',
  });
});

export default router;
