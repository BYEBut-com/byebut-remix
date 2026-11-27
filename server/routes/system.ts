/**
 * System Control Center — endpoints internos de observabilidad.
 *
 * Kernel de datos vivo del repo (event stream del agent-observer,
 * logs de procesos, battery de entrenamiento). TODO es admin-only:
 * es telemetría interna, nunca para usuarios finales.
 *
 * GET /api/v1/system/events?date=YYYY-MM-DD&tail=N
 * GET /api/v1/system/logs?name=<file>&tail=N
 * GET /api/v1/system/battery
 * GET /api/v1/system/host-metrics
 * GET /api/v1/system/upstream-latency
 * POST /api/v1/system/battery/record
 */

import { Router, Request, Response } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { requireAdmin } from '../middleware/adminAuth.js';
import { getBatteryStats } from '../services/batteryStats.js';
import { getNetworkSnapshot } from '../services/compass/network.js';
import { getUpstreamLatency } from '../middleware/metrics.js';

const router = Router();

// Todo el router es interno — auth ya la hizo el mount (extractJWT +
// authenticateUser); acá exigimos rol admin/owner para TODO método.
router.use(requireAdmin);

// El server puede correr desde la raíz del repo o desde server/.
function repoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, '.agents', 'data'))) return cwd;
  const parent = path.dirname(cwd);
  if (fs.existsSync(path.join(parent, '.agents', 'data'))) return parent;
  return cwd;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOG_NAME_RE = /^[\w.-]+$/;

// Frescura del event stream: el observer (scripts/agent-observer/capture.mjs)
// solo escribe cuando hay hooks — >10min sin writes = stream stale y la UI
// debe poder distinguir "observer caído" de "día sin eventos".
const EVENTS_STALE_MS = 10 * 60 * 1000;

function eventStreamMeta(file: string) {
  try {
    const st = fs.statSync(file);
    const ageMs = Math.max(0, Date.now() - st.mtimeMs);
    return {
      file_exists: true,
      file_mtime: st.mtime.toISOString(),
      age_seconds: Math.round(ageMs / 1000),
      stale: ageMs > EVENTS_STALE_MS,
    };
  } catch {
    return { file_exists: false, file_mtime: null, age_seconds: null, stale: null };
  }
}

function tailJsonl(file: string, tail: number): unknown[] {
  const raw = fs.readFileSync(file, 'utf8');
  const lines = raw.split('\n').filter((l) => l.trim().length > 0);
  const slice = lines.slice(-tail);
  const out: unknown[] = [];
  for (const line of slice) {
    try {
      out.push(JSON.parse(line));
    } catch {
      out.push({ _raw: line.slice(0, 500) });
    }
  }
  return out;
}

function tailText(file: string, tailLines: number): string {
  const raw = fs.readFileSync(file, 'utf8');
  const lines = raw.split('\n');
  return lines.slice(-tailLines).join('\n');
}

// ── Event stream del agent-observer ────────────────────────────────────
router.get('/events', (req: Request, res: Response) => {
  try {
    const date =
      typeof req.query.date === 'string' && DATE_RE.test(req.query.date)
        ? req.query.date
        : new Date().toISOString().slice(0, 10);
    const tail = Math.min(Math.max(parseInt(String(req.query.tail ?? '100'), 10) || 100, 1), 1000);
    const file = path.join(repoRoot(), '.agents', 'data', 'event_stream', `events-${date}.jsonl`);
    const meta = eventStreamMeta(file);
    if (!meta.file_exists) {
      return res.json({
        date,
        events: [],
        total_lines: 0,
        ...meta,
        message: 'sin eventos para esa fecha — si es hoy, el observer puede estar inactivo o caído',
      });
    }
    const events = tailJsonl(file, tail);
    return res.json({ date, events, returned: events.length, ...meta });
  } catch (err) {
    return res.status(500).json({ error: 'events_read_failed', message: String(err) });
  }
});

// ── Logs de procesos (logs/*.log) ──────────────────────────────────────
router.get('/logs', (req: Request, res: Response) => {
  try {
    const name = typeof req.query.name === 'string' ? req.query.name : '';
    if (!LOG_NAME_RE.test(name) || !name.endsWith('.log')) {
      return res.status(400).json({ error: 'invalid_log_name' });
    }
    const tailLines = Math.min(
      Math.max(parseInt(String(req.query.tail ?? '200'), 10) || 200, 1),
      2000
    );
    const dir = path.join(repoRoot(), 'logs');
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) {
      return res.status(404).json({ error: 'log_not_found', name });
    }
    return res.json({ name, content: tailText(file, tailLines) });
  } catch (err) {
    return res.status(500).json({ error: 'log_read_failed', message: String(err) });
  }
});

router.get('/logs/list', (_req: Request, res: Response) => {
  try {
    const dir = path.join(repoRoot(), 'logs');
    if (!fs.existsSync(dir)) return res.json({ logs: [] });
    const logs = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.log'))
      .map((f) => {
        const st = fs.statSync(path.join(dir, f));
        return { name: f, size_bytes: st.size, mtime: st.mtime.toISOString() };
      })
      .sort((a, b) => b.mtime.localeCompare(a.mtime));
    return res.json({ logs });
  } catch (err) {
    return res.status(500).json({ error: 'logs_list_failed', message: String(err) });
  }
});

// ── Lectura de archivos del repo (solo lectura, allowlist de extensiones) ──
const FILE_EXT_RE =
  /\.(ts|tsx|js|jsx|mjs|cjs|rs|py|json|md|toml|ya?ml|sql|css|html|txt|env\.example)$/i;
const MAX_FILE_BYTES = 512 * 1024;

router.get('/file', (req: Request, res: Response) => {
  try {
    const rel = typeof req.query.path === 'string' ? req.query.path.replace(/\\/g, '/') : '';
    if (!rel || rel.includes('..') || path.isAbsolute(rel)) {
      return res.status(400).json({ error: 'invalid_path' });
    }
    if (!FILE_EXT_RE.test(rel)) {
      return res.status(400).json({ error: 'extension_not_allowed' });
    }
    const root = repoRoot();
    const file = path.resolve(root, rel);
    if (!file.startsWith(path.resolve(root) + path.sep)) {
      return res.status(400).json({ error: 'path_escape' });
    }
    const st = fs.statSync(file);
    if (!st.isFile()) return res.status(400).json({ error: 'not_a_file' });
    if (st.size > MAX_FILE_BYTES) {
      return res.status(413).json({ error: 'file_too_large', size: st.size });
    }
    const content = fs.readFileSync(file, 'utf8');
    return res.json({ path: rel, content, size_bytes: st.size, mtime: st.mtime.toISOString() });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return res
      .status(code === 'ENOENT' ? 404 : 500)
      .json({ error: code === 'ENOENT' ? 'file_not_found' : 'file_read_failed' });
  }
});

// ── Network snapshot unificado (data plane del Compass) ────────────────
// GET /api/v1/system/network?force=1 → todos los probes del stack en
// paralelo: servicios, infra, swarms, prediction, repo, wiring audit.
router.get('/network', async (req: Request, res: Response) => {
  try {
    const snap = await getNetworkSnapshot(req.query.force === '1');
    return res.json(snap);
  } catch (err) {
    return res.status(503).json({ error: 'network_snapshot_failed', message: String(err) });
  }
});

// ── Host metrics (CPU/RAM/disco del proceso host) ──────────────────────
// Datos REALES del OS vía `os` + `fs.statfs`. CPU se mide muestreando
// os.cpus() dos veces con ~120ms de ventana (cache 5s para no bloquear
// cada request). Red no se puede medir sin contador del SO → null honesto.

interface CpuTimes {
  idle: number;
  total: number;
}

function cpuTimes(): CpuTimes {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq + cpu.times.idle;
  }
  return { idle, total };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface HostMetricsCache {
  at: number;
  payload: Record<string, unknown>;
}
let hostMetricsCache: HostMetricsCache | null = null;
const HOST_METRICS_TTL_MS = 5_000;
const CPU_SAMPLE_WINDOW_MS = 120;

router.get('/host-metrics', async (_req: Request, res: Response) => {
  try {
    if (hostMetricsCache && Date.now() - hostMetricsCache.at < HOST_METRICS_TTL_MS) {
      return res.json(hostMetricsCache.payload);
    }

    const memTotalBytes = os.totalmem();
    const memFreeBytes = os.freemem();
    const memUsedBytes = memTotalBytes - memFreeBytes;

    // Disco del filesystem del repo (donde vive la data del sistema).
    let disk: Record<string, unknown> | null = null;
    try {
      // fs.statfs existe en Node >= 18.15; si no, queda null (honesto).
      const stats = (fs as any).statfsSync
        ? (fs as any).statfsSync(repoRoot())
        : await (fs.promises as any).statfs(repoRoot());
      if (stats && typeof stats.bsize === 'bigint') {
        const total = stats.blocks * stats.bsize;
        const free = stats.bavail * stats.bsize;
        const used = total - free;
        disk = {
          used_gb: Math.round((Number(used) / 1e9) * 10) / 10,
          total_gb: Math.round((Number(total) / 1e9) * 10) / 10,
          usage: total > 0 ? Math.round((Number(used) / Number(total)) * 1000) / 10 : null,
        };
      }
    } catch {
      disk = null; // statfs no soportado en este FS/plataforma
    }

    // CPU: dos muestras separadas ~120ms → usage real del intervalo.
    const t1 = cpuTimes();
    await sleep(CPU_SAMPLE_WINDOW_MS);
    const t2 = cpuTimes();
    const deltaTotal = t2.total - t1.total;
    const deltaIdle = t2.idle - t1.idle;
    const cpuUsage =
      deltaTotal > 0 ? Math.round(((deltaTotal - deltaIdle) / deltaTotal) * 1000) / 10 : null;

    const payload = {
      timestamp: new Date().toISOString(),
      cpu: {
        usage: cpuUsage,
        cores: os.cpus().length,
      },
      memory: {
        used_gb: Math.round((memUsedBytes / 1e9) * 10) / 10,
        total_gb: Math.round((memTotalBytes / 1e9) * 10) / 10,
        usage: Math.round((memUsedBytes / memTotalBytes) * 1000) / 10,
      },
      disk,
      // Throughput de red no es medible desde Node sin counters del SO.
      network: null,
      platform: `${os.platform()} ${os.release()}`,
      process_uptime_seconds: Math.round(process.uptime()),
    };

    hostMetricsCache = { at: Date.now(), payload };
    return res.json(payload);
  } catch (err) {
    return res.status(500).json({ error: 'host_metrics_failed', message: String(err) });
  }
});

// ── Battery de entrenamiento (.agents/training/**/*.jsonl) ─────────────
// Walk compartido en services/batteryStats.ts — el Compass usa la misma
// fuente para no duplicar el inventario.
router.get('/battery', (req: Request, res: Response) => {
  try {
    const stats = getBatteryStats(req.query.count === '1');
    return res.json(stats);
  } catch (err) {
    return res.status(500).json({ error: 'battery_read_failed', message: String(err) });
  }
});

// ── Upstream latency Express→sidecars (P1 audit #37) ─────────────────────
// Agregado en middleware/metrics.ts durante metricsCollector: duración total
// del request para paths que proxean a sidecars Rust (:8083/:8084/:8087/:8090).
router.get('/upstream-latency', (_req: Request, res: Response) => {
  try {
    return res.json(getUpstreamLatency());
  } catch (err) {
    return res.status(500).json({ error: 'upstream_latency_failed', message: String(err) });
  }
});

// ── Battery ingest (knowledge flywheel) ──────────────────────────────────
// POST /api/v1/system/battery/record — proxy autenticado a
// POST :8087/api/v1/battery/record (rust-prediction-sidecar). El sidecar
// bindea 127.0.0.1 y exime /api/v1/battery* del guard x-sidecar-key
// (ingesta interna del flywheel). Lo usan los learning hooks del IDE para
// persistir eventos de aprendizaje fuera de localStorage (P1 audit #36).
const BATTERY_INGEST_URL = (process.env.BATTERY_URL || 'http://localhost:8087').replace(/\/+$/, '');
const BATTERY_FILE_RE = /^[\w.-]+\.jsonl$/;

router.post('/battery/record', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const query = body.query;
  if (typeof query !== 'string' || query.trim().length === 0 || body.output === undefined) {
    return res.status(400).json({
      error: 'invalid_body',
      message: 'query (string no vacío) y output son requeridos',
    });
  }

  const payload: Record<string, unknown> = {
    query: query.slice(0, 4000),
    output: body.output,
    domain:
      typeof body.domain === 'string' && body.domain.trim().length > 0
        ? body.domain.slice(0, 120)
        : 'ide:learning',
    confidence:
      typeof body.confidence === 'number' && body.confidence >= 0 && body.confidence <= 1
        ? body.confidence
        : 0.6,
    source:
      typeof body.source === 'string' && body.source.trim().length > 0
        ? body.source.slice(0, 120)
        : 'ide_learning',
    file:
      typeof body.file === 'string' && BATTERY_FILE_RE.test(body.file)
        ? body.file
        : 'ide_learning.jsonl',
  };
  if (typeof body.dedup_key === 'string' && body.dedup_key.trim().length > 0) {
    payload.dedup_key = body.dedup_key.slice(0, 200);
  }
  if (body.metadata && typeof body.metadata === 'object') {
    payload.metadata = body.metadata;
  }

  try {
    const upstream = await fetch(`${BATTERY_INGEST_URL}/api/v1/battery/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    return res.status(upstream.ok ? 200 : 502).json(data);
  } catch (err) {
    return res.status(502).json({ error: 'battery_ingest_unreachable', message: String(err) });
  }
});

export default router;
