/**
 * Health Check Endpoint for Railway
 * This endpoint is used by Railway to monitor service health
 */

import { Request, Response } from 'express';
import { checkDatabaseHealth } from '../services/dbCheck.js';
import { getRedisClient } from '../utils/redis.js';

/**
 * Sidecars obligatorios para readiness — "nombre=url,nombre=url".
 * Vacío (default) = solo se chequea DB, comportamiento histórico.
 * Solo poner acá dependencias SIN las cuales la API no puede servir:
 * un sidecar opcional caído no debe tirar el readiness del servicio.
 */
function parseRequiredSidecars(): Array<{ name: string; url: string }> {
  const raw = process.env.READINESS_SIDECARS || '';
  return raw
    .split(',')
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const idx = pair.indexOf('=');
      if (idx === -1) return null;
      const name = pair.slice(0, idx).trim();
      const url = pair.slice(idx + 1).trim();
      return name && url ? { name, url } : null;
    })
    .filter((s): s is { name: string; url: string } => s !== null);
}

const SIDECAR_TIMEOUT_MS = 1500;

async function checkSidecar(spec: {
  name: string;
  url: string;
}): Promise<{ status: string; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), SIDECAR_TIMEOUT_MS);
    const res = await fetch(`${spec.url.replace(/\/+$/, '')}/health`, {
      signal: ctrl.signal,
      // Sonda de readiness = fondo, no demanda: si el sidecar duerme por
      // Power Governor no hay que despertarlo para responder /ready.
      headers: { 'x-byebut-power-bg': '1' },
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { status: `http_${res.status}`, latencyMs: Date.now() - start };
    }
    // Un 200 con body inválido no es healthy: sidecar roto que responde
    // HTML/errores serializados pasaría un check de solo-status.
    try {
      const body = await res.json();
      if (body === null || typeof body !== 'object') {
        return { status: 'invalid_body', latencyMs: Date.now() - start };
      }
    } catch {
      return { status: 'invalid_body', latencyMs: Date.now() - start };
    }
    return { status: 'healthy', latencyMs: Date.now() - start };
  } catch (error: any) {
    return {
      status: 'unreachable',
      latencyMs: Date.now() - start,
      error: error?.name === 'AbortError' ? 'timeout' : String(error?.message || error),
    };
  }
}

// ─── Reporte al event bus ("llamar a la policía") ─────────────────────
// Detectar sin reportar no sirve: cuando un sidecar requerido transiciona
// a no-sano (o se recupera), se publica `sidecar.unhealthy` /
// `sidecar.recovered` en `byebut:agent_events` — el consumer del bus
// (:8084) lo registra en stats/by_event y el ObservabilityAgent lo ve en
// su reporte de `/api/v1/subagents/events`. Throttle por transición de
// estado: un sidecar caído no spamea el stream en cada probe.

const lastSidecarStates = new Map<string, string>();

async function publishSidecarHealthEvent(
  spec: { name: string; url: string },
  healthy: boolean,
  detail: { status: string; latencyMs: number; error?: string }
): Promise<void> {
  try {
    const client = await getRedisClient();
    if (!client) return; // sin Redis el readiness sigue siendo honesto
    const stream = process.env.BYEBUT_EVENTS_STREAM || 'byebut:agent_events';
    const now = new Date().toISOString();
    await client.xadd(
      stream,
      '*',
      'event',
      healthy ? 'sidecar.recovered' : 'sidecar.unhealthy',
      'source',
      'express-readiness',
      'task_id',
      `sidecar:${spec.name}`,
      'agent_name',
      '',
      'task_type',
      'sidecar_health',
      'success',
      healthy ? 'true' : 'false',
      'execution_time_ms',
      '0',
      'repo',
      '',
      'payload',
      JSON.stringify({
        sidecar: spec.name,
        url: spec.url,
        status: detail.status,
        error: detail.error ?? null,
        latency_ms: detail.latencyMs,
      }),
      'timestamp',
      now
    );
  } catch (error) {
    console.warn('[Readiness] Failed to publish sidecar event:', error);
  }
}

async function reportSidecarTransitions(
  specs: Array<{ name: string; url: string }>,
  results: Record<string, { status: string; latencyMs: number; error?: string }>
): Promise<void> {
  for (const spec of specs) {
    const result = results[spec.name];
    if (!result) continue;
    const healthy = result.status === 'healthy';
    const prev = lastSidecarStates.get(spec.name);
    lastSidecarStates.set(spec.name, result.status);
    // Publicar solo en transición: primer avistamiento no-sano, cambio
    // de estado, o recuperación. Evita spam de un sidecar caído.
    if (prev === result.status) continue;
    if (prev === undefined && healthy) continue;
    await publishSidecarHealthEvent(spec, healthy, result);
  }
}

export function healthCheck(_req: Request, res: Response) {
  res.status(200).json({
    status: 'ok',
    check: 'liveness',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
}

export async function readinessCheck(_req: Request, res: Response) {
  const database = await checkDatabaseHealth();
  const specs = parseRequiredSidecars();
  const sidecarResults: Record<string, { status: string; latencyMs: number; error?: string }> = {};
  await Promise.all(
    specs.map(async (spec) => {
      sidecarResults[spec.name] = await checkSidecar(spec);
    })
  );
  await reportSidecarTransitions(specs, sidecarResults);

  const sidecarsOk = Object.values(sidecarResults).every((r) => r.status === 'healthy');
  const ready = database.status === 'healthy' && sidecarsOk;

  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    check: 'readiness',
    timestamp: new Date().toISOString(),
    services: {
      database: {
        status: database.status,
        latencyMs: database.latencyMs,
      },
      sidecars: sidecarResults,
    },
  });
}
