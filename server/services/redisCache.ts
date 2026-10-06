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

    if (!redisUrl) {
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
