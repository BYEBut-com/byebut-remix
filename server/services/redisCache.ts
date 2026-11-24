/**
 * ByeBut Backend — Redis Cache Service
 *
 * Servicio de caché genérico que delega en el cliente Redis canónico
 * (ioredis) de `../lib/redis.js`. UN solo cliente/conexión por proceso.
 *
 * Características:
 *   - Singleton: reutiliza la conexión Redis del proceso (lib/redis)
 *   - Degradación elegante: si Redis no está disponible, get() retorna null
 *     y set() es no-op. Las queries van directo a la base de datos.
 *   - Prefijo de claves: `byebut:cache:` para evitar colisiones con rate-limit (`rl:`)
 *   - TTL configurable por llamada (en segundos)
 *
 * Uso:
 *   import { redisCache } from './redisCache.js';
 *
 *   const cached = await redisCache.get<MyType>('key');
 *   if (cached) return cached;
 *   const fresh = await fetchFromDB();
 *   await redisCache.set('key', fresh, 300); // TTL 5 minutos
 */

import type Redis from 'ioredis';
import { getRedisClient } from '../lib/redis.js';
import { logger } from './logger.js';

const KEY_PREFIX = 'byebut:cache:';

class RedisCache {
  /**
   * Cliente Redis subyacente (ioredis, singleton de lib/redis).
   * Expuesto para consumidores que necesitan comandos crudos
   * (distributedLock, getAllActiveHeartbeats).
   */
  get client(): Redis | null {
    return getRedisClient();
  }

  /**
   * Verifica si el cliente canónico está disponible.
   */
  private ready(): boolean {
    return getRedisClient() !== null;
  }

  /**
   * Obtiene un valor del caché.
   * Retorna null si la clave no existe o si Redis no está disponible.
   */
  async get<T>(key: string): Promise<T | null> {
    const client = this.client;
    if (!client) return null;

    try {
      const raw = await client.get(`${KEY_PREFIX}${key}`);
      if (!raw || typeof raw !== 'string') return null;

      return JSON.parse(raw) as T;
    } catch (err) {
      logger.warn(`[RedisCache] Error al leer clave "${key}":`, {
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  }

  /**
   * Guarda un valor en el caché con TTL en segundos.
   * No-op si Redis no está disponible.
   */
  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const client = this.client;
    if (!client) return;

    try {
      await client.setex(`${KEY_PREFIX}${key}`, ttlSeconds, JSON.stringify(value));
    } catch (err) {
      logger.warn(`[RedisCache] Error al escribir clave "${key}":`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * Invalida todas las claves que coincidan con el patrón (glob).
   * Usa SCAN (no KEYS) para no bloquear Redis en datasets grandes.
   * Ejemplo: invalidate('enterprise:org123:*')
   */
  async invalidate(pattern: string): Promise<void> {
    const client = this.client;
    if (!client) return;

    try {
      const fullPattern = `${KEY_PREFIX}${pattern}`;
      const stream = client.scanStream({ match: fullPattern, count: 100 });
      let deleted = 0;

      await new Promise<void>((resolve, reject) => {
        stream.on('data', async (keys: string[]) => {
          if (keys.length > 0) {
            deleted += await client.del(...keys);
          }
        });
        stream.on('end', () => resolve());
        stream.on('error', (err: Error) => reject(err));
      });

      if (deleted > 0) {
        logger.info(`[RedisCache] Invalidadas ${deleted} claves con patrón "${pattern}"`);
      }
    } catch (err) {
      logger.warn(`[RedisCache] Error al invalidar patrón "${pattern}":`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * Verifica si Redis está activo y conectado.
   */
  async isHealthy(): Promise<boolean> {
    const client = this.client;
    if (!client) {
      if (process.env.NODE_ENV === 'production') {
        logger.warn('[RedisCache] Verificación de salud falló: Redis no conectado en producción');
      }
      return false;
    }
    try {
      const pong = await client.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }

  /**
   * Cierra la conexión Redis.
   * NO-OP: el cliente es el singleton compartido de lib/redis, cuya
   * conexión se cierra vía `closeRedis()` / registerRedisCloser('lib-redis').
   * Se mantiene la firma por compatibilidad con consumidores existentes.
   */
  async close(): Promise<void> {
    // Intencionalmente no cierra el cliente compartido.
  }
}

// Singleton exportado para uso en toda la aplicación
export const redisCache = new RedisCache();

// ============================================================================
// DEVICE HEARTBEAT CACHE (P0 - Core Backend)
// ============================================================================

/**
 * Guarda heartbeat de dispositivo en Redis con TTL de 5 minutos.
 * Key pattern: `heartbeat:{device_id}` (prefijada a `byebut:cache:`)
 *
 * Data structure:
 * {
 *   device_id: string,
 *   user_id: string,
 *   timestamp: ISO string,
 *   status?: string,
 *   battery_level?: number,
 *   metadata?: Record<string, any>
 * }
 */
export async function setHeartbeat(
  device_id: string,
  data: {
    user_id: string;
    status?: string;
    battery_level?: number;
    metadata?: Record<string, any>;
  }
): Promise<void> {
  const heartbeatData = {
    device_id,
    user_id: data.user_id,
    timestamp: new Date().toISOString(),
    status: data.status || 'online',
    ...(data.battery_level !== undefined && { battery_level: data.battery_level }),
    ...(data.metadata && { metadata: data.metadata }),
  };

  // TTL: 5 minutos (después de esto, se considera offline)
  const TTL_SECONDS = 5 * 60;

  await redisCache.set(`heartbeat:${device_id}`, heartbeatData, TTL_SECONDS);
}

/**
 * Obtiene el último heartbeat de un dispositivo desde Redis.
 * Retorna null si no existe o ya expiró (>5 min sin heartbeat).
 */
export async function getHeartbeat(device_id: string): Promise<{
  device_id: string;
  user_id: string;
  timestamp: string;
  status: string;
  battery_level?: number;
  metadata?: Record<string, any>;
} | null> {
  return await redisCache.get<{
    device_id: string;
    user_id: string;
    timestamp: string;
    status: string;
    battery_level?: number;
    metadata?: Record<string, any>;
  }>(`heartbeat:${device_id}`);
}

/**
 * Elimina el heartbeat de un dispositivo de Redis (cuando se desregistra).
 */
export async function deleteHeartbeat(device_id: string): Promise<void> {
  await redisCache.invalidate(`heartbeat:${device_id}`);
}

interface HeartbeatRecord {
  device_id: string;
  user_id: string;
  timestamp: string;
  status: string;
  battery_level?: number;
  metadata?: Record<string, any>;
}

/**
 * Obtiene todos los heartbeats activos (útil para sincronización a Postgres).
 * NOTA: Usar con cuidado, puede ser costoso si hay muchos dispositivos.
 */
export async function getAllActiveHeartbeats(): Promise<HeartbeatRecord[]> {
  const client = redisCache.client;
  if (!client) {
    return [];
  }

  try {
    // SCAN iterativo (no KEYS) para no bloquear Redis
    const keys: string[] = [];
    let cursor = '0';
    const pattern = `${KEY_PREFIX}heartbeat:*`;

    do {
      const [nextCursor, batch] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      keys.push(...batch);
    } while (cursor !== '0');

    if (keys.length === 0) {
      return [];
    }

    const rawValues = await client.mget(...keys);

    return rawValues
      .filter((raw): raw is string => typeof raw === 'string' && raw.length > 0)
      .map((raw): HeartbeatRecord | null => {
        try {
          return JSON.parse(raw) as HeartbeatRecord;
        } catch {
          return null;
        }
      })
      .filter((value): value is HeartbeatRecord => value !== null);
  } catch (err) {
    logger.warn('[RedisCache] Error al obtener heartbeats activos:', {
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}

// ============================================================================
// DEVICE LIST CACHE (Quick Win #2 - Performance)
// ============================================================================

/**
 * Cache key pattern for device list: `devices:{userId}:{hash(filters)}`
 * Filters hash ensures different filter combinations get different cache entries
 */
function getDeviceListCacheKey(
  userId: string,
  filters: { status?: string; device_type?: string }
): string {
  const filterString = JSON.stringify(filters);
  // Simple hash of filter string
  let hash = 0;
  for (let i = 0; i < filterString.length; i++) {
    const char = filterString.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return `devices:${userId}:${Math.abs(hash)}`;
}

/**
 * Cache device list for a user with given filters
 * TTL: 60 seconds (1 minute) - balances freshness with performance
 */
export async function cacheDeviceList(
  userId: string,
  devices: any[],
  filters: { status?: string; device_type?: string }
): Promise<void> {
  const cacheKey = getDeviceListCacheKey(userId, filters);
  const TTL_SECONDS = 60; // 1 minute
  await redisCache.set(cacheKey, devices, TTL_SECONDS);
}

/**
 * Get cached device list for a user with given filters
 * Returns null if not cached or Redis unavailable
 */
export async function getCachedDeviceList(
  userId: string,
  filters: { status?: string; device_type?: string }
): Promise<any[] | null> {
  const cacheKey = getDeviceListCacheKey(userId, filters);
  return await redisCache.get<any[]>(cacheKey);
}

/**
 * Invalidate all device list caches for a user
 * Call this when a device is registered, updated, or deleted
 */
export async function invalidateDeviceListCache(userId: string): Promise<void> {
  await redisCache.invalidate(`devices:${userId}:*`);
}

// ============================================================================
// DASHBOARD METRICS CACHE (Quick Win P1-3 - Performance)
// ============================================================================

/**
 * Cache key pattern for dashboard metrics: `dashboard:metrics:{userId}:{metricType}`
 * TTL: 5 minutes for dashboard metrics (balance freshness vs performance)
 */
export async function cacheDashboardMetrics(
  userId: string,
  metricType: string,
  metrics: Record<string, unknown>
): Promise<void> {
  const cacheKey = `dashboard:metrics:${userId}:${metricType}`;
  const TTL_SECONDS = 300; // 5 minutes
  await redisCache.set(cacheKey, metrics, TTL_SECONDS);
}

/**
 * Get cached dashboard metrics
 */
export async function getCachedDashboardMetrics(
  userId: string,
  metricType: string
): Promise<Record<string, unknown> | null> {
  const cacheKey = `dashboard:metrics:${userId}:${metricType}`;
  return await redisCache.get<Record<string, unknown>>(cacheKey);
}

/**
 * Invalidate dashboard metrics for a user
 */
export async function invalidateDashboardMetrics(userId: string): Promise<void> {
  await redisCache.invalidate(`dashboard:metrics:${userId}:*`);
}

// ============================================================================
// ESG REPORT CACHE (Quick Win P1-3 - Performance)
// ============================================================================

/**
 * Cache key pattern for ESG reports: `esg:report:{orgId}:{reportType}`
 * TTL: 10 minutes for ESG reports (they don't change frequently)
 */
export async function cacheEsgReport(
  orgId: string,
  reportType: string,
  report: Record<string, unknown>
): Promise<void> {
  const cacheKey = `esg:report:${orgId}:${reportType}`;
  const TTL_SECONDS = 600; // 10 minutes
  await redisCache.set(cacheKey, report, TTL_SECONDS);
}

/**
 * Get cached ESG report
 */
export async function getCachedEsgReport(
  orgId: string,
  reportType: string
): Promise<Record<string, unknown> | null> {
  const cacheKey = `esg:report:${orgId}:${reportType}`;
  return await redisCache.get<Record<string, unknown>>(cacheKey);
}

/**
 * Invalidate ESG reports for an organization
 */
export async function invalidateEsgReports(orgId: string): Promise<void> {
  await redisCache.invalidate(`esg:report:${orgId}:*`);
}
