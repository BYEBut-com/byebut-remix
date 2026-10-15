/**
 * ByeBut Backend - Heartbeat Sync Cron Job
 *
 * Sincroniza heartbeats desde Redis hacia Postgres cada minuto.
 * Implementa eventual consistency para mejorar throughput.
 *
 * Estrategia:
 * - Heartbeats escriben a Redis (fast path, no bloqueante)
 * - Este cron job lee Redis y escribe a Postgres (slow path, asíncrono)
 * - Si Postgres falla, los heartbeats siguen en Redis hasta el próximo sync
 *
 * Quick Win P1-1 - Performance Optimization
 * Applied: 2026-10-15
 */

import nodeCron from 'node-cron';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { getAllActiveHeartbeats, deleteHeartbeat } from '../services/redisCache.js';

/**
 * Sincroniza heartbeats desde Redis a Postgres
 *
 * Proceso:
 * 1. Obtiene todos los heartbeats activos de Redis
 * 2. Para cada heartbeat, actualiza devices_unified en Postgres
 * 3. Si un heartbeat expiró (>5 min sin update), marca device como offline
 * 4. Log estadísticas del sync
 */
async function syncHeartbeatsToPostgres(): Promise<void> {
  const startTime = Date.now();
  let syncedCount = 0;
  let offlineCount = 0;
  let errorCount = 0;

  try {
    logger.info('[HeartbeatSync] Starting heartbeat sync from Redis to Postgres');

    // Obtener todos los heartbeats activos de Redis
    const heartbeats = await getAllActiveHeartbeats();

    if (heartbeats.length === 0) {
      logger.info('[HeartbeatSync] No active heartbeats to sync');
      return;
    }

    logger.info(`[HeartbeatSync] Found ${heartbeats.length} active heartbeats`);

    // Procesar cada heartbeat
    for (const heartbeat of heartbeats) {
      try {
        const { device_id, user_id, timestamp, status, battery_level, metadata } = heartbeat;

        // Actualizar Postgres
        const { error: updateError } = await supabaseAdmin
          .from('devices_unified')
          .update({
            last_heartbeat: timestamp,
            status: status || 'online',
            metadata: {
              ...(metadata || {}),
              ...(battery_level !== undefined && { battery_level }),
            },
            updated_at: new Date().toISOString(),
          })
          .eq('device_id', device_id)
          .eq('owner_id', user_id);

        if (updateError) {
          logger.warn(`[HeartbeatSync] Failed to sync heartbeat for device ${device_id}`, {
            error: updateError.message,
          });
          errorCount++;
          continue;
        }

        syncedCount++;
      } catch (err) {
        logger.warn(`[HeartbeatSync] Error processing heartbeat`, {
          error: err instanceof Error ? err.message : String(err),
        });
        errorCount++;
      }
    }

    // Marcar devices como offline si no tienen heartbeat reciente (>5 min)
    // Esto se hace consultando Redis, no Postgres
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    // NOTA: Esta lógica es opcional y puede ser costosa si hay muchos devices
    // Para MVP, la mantenemos simple: solo sync heartbeats activos

    const duration = Date.now() - startTime;
    logger.info('[HeartbeatSync] Heartbeat sync completed', {
      syncedCount,
      offlineCount,
      errorCount,
      durationMs: duration,
    });
  } catch (err) {
    logger.error('[HeartbeatSync] Unexpected error during heartbeat sync', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Marca devices como offline si no tienen heartbeat reciente
 *
 * Esta función es opcional y más costosa. Se puede habilitar si se necesita
 * detectar devices offline automáticamente.
 */
async function markOfflineDevices(): Promise<void> {
  try {
    // Buscar devices con last_heartbeat > 5 minutos
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    const { data: offlineDevices, error } = await supabaseAdmin
      .from('devices_unified')
      .select('id, device_id, owner_id, last_heartbeat, status')
      .lt('last_heartbeat', fiveMinutesAgo)
      .eq('status', 'online');

    if (error) {
      logger.warn('[HeartbeatSync] Failed to query offline devices', { error: error.message });
      return;
    }

    if (!offlineDevices || offlineDevices.length === 0) {
      return;
    }

    logger.info(`[HeartbeatSync] Marking ${offlineDevices.length} devices as offline`);

    // Marcar como offline
    for (const device of offlineDevices) {
      await supabaseAdmin
        .from('devices_unified')
        .update({ status: 'offline', updated_at: new Date().toISOString() })
        .eq('id', device.id);
    }
  } catch (err) {
    logger.warn('[HeartbeatSync] Error marking offline devices', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Inicia el cron job de sincronización de heartbeats
 *
 * Schedule: Cada minuto (* * * * *)
 */
export function startHeartbeatSyncCron(): () => void {
  // Ejecutar sync cada minuto
  const cronJob = nodeCron.schedule('* * * * *', async () => {
    await syncHeartbeatsToPostgres();
    // Opcional: marcar devices offline (comentado por ahora)
    // await markOfflineDevices();
  });

  logger.info('[HeartbeatSync] Cron job started - syncing heartbeats every minute');

  // Ejecutar sync inmediatamente al inicio
  syncHeartbeatsToPostgres().catch((err) => {
    logger.error('[HeartbeatSync] Initial sync failed', { error: err });
  });

  // Retornar función para detener el cron job (útil para testing/shutdown)
  return () => {
    cronJob.stop();
    logger.info('[HeartbeatSync] Cron job stopped');
  };
}

/**
 * Detiene el cron job de sincronización de heartbeats
 */
export function stopHeartbeatSyncCron(): void {
  // nodeCron no tiene un método stop() directo, pero podemos mantener
  // una referencia al job si es necesario
  logger.info('[HeartbeatSync] Cron job stop requested');
}
