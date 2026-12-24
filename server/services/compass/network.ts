/**
 * Network Snapshot — data plane del ByeBut Compass.
 *
 * Fan-out paralelo a TODAS las fuentes de verdad del stack:
 *  - Power Governor :8084 (estado dormible/asleep de los 11 servicios)
 *  - Swarm dev :8084 (verdict, capacity, contracts, duo, evolution,
 *    dataset, learning, smoke, health/dependencies, tasks)
 *  - Swarm producto :8080 (swarm/status, swarm/metrics, nervio/metrics)
 *  - Prediction :8087 (live, autopilot, meta-orchestrator, business oracle)
 *  - Health directo por puerto canónico (latencia real)
 *  - Infra: Redis, Ollama/LLM-sidecar, Supabase
 *  - Repo: battery, event stream, missions, duo traces, wiring audit
 *
 * Reglas:
 *  - Cada fuente reporta su propio estado; nunca se promedian caídas.
 *  - `asleep` (Power Governor) NO es `down` — dormir no es falla.
 *  - Timeouts cortos por tipo; el sweep completo apunta a <10s.
 *  - Cache 15s para no martillar sidecars con N clientes.
 */

import fs from 'node:fs';
import path from 'node:path';
import { checkRedisHealth } from '../redisCheck.js';
import { getBatteryStats, repoRoot } from '../batteryStats.js';
import { resolveAutonomousSidecarUrl } from '../activeSidecar.js';
import { runWiringAuditCached } from '../wiringAuditShared.js';
import type {
  CompassField,
  FieldId,
  Gap,
  InfraNode,
  NetworkSnapshot,
  ServiceNode,
  ServiceRole,
} from './types.js';

// ─── Config ────────────────────────────────────────────────────────────

const SIDECAR_KEY = process.env.SIDECAR_API_KEY?.trim() || undefined;

function envUrl(...names: string[]): string | undefined {
  for (const n of names) {
    const v = process.env[n]?.trim();
    if (v) return v.replace(/\/$/, '');
  }
  return undefined;
}

function envPort(name: string, fallback: number): number {
  const v = process.env[name];
  const p = v ? parseInt(v, 10) : NaN;
  return Number.isFinite(p) && p > 0 ? p : fallback;
}

const URLS = {
  // Getter: resuelve el slot activo blue-green en cada acceso — un flip de
  // rebuild-sidecar.mjs no requiere reiniciar Express ni deja el catálogo
  // apuntando al standby silent.
  get autonomous() {
    return resolveAutonomousSidecarUrl();
  },
  sidecarL1:
    envUrl('RUST_SIDECAR_URL', 'SIDECAR_URL', 'BYEBUT_SIDECAR_URL') ?? 'http://127.0.0.1:8080',
  prediction:
    envUrl('RUST_PREDICTION_SIDECAR_URL', 'PREDICTION_SIDECAR_URL') ??
    `http://127.0.0.1:${envPort('RUST_PREDICTION_SIDECAR_PORT', 8087)}`,
  media: `http://127.0.0.1:${envPort('RUST_MEDIA_SIDECAR_PORT', 8083)}`,
  gameDev: `http://127.0.0.1:${envPort('GAME_DEV_SIDECAR_PORT', 8090)}`,
  core: `http://127.0.0.1:${envPort('RUST_SIDECAR_CORE_PORT', 8091)}`,
  llm: `http://127.0.0.1:${envPort('BYEBUT_LLM_SIDECAR_PORT', 8092)}`,
  // OJO: WS_PORT es del WS embebido de Express (legacy :8082), NO del
  // ws-server Rust. El upstream canónico es RUST_WS_UPSTREAM_URL (:8085).
  ws: envUrl('RUST_WS_UPSTREAM_URL') ?? `http://127.0.0.1:${envPort('RUST_WS_PORT', 8085)}`,
  gateway: `http://127.0.0.1:${envPort('GATEWAY_PORT', 4040)}`,
  // OJO: BACKEND_URL apunta a la Aduana (:4040) — el edge filter, no
  // Express. Probeá Express directo por EXPRESS_URL/API_URL o :3102.
  express: envUrl('EXPRESS_URL', 'API_URL', 'EXPRESS_BACKEND_URL') ?? 'http://127.0.0.1:3102',
  landing: envUrl('FRONTEND_URL', 'LANDING_URL', 'NEXT_PUBLIC_SITE_URL') ?? 'http://127.0.0.1:3100',
  ollama: envUrl('BYEBUT_OLLAMA_URL', 'OLLAMA_URL') ?? 'http://127.0.0.1:11434',
};

// ─── Catálogo canónico de servicios ────────────────────────────────────
// Puertos = fuente de verdad de ecosystem.config.cjs (pm2). El Power
// Governor (:8084 power.rs) es la fuente de estado dormible; este
// catálogo es la fuente de puertos/roles para el probe directo.

interface ServiceSpec {
  service: string;
  port: number;
  url: string;
  health_path: string;
  role: ServiceRole;
  dormible: boolean;
  /** Nombre canónico en power.rs SERVICES para merge de estado. */
  governor_name: string;
}

const SERVICE_SPECS: ServiceSpec[] = [
  {
    service: 'express',
    port: 3102,
    url: URLS.express,
    health_path: '/health',
    role: 'edge',
    dormible: false,
    governor_name: 'express',
  },
  {
    service: 'landing-next',
    port: 3100,
    url: URLS.landing,
    health_path: '/',
    role: 'edge',
    dormible: false,
    governor_name: 'landing-next',
  },
  {
    service: 'rust-autonomous-sidecar',
    port: 8084,
    url: URLS.autonomous,
    health_path: '/health',
    role: 'brain',
    dormible: false,
    governor_name: 'rust-autonomous-sidecar',
  },
  {
    service: 'ws-server',
    port: 8085,
    url: URLS.ws,
    health_path: '/health',
    role: 'edge',
    dormible: false,
    governor_name: 'ws-server',
  },
  {
    service: 'byebut-sidecar',
    port: 8080,
    url: URLS.sidecarL1,
    health_path: '/health',
    role: 'brain',
    dormible: true,
    governor_name: 'byebut-sidecar',
  },
  {
    service: 'rust-media-sidecar',
    port: 8083,
    url: URLS.media,
    health_path: '/health',
    role: 'dormible',
    dormible: true,
    governor_name: 'rust-media-sidecar',
  },
  {
    service: 'rust-prediction-sidecar',
    port: 8087,
    url: URLS.prediction,
    health_path: '/health',
    role: 'brain',
    dormible: true,
    governor_name: 'rust-prediction-sidecar',
  },
  {
    service: 'rust-game-dev-sidecar',
    port: 8090,
    url: URLS.gameDev,
    health_path: '/health',
    role: 'dormible',
    dormible: true,
    governor_name: 'rust-game-dev-sidecar',
  },
  {
    service: 'rust-sidecar-core',
    port: 8091,
    url: URLS.core,
    health_path: '/health',
    role: 'dormible',
    dormible: true,
    governor_name: 'rust-sidecar-core',
  },
  {
    service: 'rust-llm-sidecar',
    port: 8092,
    url: URLS.llm,
    health_path: '/health',
    role: 'dormible',
    dormible: true,
    governor_name: 'rust-llm-sidecar',
  },
  {
    // Edge filter de TODO /api/* — nunca duerme (power.rs dormible:false).
    service: 'rust-dev-core-gateway',
    port: 4040,
    url: URLS.gateway,
    health_path: '/health',
    role: 'edge',
    dormible: false,
    governor_name: 'rust-dev-core-gateway',
  },
];

// ─── HTTP probe helper ─────────────────────────────────────────────────

interface ProbeOutcome {
  ok: boolean;
  status: number;
  latency_ms: number;
  data?: unknown;
  error?: string;
}

async function probeHttp(
  url: string,
  opts: { timeoutMs?: number; headers?: Record<string, string>; method?: string } = {}
): Promise<ProbeOutcome> {
  const timeoutMs = opts.timeoutMs ?? 2500;
  const start = Date.now();
  try {
    const res = await fetch(url, {
      method: opts.method ?? 'GET',
      headers: {
        Accept: 'application/json, text/plain, */*',
        ...(SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : {}),
        // El Compass es observador, no demanda: sus probes no deben
        // despertar sidecars dormidos por el Power Governor ni contar
        // como uso (powerWakePatch saltea ensure con este header).
        'x-byebut-power-bg': '1',
        ...opts.headers,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latency_ms = Date.now() - start;
    let data: unknown = undefined;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('json')) {
      try {
        data = await res.json();
      } catch {
        /* body no-JSON */
      }
    } else {
      await res.arrayBuffer().catch(() => {});
    }
    return { ok: res.ok, status: res.status, latency_ms, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latency_ms: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function sidecarHeaders(): Record<string, string> {
  return SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : {};
}

// ─── Sub-colectores ────────────────────────────────────────────────────

interface GovernorServiceRow {
  service?: string;
  pm2_app?: string;
  port?: number;
  state?: string;
  dormible?: boolean;
  idle_secs?: number | null;
  idle_for_secs?: number;
  healthy?: boolean;
  wake_count?: number;
  sleep_count?: number;
  note?: string;
}

async function collectPowerGovernor(): Promise<{
  byName: Map<string, GovernorServiceRow>;
  mode?: string;
  totals?: Record<string, number>;
  error?: string;
}> {
  const byName = new Map<string, GovernorServiceRow>();
  const out = await probeHttp(`${resolveAutonomousSidecarUrl()}/api/v1/power/status`, {
    timeoutMs: 6000,
    headers: sidecarHeaders(),
  });
  if (!out.ok || !out.data || typeof out.data !== 'object') {
    return { byName, error: out.error ?? `HTTP ${out.status}` };
  }
  const data = out.data as {
    mode?: string;
    totals?: Record<string, number>;
    services?: GovernorServiceRow[];
  };
  for (const s of data.services ?? []) {
    if (s.service) byName.set(s.service, s);
  }
  return { byName, mode: data.mode, totals: data.totals };
}

async function collectServices(governor: Map<string, GovernorServiceRow>): Promise<ServiceNode[]> {
  return Promise.all(
    SERVICE_SPECS.map(async (spec) => {
      const gov = governor.get(spec.governor_name);
      const govState = (gov?.state as ServiceNode['governor_state']) ?? undefined;
      // Blue-green: para el brain autónomo el health probe va al slot
      // activo (:9084 tras rebuild), no al standby silent del env.
      const probeUrl =
        spec.service === 'rust-autonomous-sidecar' ? resolveAutonomousSidecarUrl() : spec.url;
      const probe = await probeHttp(`${probeUrl}${spec.health_path}`, { timeoutMs: 2500 });

      // Estado efectivo: asleep del governor gana sobre un probe caído
      // (dormir no es falla). Un probe OK sobre governor=asleep = wake
      // externo o carrera — se reporta como active con nota.
      let state: ServiceNode['state'];
      let note: string | undefined = gov?.note;
      if (govState === 'asleep') {
        state = probe.ok ? 'active' : 'asleep';
        if (probe.ok) note = 'probe ok pero governor=asleep — wake externo o carrera';
      } else if (govState === 'waking') {
        state = 'waking';
      } else if (probe.ok) {
        state = 'active';
      } else if (govState === 'standby') {
        state = 'standby';
      } else {
        state = 'down';
      }

      return {
        service: spec.service,
        port: spec.port,
        pm2_app: gov?.pm2_app,
        role: spec.role,
        governor_state: govState,
        state,
        healthy: probe.ok,
        latency_ms: probe.latency_ms,
        dormible: spec.dormible,
        idle_secs: gov?.idle_secs ?? null,
        wake_count: gov?.wake_count,
        sleep_count: gov?.sleep_count,
        note,
      } satisfies ServiceNode;
    })
  );
}

async function collectSwarmDev(): Promise<Record<string, unknown>> {
  const get = async (path: string, timeoutMs = 8000) => {
    const r = await probeHttp(`${resolveAutonomousSidecarUrl()}${path}`, {
      timeoutMs,
      headers: sidecarHeaders(),
    });
    return r.ok
      ? { ok: true, data: r.data }
      : { ok: false, error: r.error ?? `HTTP ${r.status}`, status: r.status };
  };

  const [
    verdict,
    power,
    capacity,
    contracts,
    duo,
    duoPairs,
    evolution,
    dataset,
    learning,
    smoke,
    deps,
    tasks,
  ] = await Promise.all([
    get('/api/v1/subagents/verdict', 6000),
    get('/api/v1/power/status', 5000),
    get('/api/v1/subagents/capacity', 9000),
    get('/api/v1/subagents/contracts', 6000),
    get('/api/v1/subagents/duo/stats', 6000),
    get('/api/v1/subagents/duo/pairs', 6000),
    get('/api/v1/subagents/evolution/status', 6000),
    get('/api/v1/subagents/dataset', 5000),
    get('/api/v1/autonomous/learning/metrics', 6000),
    get('/api/v1/subagents/smoke/last', 5000),
    get('/api/health/dependencies', 6000),
    get('/api/v1/subagents/tasks', 5000),
  ]);

  return {
    verdict: verdict.ok ? verdict.data : { error: verdict.error },
    power: power.ok ? power.data : { error: power.error },
    capacity: capacity.ok ? capacity.data : { error: capacity.error },
    contracts: contracts.ok ? contracts.data : { error: contracts.error },
    duo: duo.ok ? duo.data : { error: duo.error },
    duo_pairs: duoPairs.ok ? duoPairs.data : { error: duoPairs.error },
    evolution: evolution.ok ? evolution.data : { error: evolution.error },
    dataset: dataset.ok ? dataset.data : { error: dataset.error },
    learning: learning.ok ? learning.data : { error: learning.error },
    smoke: smoke.ok ? smoke.data : { error: smoke.error },
    dependencies: deps.ok ? deps.data : { error: deps.error },
    tasks: tasks.ok ? tasks.data : { error: tasks.error },
  };
}

async function collectSwarmProduct(): Promise<Record<string, unknown>> {
  const get = async (path: string, timeoutMs = 5000) => {
    const r = await probeHttp(`${URLS.sidecarL1}${path}`, { timeoutMs, headers: sidecarHeaders() });
    return r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error ?? `HTTP ${r.status}` };
  };
  const [status, metrics, nervio] = await Promise.all([
    get('/api/swarm/status'),
    get('/api/swarm/metrics'),
    get('/api/swarm/nervio/metrics'),
  ]);
  return {
    status: status.ok ? status.data : { error: status.error },
    metrics: metrics.ok ? metrics.data : { error: metrics.error },
    nervio_metrics: nervio.ok ? nervio.data : { error: nervio.error },
  };
}

async function collectPrediction(): Promise<Record<string, unknown>> {
  const get = async (path: string, timeoutMs = 5000) => {
    const r = await probeHttp(`${URLS.prediction}${path}`, {
      timeoutMs,
      headers: sidecarHeaders(),
    });
    return r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error ?? `HTTP ${r.status}` };
  };
  const [live, autopilot, meta, oracle] = await Promise.all([
    get('/live', 3000),
    get('/api/v1/predictions/autopilot/status'),
    get('/api/v1/meta-orchestrator/stats'),
    get('/api/v1/business/oracle/status'),
  ]);
  return {
    live: live.ok ? live.data : { error: live.error },
    autopilot: autopilot.ok ? autopilot.data : { error: autopilot.error },
    meta_orchestrator: meta.ok ? meta.data : { error: meta.error },
    business_oracle: oracle.ok ? oracle.data : { error: oracle.error },
  };
}

async function collectInfra(): Promise<InfraNode[]> {
  const [redis, ollama, supabase] = await Promise.all([
    checkRedisHealth().catch((e) => ({
      status: 'degraded' as const,
      configured: true,
      message: String(e),
    })),
    probeHttp(`${URLS.ollama}/api/tags`, { timeoutMs: 3000 }).then((r) => ({
      name: 'ollama',
      status: (r.ok ? 'ok' : 'down') as InfraNode['status'],
      latency_ms: r.latency_ms,
      detail: r.ok ? undefined : (r.error ?? `HTTP ${r.status}`),
    })),
    (async (): Promise<InfraNode> => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
      const key =
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
        process.env.SUPABASE_ANON_KEY;
      if (!url || !key) {
        return { name: 'supabase', status: 'unknown', detail: 'env vars no configuradas' };
      }
      const start = Date.now();
      try {
        const res = await fetch(`${url.replace(/\/$/, '')}/auth/v1/health`, {
          headers: { apikey: key },
          signal: AbortSignal.timeout(4000),
        });
        return {
          name: 'supabase',
          status: res.ok ? 'ok' : 'degraded',
          latency_ms: Date.now() - start,
          detail: res.ok ? undefined : `HTTP ${res.status}`,
        };
      } catch (err) {
        return {
          name: 'supabase',
          status: 'down',
          latency_ms: Date.now() - start,
          detail: err instanceof Error ? err.message : String(err),
        };
      }
    })(),
  ]);

  return [
    {
      name: 'redis',
      status:
        redis.status === 'healthy'
          ? 'ok'
          : redis.status === 'not_configured'
            ? 'unknown'
            : 'degraded',
      latency_ms: 'latencyMs' in redis ? redis.latencyMs : undefined,
      detail: redis.message,
    },
    ollama,
    supabase,
  ];
}

// ─── Repo probes ───────────────────────────────────────────────────────

/** Event stream del observer: >10min sin writes = stale (posible caída). */
const OBSERVER_STALE_SECONDS = 10 * 60;

function countFileLines(file: string): number {
  try {
    const buf = fs.readFileSync(file);
    let n = 0;
    for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
    return n;
  } catch {
    return 0;
  }
}

function collectRepo(): Record<string, unknown> {
  const root = repoRoot();
  const out: Record<string, unknown> = {};

  // Battery (sin counts — el count=1 tarda ~1s por 140MB; el size alcanza)
  try {
    const b = getBatteryStats(false);
    out.battery = {
      total_files: b.total_files,
      total_bytes: b.total_bytes,
      newest_mtime: b.files[0]?.mtime ?? null,
    };
  } catch (e) {
    out.battery = { error: String(e) };
  }

  // Event stream de hoy — actividad del observer. Incluye frescura
  // (mtime vs ahora): si el observer muere, el tab Eventos muestra
  // "sin eventos" igual que un día tranquilo; el mtime lo distingue.
  // Umbral: >10min sin writes = stream potencialmente stale (el observer
  // solo escribe cuando hay hooks; en idle prolongado es esperado).
  try {
    const today = new Date().toISOString().slice(0, 10);
    const f = path.join(root, '.agents', 'data', 'event_stream', `events-${today}.jsonl`);
    if (fs.existsSync(f)) {
      const st = fs.statSync(f);
      const ageSeconds = Math.max(0, Math.round((Date.now() - st.mtimeMs) / 1000));
      out.events_today = {
        file: `events-${today}.jsonl`,
        exists: true,
        lines: countFileLines(f),
        size_bytes: st.size,
        mtime_ms: st.mtimeMs,
        age_seconds: ageSeconds,
        stale: ageSeconds > OBSERVER_STALE_SECONDS,
      };
    } else {
      out.events_today = {
        file: `events-${today}.jsonl`,
        exists: false,
        lines: 0,
        age_seconds: null,
        stale: null,
      };
    }
  } catch (e) {
    out.events_today = { error: String(e) };
  }

  // Missions
  try {
    const dir = path.join(root, '.agents', 'missions');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
    out.missions = { count: files.length, names: files.map((f) => f.replace(/\.json$/, '')) };
  } catch (e) {
    out.missions = { error: String(e) };
  }

  // Duo traces: tail del JSONL de resúmenes (últimas 400 líneas)
  try {
    const f = path.join(root, '.agents', 'data', 'duo_traces.jsonl');
    if (fs.existsSync(f)) {
      const raw = fs.readFileSync(f, 'utf8');
      const lines = raw.split('\n').filter((l) => l.trim());
      const tail = lines.slice(-400);
      let converged = 0;
      let total = 0;
      const byVerdict: Record<string, number> = {};
      for (const line of tail) {
        try {
          const j = JSON.parse(line) as Record<string, unknown>;
          total++;
          const v = String(j.final_verdict ?? j.verdict ?? 'unknown');
          byVerdict[v] = (byVerdict[v] ?? 0) + 1;
          if (v === 'approve') converged++;
        } catch {
          /* línea parcial */
        }
      }
      out.duo_traces = { sampled: total, converged, by_verdict: byVerdict };
    } else {
      out.duo_traces = { sampled: 0 };
    }
  } catch (e) {
    out.duo_traces = { error: String(e) };
  }

  return out;
}

// ─── Wiring audit (estático, compartido con /api/v1/wiring-audit) ──────

async function collectWiring(): Promise<Record<string, unknown>> {
  // El audit completo puede tardar >10s la primera vez; el route cachea
  // 10min. Acá solo consumimos si hay reporte fresco; si no, deferred.
  const timeoutMs = 9000;
  try {
    const report = await Promise.race([
      runWiringAuditCached(false),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (!report) return { deferred: true, reason: 'audit excedió timeout del sweep' };

    // Secciones de detalle para gaps accionables (roadmap: "enriquecer
    // Gap[] con secciones proxy/orphans/env del reporte completo").
    // Solo resúmenes acotados — el reporte completo puede ser MBs.
    const orphansBySidecar: Record<string, number> = {};
    const rustOrphans = report.rust_orphans as
      Record<string, { total_public_items?: number }> | undefined;
    if (rustOrphans && typeof rustOrphans === 'object') {
      for (const [sc, v] of Object.entries(rustOrphans)) {
        if (typeof v?.total_public_items === 'number') {
          orphansBySidecar[sc] = v.total_public_items;
        }
      }
    }

    const proxyNeverProxied: Record<string, number> = {};
    const proxyReport = report.proxy_report as
      Record<string, { rust_routes_never_proxied?: unknown[] }> | undefined;
    if (proxyReport && typeof proxyReport === 'object') {
      for (const [sc, v] of Object.entries(proxyReport)) {
        const n = Array.isArray(v?.rust_routes_never_proxied)
          ? v.rust_routes_never_proxied.length
          : 0;
        if (n > 0) proxyNeverProxied[sc] = n;
      }
    }

    const envMissing = (report.env_vars as { missing?: { name?: string }[] } | undefined)?.missing;

    const uncalled = report.express_uncalled_routes as
      { method?: string; path?: string }[] | undefined;

    return {
      generated_at: report.generated_at,
      summary: report.summary,
      detail: {
        rust_orphans_by_sidecar: orphansBySidecar,
        proxy_never_proxied_by_sidecar: proxyNeverProxied,
        env_missing_names: (envMissing ?? [])
          .map((e) => e?.name)
          .filter((n): n is string => typeof n === 'string')
          .slice(0, 25),
        env_missing_total: envMissing?.length ?? 0,
        uncalled_sample: (uncalled ?? [])
          .slice(0, 10)
          .map((r) => `${r?.method ?? '?'} ${r?.path ?? '?'}`),
      },
    };
  } catch (e) {
    return { error: String(e) };
  }
}

// ─── Square (Escuadra — conformidad, leído de disco) ──────────────────
// Lee .agents/data/square/state-latest.json — archivo, no HTTP: el
// Compass nunca depende de que el endpoint /api/v1/square esté vivo.

function collectSquare(): NetworkSnapshot['square'] {
  try {
    const f = path.join(repoRoot(), '.agents', 'data', 'square', 'state-latest.json');
    if (!fs.existsSync(f))
      return {
        missing: true,
        error: 'state-latest.json ausente — correr POST /api/v1/square/sweep',
      };
    const st = fs.statSync(f);
    if (Date.now() - st.mtimeMs > 24 * 3_600_000) {
      return { missing: true, error: 'square state >24h stale' };
    }
    const data = JSON.parse(fs.readFileSync(f, 'utf8')) as {
      squareness?: number;
      status?: string;
      generated_at?: string;
      checks_unknown?: number;
      findings_total?: { info: number; warning: number; critical: number };
      checks?: { id: string; label: string; status: string; source: string }[];
      forecast?: {
        status?: string;
        squareness?: { status?: string; delta?: number | null; predicted?: number | null };
        degrading_checks?: { id: string; delta: number }[];
      };
    };
    return {
      squareness: data.squareness,
      status: data.status,
      generated_at: data.generated_at,
      checks_unknown: data.checks_unknown,
      findings_total: data.findings_total,
      forecast_status: data.forecast?.squareness?.status ?? data.forecast?.status,
      squareness_delta: data.forecast?.squareness?.delta ?? null,
      degrading_checks: (data.forecast?.degrading_checks ?? []).slice(0, 5),
      failing_checks: (data.checks ?? [])
        .filter((c) => c.status === 'degraded' || c.status === 'down')
        .map((c) => ({ id: c.id, label: c.label, status: c.status, source: c.source })),
    };
  } catch (e) {
    return { error: String(e) };
  }
}

async function collectGateway(): Promise<Record<string, unknown>> {
  const get = async (path: string, timeoutMs = 5000) => {
    const r = await probeHttp(`${URLS.gateway}${path}`, { timeoutMs });
    return r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error ?? `HTTP ${r.status}` };
  };
  const [summary, metrics] = await Promise.all([
    get('/api/v1/gateway/summary', 4000),
    get('/api/v1/gateway/metrics', 5000),
  ]);
  return {
    summary: summary.ok ? summary.data : { error: summary.error },
    metrics: metrics.ok ? metrics.data : { error: metrics.error },
  };
}

// ─── Snapshot principal ────────────────────────────────────────────────

let cache: { at: number; snapshot: NetworkSnapshot } | null = null;
const CACHE_TTL_MS = 15_000;
let inFlight: Promise<NetworkSnapshot> | null = null;

export async function getNetworkSnapshot(force = false): Promise<NetworkSnapshot> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.snapshot;
  }
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const started = Date.now();
    const [governor, swarmDev, swarmProduct, prediction, infra, repo, wiring, square, gateway] =
      await Promise.all([
        collectPowerGovernor(),
        collectSwarmDev(),
        collectSwarmProduct(),
        collectPrediction(),
        collectInfra(),
        Promise.resolve(collectRepo()),
        collectWiring(),
        Promise.resolve(collectSquare()),
        collectGateway(),
      ]);

    const services = await collectServices(governor.byName);

    const snapshot: NetworkSnapshot = {
      generated_at: new Date().toISOString(),
      duration_ms: Date.now() - started,
      services,
      infra,
      swarm_dev: swarmDev,
      swarm_product: swarmProduct,
      prediction,
      repo,
      wiring,
      square,
      gateway,
      fields: [], // los completa scoring.ts
      gaps: [], // los completa scoring.ts/gaps.ts
    };

    cache = { at: Date.now(), snapshot };
    return snapshot;
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}
