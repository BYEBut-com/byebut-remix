/**
 * Panic Mode — interruptor global de emergencia.
 *
 * Cuando está activo, el API responde 503 a todo excepto health checks y
 * los endpoints de control del propio panic mode. Sirve para congelar el
 * sistema ante un incidente de seguridad sin tener que apagar el proceso.
 *
 * Estado persistido en Redis (clave `byebut:panic:state`) con fallback a
 * memoria de proceso para entornos sin Redis.
 */

import type { Request, Response, NextFunction } from 'express';
import { getRedisClient } from '../lib/redis.js';
import { logger } from '../services/logger.js';

const REDIS_KEY = 'byebut:panic:state';
const SKIP_PATHS = new Set([
  '/health',
  '/salud',
  '/ready',
  '/health/liveness',
  '/health/readiness',
  '/api/health',
  '/api/v1/health',
]);

interface PanicState {
  enabled: boolean;
  reason?: string;
  activatedAt?: string;
  activatedBy?: string;
  deactivatedAt?: string;
  deactivatedBy?: string;
}

let memoryState: PanicState = { enabled: false };

async function readState(): Promise<PanicState> {
  const client = getRedisClient();
  if (client) {
    try {
      const raw = await client.get(REDIS_KEY);
      if (raw) return JSON.parse(raw) as PanicState;
    } catch (error) {
      logger.warn('[PanicMode] Redis read failed, using memory state', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return memoryState;
}

async function writeState(state: PanicState): Promise<void> {
  memoryState = state;
  const client = getRedisClient();
  if (client) {
    try {
      await client.set(REDIS_KEY, JSON.stringify(state));
    } catch (error) {
      logger.warn('[PanicMode] Redis write failed, state only in memory', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

export async function isPanicModeEnabled(): Promise<boolean> {
  const state = await readState();
  return state.enabled === true;
}

export async function getPanicModeState(): Promise<PanicState> {
  return readState();
}

export async function setPanicMode(
  enabled: boolean,
  actor?: string,
  reason?: string
): Promise<PanicState> {
  const now = new Date().toISOString();
  const current = await readState();
  const next: PanicState = enabled
    ? {
        enabled: true,
        reason: reason ?? current.reason,
        activatedAt: now,
        activatedBy: actor,
      }
    : {
        enabled: false,
        deactivatedAt: now,
        deactivatedBy: actor,
        reason: current.reason,
        activatedAt: current.activatedAt,
        activatedBy: current.activatedBy,
      };
  await writeState(next);
  logger.warn('[PanicMode] state changed', { enabled, actor, reason });
  return next;
}

function shouldSkip(req: Request): boolean {
  if (SKIP_PATHS.has(req.path)) return true;
  // Los endpoints de control del panic mode nunca se bloquean a sí mismos.
  if (req.path.startsWith('/api/admin/panic')) return true;
  return false;
}

export async function panicModeMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (shouldSkip(req)) {
    next();
    return;
  }

  try {
    const enabled = await isPanicModeEnabled();
    if (!enabled) {
      next();
      return;
    }

    const state = await getPanicModeState();
    res.status(503).json({
      error: 'PANIC_MODE_ACTIVE',
      message: 'El sistema está en modo de emergencia. Solo health checks están disponibles.',
      activated_at: state.activatedAt ?? null,
      reason: state.reason ?? null,
    });
  } catch (error) {
    // Fail-open: si el check de panic falla, no bloqueamos el tráfico normal.
    logger.error('[PanicMode] middleware error, allowing request', {
      error: error instanceof Error ? error.message : String(error),
    });
    next();
  }
}
