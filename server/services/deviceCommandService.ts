/**
 * ByeBut Backend – Device Command Service
 *
 * Cola at-least-once de comandos padre → agente.
 *
 * Ciclo de vida de un comando:
 *   pending → delivered (heartbeat lo recoge) → acked / failed (agente confirma)
 *
 * Si el agente no envía ack, el comando permanece en 'pending' y se
 * reenvía en el siguiente heartbeat hasta que expires_at sea alcanzado.
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import type { DeviceCommandType, PendingCommand } from '../types/deviceAgent.js';

// ---------------------------------------------------------------------------
// Tipos internos
// ---------------------------------------------------------------------------

export interface EnqueueResult {
  command: PendingCommand;
}

export interface AckResult {
  ok: boolean;
  status: 'acked' | 'failed';
}

// ---------------------------------------------------------------------------
// Encolar un nuevo comando
// ---------------------------------------------------------------------------

/**
 * Inserta un comando en la cola para el dispositivo indicado.
 *
 * @param deviceId  - UUID del dispositivo destino
 * @param command   - Tipo de comando (reboot, shutdown, lock, etc.)
 * @param params    - Parámetros adicionales (dependen del tipo)
 * @param createdBy - UUID del padre que origina el comando
 */
export async function enqueueCommand(
  deviceId: string,
  command: DeviceCommandType,
  params: Record<string, unknown> = {},
  createdBy: string,
  opts: { ttl_seconds?: number; idempotency_key?: string } = {}
): Promise<EnqueueResult> {
  const { data, error } = await supabaseAdmin
    .from('device_commands')
    .insert({
      device_id: deviceId,
      command,
      params,
      user_id: createdBy,
      status: 'pending',
      ...(opts.ttl_seconds ? { ttl_seconds: opts.ttl_seconds } : {}),
      ...(opts.idempotency_key ? { idempotency_key: opts.idempotency_key } : {}),
    })
    .select('id, command, params, status, created_at')
    .single();

  if (error || !data) {
    logger.error('[DeviceCommandService] Failed to enqueue command', error, { deviceId, command });
    throw new Error(`Failed to enqueue command: ${error?.message ?? 'unknown'}`);
  }

  logger.info('[DeviceCommandService] Command enqueued', {
    commandId: data.id,
    deviceId,
    command,
  });

  return {
    command: {
      id: data.id,
      command: data.command as DeviceCommandType,
      params: (data.params ?? {}) as Record<string, unknown>,
      created_at: data.created_at,
    },
  };
}

// ---------------------------------------------------------------------------
// Obtener comandos pendientes (llamado por el heartbeat)
// ---------------------------------------------------------------------------

/**
 * Devuelve todos los comandos pendientes para el dispositivo, ordenados por
 * created_at ASC (el más antiguo primero).
 *
 * Calcula expiración basada en created_at + ttl_seconds.
 * Usa executed_at como timestamp de delivery.
 */
export async function fetchPendingCommands(deviceId: string): Promise<PendingCommand[]> {
  const now = new Date();

  // Leer comandos pendientes que aún no han expirado
  // expires_at = created_at + ttl_seconds (convertir ttl_seconds a milisegundos)
  const { data, error } = await supabaseAdmin
    .from('device_commands')
    .select('id, command, params, created_at, ttl_seconds, created_at')
    .eq('device_id', deviceId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  if (error) {
    logger.error('[DeviceCommandService] Failed to fetch pending commands', error, { deviceId });
    // No lanzar excepción: el heartbeat debe continuar aunque falle la cola
    return [];
  }

  if (!data || data.length === 0) return [];

  // Filtrar comandos que aún no han expirado
  const validCommands = data.filter((cmd) => {
    const createdAt = new Date(cmd.created_at);
    const ttlMs = (cmd.ttl_seconds ?? 60) * 1000;
    const expiresAt = new Date(createdAt.getTime() + ttlMs);
    return expiresAt > now;
  });

  if (validCommands.length === 0) return [];

  // Marcar executed_at para los que aún no lo tienen (best-effort)
  // Esto indica cuándo el device recibió el comando en el heartbeat
  const ids = validCommands.map((r) => r.id);
  const { error: updateError } = await supabaseAdmin
    .from('device_commands')
    .update({ executed_at: now.toISOString() })
    .in('id', ids)
    .is('executed_at', null); // Solo los que no tenían timestamp previo

  if (updateError) {
    logger.warn('[DeviceCommandService] Failed to mark executed_at', {
      error: updateError,
      deviceId,
    });
  }

  logger.debug('[DeviceCommandService] Commands delivered to heartbeat', {
    deviceId,
    count: validCommands.length,
    ids,
  });

  return validCommands.map((row) => ({
    id: row.id,
    command: row.command as DeviceCommandType,
    params: (row.params ?? {}) as Record<string, unknown>,
    created_at: row.created_at,
  }));
}

// ---------------------------------------------------------------------------
// Reconocer ejecución de un comando (ack)
// ---------------------------------------------------------------------------

/**
 * El agente confirma que ejecutó el comando.
 *
 * @param commandId  - ID del comando
 * @param deviceId   - UUID del dispositivo (para verificar propiedad)
 * @param success    - true si la ejecución fue exitosa
 * @param errorMsg   - mensaje de error si success = false
 */
export async function ackCommand(
  commandId: string,
  deviceId: string,
  success: boolean,
  errorMsg?: string
): Promise<AckResult> {
  const newStatus = success ? 'completed' : 'failed';

  const { error } = await supabaseAdmin
    .from('device_commands')
    .update({
      status: newStatus,
      executed_at: new Date().toISOString(),
      ...(errorMsg ? { error_message: errorMsg } : {}),
    })
    .eq('id', commandId)
    .eq('device_id', deviceId) // Garantía de que el ack viene del dispositivo correcto
    .in('status', ['pending', 'sent', 'acked']); // Estados desde los que se puede completar

  if (error) {
    logger.error('[DeviceCommandService] Failed to ack command', error, { commandId, deviceId });
    throw new Error(`Failed to ack command: ${error.message}`);
  }

  logger.info('[DeviceCommandService] Command acked', {
    commandId,
    deviceId,
    status: newStatus,
    error: errorMsg,
  });

  return { ok: true, status: newStatus === 'completed' ? 'acked' : 'failed' };
}

// ---------------------------------------------------------------------------
// Utilidad: cancelar todos los comandos pendientes de un dispositivo
// (por ejemplo, cuando el padre pausa/elimina el dispositivo)
// ---------------------------------------------------------------------------

export async function cancelPendingCommands(deviceId: string): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('device_commands')
    .update({ status: 'expired' })
    .eq('device_id', deviceId)
    .eq('status', 'pending')
    .select('id');

  if (error) {
    logger.warn('[DeviceCommandService] Failed to cancel pending commands', { error, deviceId });
    return 0;
  }

  const count = data?.length ?? 0;
  if (count > 0) {
    logger.info('[DeviceCommandService] Cancelled pending commands', { deviceId, count });
  }
  return count;
}
