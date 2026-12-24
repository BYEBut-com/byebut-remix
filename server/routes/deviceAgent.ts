/**
 * ByeBut Backend - Device Agent Contract Routes
 *
 * Endpoints canónicos para el device-agent instalado en dispositivos de
 * menores (screen-time enforcement, curfew, domain/app blocking).
 *
 * Namespace propio `/api/v1/device-agent/*` — NO usar `/api/agent/*`
 * (ese namespace es del IDE interno y requiere admin en producción).
 *
 * Auth: requireDeviceAuth (JWT de dispositivo emitido por
 * POST /api/auth/device-token tras el enrollment).
 *
 * Rutas:
 *   GET  /api/v1/device-agent/rules    — enforcement rules para el device
 *   GET  /api/v1/device-agent/version  — manifest de auto-update
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
import { logger } from '../services/logger.js';

const router = Router();

/**
 * Emisión fire-and-forget de `custom:robot:detection` al bus Nervio
 * (POST :8080/api/swarm/nervio/event — rust-sidecar swarm.rs). Un solo
 * evento por request con resumen del batch; nunca bloquea ni rompe el
 * ingest si Nervio está caído. Config: NERVIO_EVENT_URL (default :8080).
 */
function emitRobotDetectionToNervio(
  deviceId: string,
  rows: Array<{ label: string; conf: number; ts_ms: number }>
): void {
  const url = process.env.NERVIO_EVENT_URL || 'http://127.0.0.1:8080/api/swarm/nervio/event';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.SIDECAR_API_KEY) {
    headers['x-sidecar-key'] = process.env.SIDECAR_API_KEY;
  }
  const top = rows
    .slice()
    .sort((a, b) => b.conf - a.conf)
    .slice(0, 5)
    .map((r) => `${r.label}@${r.conf.toFixed(2)}`)
    .join(',');
  axios
    .post(
      url,
      {
        from: `device-agent:${deviceId}`,
        kind: 'custom:robot:detection',
        task: 'robot-twin-fpv',
        note: JSON.stringify({
          device_id: deviceId,
          count: rows.length,
          top_detections: top,
          latest_ts_ms: Math.max(...rows.map((r) => r.ts_ms)),
        }),
      },
      { headers, timeout: 3000 }
    )
    .catch((err) => {
      logger.debug('[device-agent] nervio emit failed (non-blocking)', {
        error: String(err),
      });
    });
}

/**
 * Emisión fire-and-forget de un insight personal destilado al bus Nervio
 * (`custom:personal:insight`) — mismo patrón que robot detections: un solo
 * evento por POST con resumen compacto; nunca bloquea ni rompe el ingest.
 */
function emitPersonalInsightToNervio(deviceLabel: string, insights: Record<string, unknown>): void {
  const url = process.env.NERVIO_EVENT_URL || 'http://127.0.0.1:8080/api/swarm/nervio/event';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.SIDECAR_API_KEY) {
    headers['x-sidecar-key'] = process.env.SIDECAR_API_KEY;
  }
  const modules = (insights.modules ?? {}) as Record<string, unknown>;
  const derived = (insights.derived ?? {}) as Record<string, unknown>;
  const alertCount = Array.isArray(derived.alerts) ? derived.alerts.length : 0;
  axios
    .post(
      url,
      {
        from: `device-agent:personal:${deviceLabel}`,
        kind: 'custom:personal:insight',
        task: 'personal-system-agent',
        note: JSON.stringify({
          generated_at: insights.generated_at ?? null,
          window_hours: insights.window_hours ?? null,
          modules: Object.keys(modules),
          module_count: Object.keys(modules).length,
          derived_keys: Object.keys(derived),
          alerts: alertCount,
        }),
      },
      { headers, timeout: 3000 }
    )
    .catch((err) => {
      logger.debug('[device-agent] nervio personal emit failed (non-blocking)', {
        error: String(err),
      });
    });
}

function isLoopback(req: Request): boolean {
  const ip = req.ip || req.socket.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

// ─── Enforcement Rules ─────────────────────────────────────────────────────

interface DeviceRuleRow {
  id: string;
  rule_type: string;
  rule_config: Record<string, unknown> | null;
  schedule: Record<string, unknown> | null;
  is_active: boolean;
  priority: number;
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

/**
 * GET /api/v1/device-agent/rules
 *
 * Devuelve las reglas de enforcement activas del dispositivo en el shape
 * que consume device-agent/main.py::check_and_apply_enforcement:
 *   { enforcement_status, rules: { block_all, allowed_domains,
 *     blocked_domains, blocked_apps, curfew_start, curfew_end } }
 *
 * Mapeo desde public.device_rules (rule_type + rule_config jsonb):
 *   - curfew                → curfew_start/curfew_end
 *   - domain_filter/block   → blocked_domains / allowed_domains
 *   - app_category_block    → blocked_apps
 *   - block_all/pause       → block_all + enforcement_status
 */
router.get('/rules', requireDeviceAuth, async (req: Request, res: Response) => {
  try {
    const deviceId = req.device?.device_id;
    const userId = req.device?.user_id;
    if (!deviceId) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Device token required' });
    }

    // device_rules.child_device_id es uuid (FK a devices_unified.id) pero el
    // device JWT trae el device_id TEXT — resolver el uuid primero o el
    // query falla con invalid uuid syntax (500 RULES_QUERY_FAILED).
    const { data: deviceRow, error: deviceErr } = await supabaseAdmin
      .from('devices_unified')
      .select('id')
      .eq('device_id', deviceId)
      .eq('owner_id', userId ?? '')
      .maybeSingle();
    if (deviceErr) {
      logger.error('[device-agent] rules device lookup failed', {
        deviceId,
        error: deviceErr.message,
      });
      return res.status(500).json({ error: 'RULES_QUERY_FAILED' });
    }
    const childDeviceUuid = deviceRow?.id as string | undefined;

    const { data: rules, error } = childDeviceUuid
      ? await supabaseAdmin
          .from('device_rules')
          .select('id, rule_type, rule_config, schedule, is_active, priority')
          .eq('child_device_id', childDeviceUuid)
          .eq('is_active', true)
          .order('priority', { ascending: false })
      : { data: [], error: null };

    if (error) {
      logger.error('[device-agent] rules query failed', { deviceId, error: error.message });
      return res.status(500).json({ error: 'RULES_QUERY_FAILED' });
    }

    const out = {
      block_all: false,
      allowed_domains: [] as string[],
      blocked_domains: [] as string[],
      blocked_apps: [] as string[],
      curfew_start: undefined as string | undefined,
      curfew_end: undefined as string | undefined,
    };
    let paused = false;

    for (const rule of (rules ?? []) as DeviceRuleRow[]) {
      const cfg = (rule.rule_config ?? {}) as Record<string, unknown>;
      const sched = (rule.schedule ?? {}) as Record<string, unknown>;

      switch (rule.rule_type) {
        case 'block_all':
        case 'pause':
        case 'emergency_pause':
          out.block_all = true;
          paused = true;
          break;
        case 'domain_filter':
        case 'domain_block':
        case 'website_block':
          out.blocked_domains.push(...strArray(cfg.domains ?? cfg.blocked_domains ?? cfg.urls));
          out.allowed_domains.push(...strArray(cfg.allowed_domains ?? cfg.whitelist));
          break;
        case 'app_category_block':
        case 'app_block':
        case 'application_block':
          out.blocked_apps.push(
            ...strArray(cfg.apps ?? cfg.blocked_apps ?? cfg.executables ?? cfg.paths)
          );
          break;
        case 'curfew':
        case 'bedtime':
          out.curfew_start =
            str(cfg.start ?? cfg.curfew_start ?? sched.start ?? sched.curfew_start) ??
            out.curfew_start;
          out.curfew_end =
            str(cfg.end ?? cfg.curfew_end ?? sched.end ?? sched.curfew_end) ?? out.curfew_end;
          break;
        default:
          // screen_time_limit y otros tipos no se traducen a enforcement de red;
          // el agente los recibe vía screen-time/commands por separado.
          break;
      }
    }

    return res.json({
      enforcement_status: paused ? 'paused' : 'active',
      rules: out,
      device_id: deviceId,
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('[device-agent] rules endpoint failed', { error: String(error) });
    return res.status(500).json({ error: 'INTERNAL_ERROR' });
  }
});

// ─── Update Manifest ───────────────────────────────────────────────────────

/**
 * GET /api/v1/device-agent/version
 *
 * Manifest de auto-update para device-agent. Público a nivel auth de
 * dispositivo (el agente lo consulta antes de tener token en algunos flujos,
 * pero lo consume con token cuando ya está enrolado).
 *
 * Config vía env (todos opcionales — sin config devuelve "no update"):
 *   BYEBUT_AGENT_LATEST_VERSION   — ej. "1.2.0" (default: la versión embebida)
 *   BYEBUT_AGENT_DOWNLOAD_URL     — URL del instalador/paquete
 *   BYEBUT_AGENT_CHECKSUM_SHA256  — checksum del paquete
 *   BYEBUT_AGENT_RELEASE_DATE     — fecha del release
 *   BYEBUT_AGENT_CHANGELOG        — texto de changelog
 *   BYEBUT_AGENT_UPDATE_MANDATORY — "true" para forzar update
 *   BYEBUT_AGENT_SIGNATURE        — firma Ed25519 del manifest (si existe)
 */
router.get('/version', async (_req: Request, res: Response) => {
  const latest = process.env.BYEBUT_AGENT_LATEST_VERSION;
  if (!latest) {
    // Sin manifest configurado: respuesta honesta "sin updates".
    return res.json({
      version: null,
      update_available: false,
      message: 'No agent release manifest configured',
    });
  }

  return res.json({
    version: latest,
    release_date: process.env.BYEBUT_AGENT_RELEASE_DATE || new Date().toISOString(),
    download_url: process.env.BYEBUT_AGENT_DOWNLOAD_URL || '',
    checksum: process.env.BYEBUT_AGENT_CHECKSUM_SHA256 || '',
    size_bytes: Number(process.env.BYEBUT_AGENT_SIZE_BYTES || 0),
    changelog: process.env.BYEBUT_AGENT_CHANGELOG || '',
    signature: process.env.BYEBUT_AGENT_SIGNATURE || '',
    mandatory: process.env.BYEBUT_AGENT_UPDATE_MANDATORY === 'true',
    platform: 'windows',
  });
});

// ─── Camera Detections (Robot Twin FPV — detections only) ─────────────────

/**
 * POST /api/v1/device-agent/camera/detections
 *
 * Ingest de descriptores de detección on-device emitidos por
 * device-agent/src/camera_agent.py (spec: docs/ROBOT_TWIN_FPV_SPEC.md).
 * NUNCA se aceptan frames crudos — solo {ts_ms, seq, label, conf, bbox,
 * track_id?, model?} o un batch {detections: [...]}.
 *
 * Persiste en public.robot_detections (migración 20261222040000) y
 * devuelve 202. La emisión del evento Nervio robot:detection queda
 * para la fase de wiring sidecar (el bus vive en Rust, no en Express).
 */
interface DetectionPayload {
  ts_ms: number;
  seq: number;
  label: string;
  conf: number;
  bbox: [number, number, number, number];
  track_id?: number | null;
  model?: string;
}

const MAX_BATCH = 50;
const MAX_LABEL_LEN = 64;
const MAX_MODEL_LEN = 64;

function parseDetection(raw: unknown): DetectionPayload | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const d = raw as Record<string, unknown>;
  const tsMs = Number(d.ts_ms);
  const seq = Number(d.seq);
  const conf = Number(d.conf);
  const label = typeof d.label === 'string' ? d.label.slice(0, MAX_LABEL_LEN) : '';
  const bboxRaw = d.bbox;
  const bbox =
    Array.isArray(bboxRaw) &&
    bboxRaw.length === 4 &&
    bboxRaw.every((n) => Number.isFinite(Number(n)))
      ? (bboxRaw.map(Number) as [number, number, number, number])
      : null;
  if (!Number.isFinite(tsMs) || !Number.isFinite(seq) || !Number.isFinite(conf)) return null;
  if (!label || !bbox || conf < 0 || conf > 1) return null;
  const out: DetectionPayload = {
    ts_ms: Math.trunc(tsMs),
    seq: Math.trunc(seq),
    label,
    conf,
    bbox,
    track_id: Number.isFinite(Number(d.track_id)) ? Math.trunc(Number(d.track_id)) : null,
    model:
      typeof d.model === 'string' && d.model.length > 0
        ? d.model.slice(0, MAX_MODEL_LEN)
        : 'frame-diff-heuristic',
  };
  return out;
}

router.post('/camera/detections', requireDeviceAuth, async (req: Request, res: Response) => {
  try {
    const deviceId = req.device?.device_id;
    const userId = req.device?.user_id;
    if (!deviceId || !userId) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Device token required' });
    }

    const body = req.body as Record<string, unknown> | null;
    const itemsRaw = Array.isArray(body?.detections)
      ? (body!.detections as unknown[])
      : body
        ? [body]
        : [];
    if (itemsRaw.length === 0 || itemsRaw.length > MAX_BATCH) {
      return res.status(400).json({
        error: 'BAD_REQUEST',
        message: `detections must be 1..${MAX_BATCH} items`,
      });
    }

    const rows = itemsRaw
      .map(parseDetection)
      .filter((d): d is DetectionPayload => d !== null)
      .map((d) => ({
        device_id: deviceId,
        user_id: userId,
        ts_ms: d.ts_ms,
        seq: d.seq,
        label: d.label,
        conf: d.conf,
        bbox: d.bbox,
        track_id: d.track_id,
        model: d.model,
      }));

    if (rows.length === 0) {
      return res.status(400).json({ error: 'BAD_REQUEST', message: 'no valid detections' });
    }

    const { error } = await supabaseAdmin.from('robot_detections').insert(rows);
    if (error) {
      logger.error('[device-agent] robot_detections insert failed', { error: String(error) });
      return res.status(500).json({ error: 'INTERNAL_ERROR' });
    }

    emitRobotDetectionToNervio(deviceId, rows);

    return res.status(202).json({ accepted: rows.length });
  } catch (error) {
    logger.error('[device-agent] camera detections endpoint failed', { error: String(error) });
    return res.status(500).json({ error: 'INTERNAL_ERROR' });
  }
});

/**
 * POST /api/v1/device-agent/personal/telemetry/insights
 *
 * Recibe insights destilados del Personal System Agent (modo self,
 * sin enrollment). Loopback-only: solo acepta requests desde 127.0.0.1
 * — el agente corre en la misma máquina que el backend en modo dev.
 * Persiste en `personal_insights` para consumo de dashboards/predictor.
 */
router.post('/personal/telemetry/insights', async (req: Request, res: Response) => {
  try {
    if (!isLoopback(req)) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'loopback only' });
    }

    const insights = req.body?.insights;
    if (!insights || typeof insights !== 'object') {
      return res.status(400).json({ error: 'BAD_REQUEST', message: 'insights object required' });
    }

    const { error } = await supabaseAdmin.from('personal_insights').insert({
      generated_at: insights.generated_at || new Date().toISOString(),
      window_hours: insights.window_hours ?? null,
      modules: insights.modules ?? {},
      derived: insights.derived ?? {},
      source: 'personal-system-agent',
    });

    if (error) {
      logger.error('[device-agent] personal_insights insert failed', { error: String(error) });
      return res.status(500).json({ error: 'INTERNAL_ERROR' });
    }

    emitPersonalInsightToNervio('self', insights as Record<string, unknown>);

    return res.status(202).json({ accepted: true });
  } catch (error) {
    logger.error('[device-agent] personal telemetry endpoint failed', { error: String(error) });
    return res.status(500).json({ error: 'INTERNAL_ERROR' });
  }
});

/**
 * GET /api/v1/device-agent/personal/telemetry/insights?limit=N
 *
 * Lectura de los insights destilados del Personal System Agent.
 * Loopback-only (mismo criterio que el POST — dato sensible de la máquina
 * local). Primer consumidor real de `personal_insights`: dashboards/IDE
 * internos y el swarm (vía evento Nervio emitido en el POST) pueden leer
 * la serie histórica.
 */
router.get('/personal/telemetry/insights', async (req: Request, res: Response) => {
  try {
    if (!isLoopback(req)) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'loopback only' });
    }

    const limit = Math.min(Math.max(Number(req.query.limit ?? 10) || 10, 1), 100);
    const { data, error } = await supabaseAdmin
      .from('personal_insights')
      .select('id, generated_at, window_hours, modules, derived, source, created_at')
      .order('generated_at', { ascending: false })
      .limit(limit);

    if (error) {
      logger.error('[device-agent] personal_insights query failed', { error: String(error) });
      return res.status(500).json({ error: 'INTERNAL_ERROR' });
    }

    return res.json({ insights: data ?? [], count: data?.length ?? 0 });
  } catch (error) {
    logger.error('[device-agent] personal insights GET failed', { error: String(error) });
    return res.status(500).json({ error: 'INTERNAL_ERROR' });
  }
});

export default router;
