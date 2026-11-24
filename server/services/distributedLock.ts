/**
 * ByeBut Backend - Distributed Lock Service
 *
 * Sistema de locks distribuidos usando Redis para detectar y prevenir race conditions.
 *
 * Usa Redlock pattern simplificado:
 * - SET NX (SET if Not eXists) para adquirir lock
 * - TTL automático para prevenir deadlocks
 * - DEL para liberar lock
 *
 * Quick Win P2-2 - Race Condition Detection
 * Applied: 2026-10-15
 */

import { redisCache } from './redisCache.js';
import { logger } from './logger.js';
import { recordRaceCondition } from '../middleware/metrics.js';

interface LockOptions {
  ttl?: number; // Time to live in seconds (default: 10)
  retryDelay?: number; // Retry delay in ms (default: 100)
  maxRetries?: number; // Max retries (default: 3)
}

/**
 * Adquiere un lock distribuido
 *
 * @param lockKey - Clave única del lock (ej: 'device:heartbeat:laptop-123')
 * @param options - Opciones del lock
 * @returns true si el lock fue adquirido, false si no
 */
export async function acquireLock(lockKey: string, options: LockOptions = {}): Promise<boolean> {
  const ttl = options.ttl || 10; // 10 segundos por defecto
  const retryDelay = options.retryDelay || 100;
  const maxRetries = options.maxRetries || 3;

  const fullKey = `lock:${lockKey}`;

  // Intentar adquirir lock con reintentos
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      // Usar SET NX (SET if Not eXists) para adquirir lock atómicamente
      // API ioredis (cliente canónico lib/redis): set(key, value, 'EX', ttl, 'NX')
      const acquired = await redisCache.client?.set(fullKey, '1', 'EX', ttl, 'NX');

      if (acquired === 'OK') {
        logger.debug(`[DistributedLock] Lock acquired: ${lockKey}`);
        return true;
      }

      // Lock no disponible - esperar y reintentar
      if (attempt < maxRetries - 1) {
        logger.debug(
          `[DistributedLock] Lock busy, retrying (${attempt + 1}/${maxRetries}): ${lockKey}`
        );
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
      }
    } catch (err) {
      logger.warn(`[DistributedLock] Error acquiring lock: ${lockKey}`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  logger.warn(`[DistributedLock] Failed to acquire lock after ${maxRetries} retries: ${lockKey}`);
  return false;
}

/**
 * Libera un lock distribuido
 *
 * @param lockKey - Clave única del lock
 * @returns true si el lock fue liberado, false si no existía
 */
export async function releaseLock(lockKey: string): Promise<boolean> {
  const fullKey = `lock:${lockKey}`;

  try {
    const result = await redisCache.client?.del(fullKey);
    const released = result === 1;

    if (released) {
      logger.debug(`[DistributedLock] Lock released: ${lockKey}`);
    } else {
      logger.warn(`[DistributedLock] Lock not found (already expired?): ${lockKey}`);
    }

    return released;
  } catch (err) {
    logger.error(`[DistributedLock] Error releasing lock: ${lockKey}`, {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

/**
 * Ejecuta una función con lock distribuido
 *
 * Si no puede adquirir el lock, la función no se ejecuta.
 * El lock se libera automáticamente después de que la función termina (exit o error).
 *
 * @param lockKey - Clave única del lock
 * @param fn - Función a ejecutar con lock
 * @param options - Opciones del lock
 * @returns Resultado de la función, o null si no se pudo adquirir el lock
 */
export async function withLock<T>(
  lockKey: string,
  fn: () => Promise<T>,
  options: LockOptions = {}
): Promise<T | null> {
  const acquired = await acquireLock(lockKey, options);

  if (!acquired) {
    logger.warn(`[DistributedLock] Could not acquire lock, skipping operation: ${lockKey}`);
    return null;
  }

  try {
    const result = await fn();
    return result;
  } finally {
    // Siempre liberar el lock, incluso si la función falla
    await releaseLock(lockKey);
  }
}

/**
 * Detecta race condition intentando adquirir lock
 *
 * Si el lock ya existe, indica que hay una operación en progreso (race condition).
 *
 * @param lockKey - Clave única del lock
 * @returns true si se detectó race condition (lock ocupado), false si no
 */
export async function detectRaceCondition(lockKey: string): Promise<boolean> {
  const fullKey = `lock:${lockKey}`;

  try {
    // Verificar si el lock existe sin adquirirlo
    const exists = await redisCache.client?.exists(fullKey);

    if (exists === 1) {
      logger.warn(`[DistributedLock] Race condition detected: ${lockKey}`);
      // Record race condition for metrics
      recordRaceCondition(lockKey);
      return true;
    }

    return false;
  } catch (err) {
    logger.error(`[DistributedLock] Error detecting race condition: ${lockKey}`, {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

/**
 * Context manager para locks (similar a withLock pero con cleanup explícito)
 *
 * Retorna un objeto con métodos acquire() y release() para control manual.
 */
export class LockContext {
  private acquired: boolean = false;
  private lockKey: string;

  constructor(lockKey: string) {
    this.lockKey = lockKey;
  }

  async acquire(options?: LockOptions): Promise<boolean> {
    this.acquired = await acquireLock(this.lockKey, options);
    return this.acquired;
  }

  async release(): Promise<boolean> {
    if (!this.acquired) {
      return false;
    }
    const released = await releaseLock(this.lockKey);
    this.acquired = false;
    return released;
  }

  isLocked(): boolean {
    return this.acquired;
  }
}

/**
 * Helper: Generar lock key para device heartbeat
 */
export function getDeviceHeartbeatLockKey(deviceId: string): string {
  return `device:heartbeat:${deviceId}`;
}

/**
 * Helper: Generar lock key para device registration
 */
export function getDeviceRegistrationLockKey(deviceId: string): string {
  return `device:registration:${deviceId}`;
}

/**
 * Helper: Generar lock key para storage mode change
 */
export function getStorageModeLockKey(deviceId: string): string {
  return `device:storage-mode:${deviceId}`;
}
