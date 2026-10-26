/**
 * ByeBut Backend — Redis Cache Service
 *
 * Servicio de caché genérico usando la instancia Redis configurada en REDIS_URL.
 * Diseñado principalmente para aliviar la carga de consultas aggregadas
 * en los endpoints de Enterprise Metrics / ESG.
 *
 * Características:
 *   - Singleton: reutiliza la conexión Redis del proceso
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

import { createClient, RedisClientType } from 'redis';
import { logger } from './logger.js';
import { registerRedisCloser } from './redisLifecycle.js';

const KEY_PREFIX = 'byebut:cache:';

class RedisCache {
  private client: RedisClientType | null = null;
  private connected = false;
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.initPromise = this.initialize();
  }

  private async initialize(): Promise<void> {
    const redisUrl = process.env.REDIS_URL;

    if (!redisUrl || redisUrl.trim() === '') {
      if (process.env.NODE_ENV === 'production') {
        logger.error(
          '[RedisCache] REDIS_URL requerido en producción pero no está configurado. El caché está deshabilitado; las queries irán directo a DB con performance degradada.'
        );
        // No throw error para degradación elegante, pero log como error
      } else {
        logger.info(
          '[RedisCache] REDIS_URL no configurada. El caché está deshabilitado; las queries van directo a DB.'
        );
      }
      return;
    }

    try {
      logger.info('[RedisCache] Inicializando conexión Redis...');

      // Validate URL before creating client
      if (!redisUrl.startsWith('redis://') && !redisUrl.startsWith('rediss://')) {
        logger.warn(
          '[RedisCache] REDIS_URL tiene formato inválido. Debe empezar con redis:// o rediss://'
        );
        return;
      }

      this.client = createClient({
        url: redisUrl,
        socket: {
          reconnectStrategy: (retries: number) => {
            if (retries > 5) {
              logger.warn(
                '[RedisCache] Máximo de intentos de reconexión alcanzado. Deshabilitando caché.'
              );
              return new Error('Redis max retries reached');
            }
            return retries * 100;
          },
        },
      }) as RedisClientType;

      this.client.on('error', (err: Error) => {
        logger.warn('[RedisCache] Error de conexión Redis:', { error: err.message });
        this.connected = false;
      });

      this.client.on('ready', () => {
        logger.info('[RedisCache] ✅ Redis conectado — caché de métricas activo.');
        this.connected = true;
      });

      this.client.on('end', () => {
        this.connected = false;
      });

      await this.client.connect();
      this.connected = true;
    } catch (err) {
      logger.warn('[RedisCache] No se pudo conectar a Redis. El caché está deshabilitado.', {
        error: err instanceof Error ? err.message : String(err),
      });
      this.client = null;
      this.connected = false;
    }
  }

  /**
   * Espera a que la inicialización termine antes de operar.
   * Evita race conditions al primer arranque.
   */
  private async ready(): Promise<boolean> {
    if (this.initPromise) {
      await this.initPromise;
    }
    return this.connected && this.client !== null;
  }

  /**
   * Obtiene un valor del caché.
   * Retorna null si la clave no existe o si Redis no está disponible.
   */
  async get<T>(key: string): Promise<T | null> {
    if (!(await this.ready())) return null;

    try {
      const raw = await this.client!.get(`${KEY_PREFIX}${key}`);
      if (!raw) return null;

      // Ensure raw is a string before parsing
      if (typeof raw !== 'string') return null;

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
    if (!(await this.ready())) return;

    try {
      await this.client!.set(`${KEY_PREFIX}${key}`, JSON.stringify(value), { EX: ttlSeconds });
    } catch (err) {
      logger.warn(`[RedisCache] Error al escribir clave "${key}":`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * Invalida todas las claves que coincidan con el patrón (glob).
   * Ejemplo: invalidate('enterprise:org123:*')
   */
  async invalidate(pattern: string): Promise<void> {
    if (!(await this.ready())) return;

    try {
      const keys = await this.client!.keys(`${KEY_PREFIX}${pattern}`);
      if (keys.length > 0) {
        await this.client!.del(keys);
        logger.info(`[RedisCache] Invalidadas ${keys.length} claves con patrón "${pattern}"`);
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
    if (!(await this.ready())) {
      if (process.env.NODE_ENV === 'production') {
        logger.warn('[RedisCache] Verificación de salud falló: Redis no conectado en producción');
      }
      return false;
    }
    try {
      const pong = await this.client!.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }

  /**
   * Cierra la conexión Redis (para graceful shutdown).
   */
  async close(): Promise<void> {
    const client = this.client;
    this.client = null;
    this.connected = false;

    if (!client) return;

    try {
      await client.quit();
      logger.info('[RedisCache] Conexión Redis cerrada.');
    } catch (err) {
      logger.warn('[RedisCache] Error al cerrar conexión Redis:', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

// Singleton exportado para uso en toda la aplicación
export const redisCache = new RedisCache();
registerRedisCloser('services-redis-cache', () => redisCache.close());

// ============================================================================
// DEVICE HEARTBEAT CACHE (P0 - Core Backend)
// ============================================================================

/**
 * Guarda heartbeat de dispositivo en Redis con TTL de 5 minutos.
 * Key pattern: `heartbeat:{device_id}`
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

/**
 * Obtiene todos los heartbeats activos (útil para sincronización a Postgres).
 * NOTA: Usar con cuidado, puede ser costoso si hay muchos dispositivos.
 */
export async function getAllActiveHeartbeats(): Promise<
  Array<{
    device_id: string;
    user_id: string;
    timestamp: string;
    status: string;
    battery_level?: number;
    metadata?: Record<string, any>;
  }>
> {
  if (!(await redisCache['ready']())) {
    return [];
  }

  try {
    const client = redisCache['client'];
    if (!client) return [];

    const keys: string[] = [];
    for await (const key of client.scanIterator({
      MATCH: 'byebut:cache:heartbeat:*',
      COUNT: 100,
    })) {
      keys.push(String(key));
    }

    if (keys.length === 0) {
      return [];
    }

    const rawValues = await client.mGet(keys);

    return rawValues
      .filter((raw): raw is string => typeof raw === 'string' && raw.length > 0)
      .map(
        (
          raw
        ): {
          device_id: string;
          user_id: string;
          timestamp: string;
          status: string;
          battery_level?: number;
          metadata?: Record<string, any>;
        } | null => {
          try {
            return JSON.parse(raw) as {
              device_id: string;
              user_id: string;
              timestamp: string;
              status: string;
              battery_level?: number;
              metadata?: Record<string, any>;
            };
          } catch {
            return null;
          }
        }
      )
      .filter((value): value is NonNullable<typeof value> => value !== null);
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
