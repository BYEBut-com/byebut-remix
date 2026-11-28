/**
 * Monitoring Routes - Security Metrics & Health Checks
 *
 * Purpose:
 * - Expose security metrics for alerting and dashboards
 * - Health checks for Redis, R2, database
 * - Webhook nonce cache statistics
 * - Ed25519 verification statistics
 *
 * Requirements: P1 - Monitoring & Observability
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { getCacheStats, checkNonceCacheHealth } from '../utils/nonceCache.js';
import { checkRedisHealth } from '../utils/redis.js';
import { checkR2Health } from '../utils/r2Storage.js';
import { getDeviceVerificationStats } from '../middleware/ed25519Verification.js';
import { requireAdmin } from '../middleware/auth.js';
import { checkDatabaseHealth } from '../services/dbCheck.js';
import { getAuthMetrics } from '../middleware/metrics.js';
import { getRedisClient } from '../utils/redis.js';
import { getNetworkSnapshot } from '../services/compass/network.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// Telemetría interna (Redis/R2/nonce cache/ed25519): solo admins.
// Antes estaba público — exponía estado de seguridad e infra.
router.use(requireAdmin);

// Health del Rust sidecar principal (:8080 por defecto, override con
// RUST_SIDECAR_URL). Timeout corto: el dashboard consulta cada ~30s.
const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const SIDECAR_HEALTH_TIMEOUT_MS = 2_000;

interface ComponentHealth {
  status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  latency?: number;
  error?: string;
  lastCheck?: string;
}

async function checkRustSidecarHealth(): Promise<ComponentHealth> {
  const started = Date.now();
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}/health`, {
      timeout: SIDECAR_HEALTH_TIMEOUT_MS,
      headers: {
        ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
      },
      validateStatus: () => true,
    });
    const latency = Date.now() - started;
    if (response.status === 200) {
      return { status: 'healthy', latency, lastCheck: new Date().toISOString() };
    }
    return {
      status: 'degraded',
      latency,
      error: `HTTP ${response.status}`,
      lastCheck: new Date().toISOString(),
    };
  } catch (error: any) {
    return {
      status: 'unhealthy',
      error: error?.code === 'ECONNABORTED' ? 'timeout' : error?.message || 'unreachable',
      lastCheck: new Date().toISOString(),
    };
  }
}

async function checkDatabaseComponent(): Promise<ComponentHealth> {
  const result = await checkDatabaseHealth();
  const latency = result.latencyMs;
  if (result.status === 'healthy') {
    return { status: 'healthy', latency, lastCheck: new Date().toISOString() };
  }
  if (result.status === 'not_configured') {
    return {
      status: 'unknown',
      error: result.message || 'DATABASE_URL not configured',
      lastCheck: new Date().toISOString(),
    };
  }
  return {
    status: 'unhealthy',
    latency,
    error: result.message,
    lastCheck: new Date().toISOString(),
  };
}

// Self-check del backend Express que sirve este endpoint: si el request
// llegó hasta acá, el proceso está vivo y respondiendo.
function checkSelfHealth(): ComponentHealth & { uptimeSeconds: number } {
  return {
    status: 'healthy',
    latency: 0,
    uptimeSeconds: Math.round(process.uptime()),
    lastCheck: new Date().toISOString(),
  };
}

// ============================================
// GET /api/monitoring/health
// Overall system health check
// ============================================

router.get('/health', async (req: Request, res: Response) => {
  try {
    const [redisHealth, r2Health, nonceCacheHealth, databaseHealth, rustSidecarHealth] =
      await Promise.all([
        checkRedisHealth(),
        checkR2Health(),
        Promise.resolve(checkNonceCacheHealth()),
        checkDatabaseComponent(),
        checkRustSidecarHealth(),
      ]);

    // Normalizar a ComponentHealth: el front espera {status, latency?, error?}.
    // 'not_configured'/'unknown' cuenta como no-healthy pero no tumba el
    // overall a unhealthy por sí solo.
    const redisComponent: ComponentHealth = {
      status:
        redisHealth.status === 'healthy'
          ? 'healthy'
          : redisHealth.status === 'unhealthy'
            ? 'unhealthy'
            : 'degraded',
      latency: redisHealth.latency_ms,
      error: redisHealth.error,
      lastCheck: new Date().toISOString(),
    };
    const r2Component: ComponentHealth = {
      status:
        r2Health.status === 'healthy'
          ? 'healthy'
          : r2Health.status === 'unhealthy'
            ? 'unhealthy'
            : 'degraded',
      error: r2Health.error || r2Health.reason,
      lastCheck: new Date().toISOString(),
    };
    const nonceComponent: ComponentHealth = {
      status:
        nonceCacheHealth.status === 'healthy'
          ? 'healthy'
          : nonceCacheHealth.status === 'critical'
            ? 'unhealthy'
            : 'degraded',
      lastCheck: new Date().toISOString(),
    };
    const nextjsComponent = checkSelfHealth();

    const components = [
      redisComponent,
      r2Component,
      databaseHealth,
      rustSidecarHealth,
      nextjsComponent,
      nonceComponent,
    ];
    const anyUnhealthy = components.some((c) => c.status === 'unhealthy');
    const anyNotHealthy = components.some((c) => c.status !== 'healthy');
    const overallStatus = anyUnhealthy ? 'unhealthy' : anyNotHealthy ? 'degraded' : 'healthy';

    res.json({
      status: overallStatus,
      timestamp: new Date().toISOString(),
      components: {
        redis: redisComponent,
        r2: r2Component,
        nonceCache: nonceComponent,
        database: databaseHealth,
        rustSidecar: rustSidecarHealth,
        nextjs: nextjsComponent,
      },
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Health check error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
    });
  }
});

// ============================================
// GET /api/monitoring/security
// Security metrics
// ============================================

router.get('/security', async (req: Request, res: Response) => {
  try {
    const nonceCacheStats = getCacheStats();
    // Métricas de auth reales: las cuenta metricsCollector sobre TODOS los
    // requests con header Authorization (401/403 = fallos de validación).
    // null cuando todavía no hubo intentos autenticados (sin inventar).
    const auth = getAuthMetrics();

    res.json({
      timestamp: new Date().toISOString(),
      webhooks: {
        nonceCache: {
          size: nonceCacheStats.size,
          maxSize: nonceCacheStats.maxSize,
          utilization: `${((nonceCacheStats.size / nonceCacheStats.maxSize) * 100).toFixed(2)}%`,
          hitRate: `${nonceCacheStats.hitRate.toFixed(2)}%`,
          duplicateRate: `${nonceCacheStats.duplicateRate.toFixed(2)}%`,
          metrics: nonceCacheStats.metrics,
        },
      },
      auth: {
        jwtValidationRate: auth.jwtValidationRate,
        authFailureRate: auth.authFailureRate,
        attempts: auth.attempts,
        failures: auth.failures,
        // No hay un contador separado de errores JWT de dispositivos —
        // deviceJWTErrors queda null ("no disponible") en vez de inventar.
        deviceJWTErrors: null,
      },
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Security metrics error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ============================================
// GET /api/monitoring/webhooks
// Webhook-specific metrics
// ============================================

router.get('/webhooks', async (req: Request, res: Response) => {
  try {
    const cacheStats = getCacheStats();
    const cacheHealth = checkNonceCacheHealth();

    res.json({
      timestamp: new Date().toISOString(),
      cache: {
        status: cacheHealth.status,
        size: cacheStats.size,
        maxSize: cacheStats.maxSize,
        utilization: `${((cacheStats.size / cacheStats.maxSize) * 100).toFixed(2)}%`,
        ttlMs: cacheStats.ttlMs,
      },
      metrics: {
        totalRequests: cacheStats.metrics.hits + cacheStats.metrics.misses,
        cacheHits: cacheStats.metrics.hits,
        cacheMisses: cacheStats.metrics.misses,
        hitRate: `${cacheStats.hitRate.toFixed(2)}%`,
        duplicatesDetected: cacheStats.metrics.duplicates,
        duplicateRate: `${cacheStats.duplicateRate.toFixed(2)}%`,
        noncesSaved: cacheStats.metrics.sets,
      },
      health: {
        status: cacheHealth.status,
        oldestNonceAgeMs: cacheHealth.oldestAgeMs,
      },
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Webhook metrics error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ============================================
// GET /api/monitoring/devices/:deviceId
// Device verification statistics
// ============================================

router.get('/devices/:deviceId', (req: Request, res: Response) => {
  try {
    const deviceId = req.params.deviceId as string;

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: 'Device ID is required',
      });
    }

    const stats = getDeviceVerificationStats(deviceId);

    res.json({
      deviceId,
      timestamp: new Date().toISOString(),
      verification: {
        failureCount: stats.failureCount,
        lastFailure: stats.lastFailure ? new Date(stats.lastFailure).toISOString() : null,
        isBlocked: stats.isBlocked,
        blockedUntil: stats.blockedUntil,
      },
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Device metrics error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }

  return;
});

// ============================================
// GET /api/monitoring/redis
// Redis connection and performance metrics
// ============================================

router.get('/redis', async (req: Request, res: Response) => {
  try {
    const health = await checkRedisHealth();

    res.json({
      timestamp: new Date().toISOString(),
      status: health.status,
      latencyMs: health.latency_ms,
      error: health.error,
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Redis metrics error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
    });
  }
});

// ============================================
// GET /api/monitoring/r2
// R2 storage health check
// ============================================

router.get('/r2', async (req: Request, res: Response) => {
  try {
    const health = await checkR2Health();

    res.json({
      timestamp: new Date().toISOString(),
      status: health.status,
      bucket: health.bucket,
      reason: health.reason,
      error: health.error,
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ R2 metrics error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
    });
  }
});

// ============================================
// Incident Command — GET /api/monitoring/incident-command
//
// Agrega fuentes REALES (sin mocks):
//  - Compass network snapshot: estado de los servicios del stack
//    (active/asleep/standby/down + latencia). `asleep` no es incidente.
//  - Redis stream `byebut:agent_events`: eventos sidecar.unhealthy /
//    sidecar.recovered publicados por el readiness de Express.
//  - Redis stream `byebut:incident_updates`: updates manuales del
//    timeline persistidos vía POST /incident-command/update.
// ============================================

const EVENTS_STREAM = process.env.BYEBUT_EVENTS_STREAM || 'byebut:agent_events';
const UPDATES_STREAM = 'byebut:incident_updates';
const STREAM_TAIL = 200;
const HEALTH_EVENT_TYPES = new Set(['sidecar.unhealthy', 'sidecar.recovered']);

interface StreamEntry {
  id: string;
  at: string;
  fields: Record<string, string>;
}

async function readStreamTail(key: string, count: number): Promise<StreamEntry[]> {
  const client = await getRedisClient();
  if (!client) return [];
  try {
    const rows = (await client.xrevrange(key, '+', '-', 'COUNT', count)) as Array<
      [string, string[]]
    >;
    const out: StreamEntry[] = [];
    for (const [id, flat] of rows) {
      const fields: Record<string, string> = {};
      for (let i = 0; i + 1 < flat.length; i += 2) {
        const key = flat[i];
        const value = flat[i + 1];
        if (key !== undefined && value !== undefined) fields[key] = value;
      }
      out.push({ id, at: fields.timestamp ?? id, fields });
    }
    // xrevrange devuelve newest-first → invertir a cronológico.
    return out.reverse();
  } catch {
    return [];
  }
}

function sidecarNameFromTaskId(taskId: string): string | null {
  const m = /^sidecar:(.+)$/.exec(taskId);
  return m?.[1] ?? null;
}

function eventNote(e: StreamEntry): string {
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(e.fields.payload ?? '{}') as Record<string, unknown>;
  } catch {
    /* payload no-JSON */
  }
  const status = payload.status ? ` (status: ${payload.status})` : '';
  const err = payload.error ? ` — ${payload.error}` : '';
  const lat = typeof payload.latency_ms === 'number' ? `, ${payload.latency_ms}ms` : '';
  return `${e.fields.event}${status}${err}${lat}`;
}

router.get('/incident-command', async (_req: Request, res: Response) => {
  try {
    const [snapshot, events, updates] = await Promise.all([
      getNetworkSnapshot(false).catch((e) => ({ error: String(e) })),
      readStreamTail(EVENTS_STREAM, STREAM_TAIL),
      readStreamTail(UPDATES_STREAM, STREAM_TAIL),
    ]);

    const services =
      'services' in snapshot && Array.isArray(snapshot.services) ? snapshot.services : [];
    const snapError = 'error' in snapshot ? String(snapshot.error) : null;
    const snapshotAt =
      'generated_at' in snapshot && typeof snapshot.generated_at === 'string'
        ? snapshot.generated_at
        : new Date().toISOString();

    // Salud por sidecar desde el event stream: último evento gana.
    const lastHealthBySidecar = new Map<string, StreamEntry>();
    for (const e of events) {
      if (!HEALTH_EVENT_TYPES.has(e.fields.event ?? '')) continue;
      const name = sidecarNameFromTaskId(e.fields.task_id ?? '');
      if (name) lastHealthBySidecar.set(name, e);
    }

    // Timeline por incidente: eventos del sidecar + updates manuales.
    const timelineFor = (
      subject: string
    ): Array<{ time: string; author: string; note: string }> => {
      const items: Array<{ time: string; author: string; note: string; seq: string }> = [];
      for (const e of events) {
        const name = sidecarNameFromTaskId(e.fields.task_id ?? '');
        if (name !== subject && !e.fields.task_id?.includes(subject)) continue;
        items.push({
          time: e.at,
          author: e.fields.source || 'Sistema',
          note: eventNote(e),
          seq: e.id,
        });
      }
      for (const u of updates) {
        if (u.fields.incident_subject !== subject) continue;
        items.push({
          time: u.at,
          author: u.fields.author || 'admin',
          note: u.fields.note ?? '',
          seq: u.id,
        });
      }
      return items
        .sort((a, b) => a.seq.localeCompare(b.seq))
        .map(({ time, author, note }) => ({ time, author, note }));
    };

    interface Incident {
      id: string;
      title: string;
      severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
      status: string;
      owner: string;
      startedAt: string;
      timeline: Array<{ time: string; author: string; note: string }>;
    }
    const incidents: Incident[] = [];
    const coveredSubjects = new Set<string>();

    // 1) Servicios caídos según el snapshot (asleep/standby/waking NO son caída).
    for (const s of services) {
      const name = String(s.service ?? '');
      if (!name || s.state !== 'down') continue;
      coveredSubjects.add(name);
      const sev: Incident['severity'] = s.role === 'edge' ? 'SEV-1' : 'SEV-2';
      incidents.push({
        id: `svc:${name}`,
        title: `Servicio ${name} caído`,
        severity: sev,
        status: 'Investigating',
        owner: 'Sistema',
        startedAt: snapshotAt,
        timeline: [
          {
            time: snapshotAt,
            author: 'Compass',
            note: `Probe /health falló (latencia ${s.latency_ms ?? '?'}ms)${s.note ? ` — ${s.note}` : ''}`,
          },
          ...timelineFor(name),
        ],
      });
    }

    // 2) Eventos sidecar.unhealthy del stream cuyo sidecar no está en el
    //    snapshot de servicios (o no está cubierto arriba) y sin recovery.
    for (const [name, last] of lastHealthBySidecar) {
      if (last.fields.event !== 'sidecar.unhealthy') continue;
      if (coveredSubjects.has(name)) continue;
      coveredSubjects.add(name);
      incidents.push({
        id: `evt:${name}`,
        title: `Sidecar ${name} reportó unhealthy`,
        severity: 'SEV-2',
        status: 'Investigating',
        owner: 'Sistema',
        startedAt: last.at,
        timeline: timelineFor(name),
      });
    }

    // 3) Sidecars recuperados recientemente → incidente en "Resolved"
    //    para visibilidad (últimos 20 eventos recovered).
    const recovered = events.filter((e) => e.fields.event === 'sidecar.recovered').slice(-20);
    for (const e of recovered) {
      const name =
        sidecarNameFromTaskId(e.fields.task_id ?? '') ?? e.fields.task_id ?? 'desconocido';
      incidents.push({
        id: `rec:${e.id}`,
        title: `Sidecar ${name} recuperado`,
        severity: 'SEV-3',
        status: 'Resolved',
        owner: 'Sistema',
        startedAt: e.at,
        timeline: timelineFor(name).slice(-10),
      });
    }

    const servicesDown = services.filter((s) => s.state === 'down').length;
    const servicesUp = services.filter((s) => s.state === 'active').length;

    res.json({
      generated_at: new Date().toISOString(),
      snapshot_at: 'generated_at' in snapshot ? snapshot.generated_at : null,
      snapshot_error: snapError,
      summary: {
        services_total: services.length,
        services_up: servicesUp,
        services_down: servicesDown,
        incidents_open: incidents.filter((i) => i.status !== 'Resolved').length,
        events_scanned: events.length,
        redis_connected: (await getRedisClient()) !== null,
      },
      services: services.map((s) => ({
        service: s.service,
        port: s.port,
        role: s.role,
        state: s.state,
        healthy: s.healthy,
        latency_ms: s.latency_ms ?? null,
        note: s.note ?? null,
      })),
      incidents,
    });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Incident command error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/monitoring/incident-command/update
// Persiste un update manual en el timeline del incidente (Redis stream).
router.post('/incident-command/update', async (req: Request, res: Response) => {
  try {
    const { incident_subject, note } = req.body ?? {};
    if (typeof incident_subject !== 'string' || !incident_subject.trim()) {
      return res.status(400).json({ success: false, error: 'incident_subject requerido' });
    }
    if (typeof note !== 'string' || !note.trim()) {
      return res.status(400).json({ success: false, error: 'note requerido' });
    }
    const client = await getRedisClient();
    if (!client) {
      return res.status(503).json({ success: false, error: 'redis_no_disponible' });
    }
    const author =
      (req as AuthenticatedRequest).user?.email ??
      (req as AuthenticatedRequest).user?.id ??
      'admin';
    await client.xadd(
      UPDATES_STREAM,
      '*',
      'incident_subject',
      incident_subject.slice(0, 200),
      'author',
      String(author).slice(0, 200),
      'note',
      note.slice(0, 2000),
      'timestamp',
      new Date().toISOString()
    );
    return res.json({ success: true, timestamp: new Date().toISOString() });
  } catch (error: any) {
    console.error('[Monitoring] ❌ Incident update error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
