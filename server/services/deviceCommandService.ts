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
 * @param type      - Tipo de comando
 * @param params    - Parámetros adicionales (dependen del tipo)
 * @param createdBy - UUID del padre que origina el comando
 */
export async function enqueueCommand(
  deviceId: string,
  type: DeviceCommandType,
  params: Record<string, unknown> = {},
  createdBy: string,
): Promise<EnqueueResult> {
  const { data, error } = await supabaseAdmin
    .from('device_commands')
    .insert({
      device_id: deviceId,
      type,
      params,
      created_by: createdBy,
      status: 'pending',
    })
    .select('id, type, params, status, created_at')
    .single();

  if (error || !data) {
    logger.error('[DeviceCommandService] Failed to enqueue command', error, { deviceId, type });
    throw new Error(`Failed to enqueue command: ${error?.message ?? 'unknown'}`);
  }

  logger.info('[DeviceCommandService] Command enqueued', {
    commandId: data.id,
    deviceId,
    type,
  });

  return {
    command: {
      id: data.id,
      type: data.type as DeviceCommandType,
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
 * Marca delivered_at = now() en los que aún no tenían timestamp de entrega,
 * pero mantiene status = 'pending' hasta recibir el ack.
 */
export async function fetchPendingCommands(deviceId: string): Promise<PendingCommand[]> {
  // Leer pendientes (incluyendo los que ya tienen delivered_at pero no ack)
  const { data, error } = await supabaseAdmin
    .from('device_commands')
    .select('id, type, params, created_at')
    .eq('device_id', deviceId)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: true });

  if (error) {
    logger.error('[DeviceCommandService] Failed to fetch pending commands', error, { deviceId });
    // No lanzar excepción: el heartbeat debe continuar aunque falle la cola
    return [];
  }

  if (!data || data.length === 0) return [];

  // Marcar delivered_at para los que aún no lo tienen (best-effort)
  const ids = data.map((r) => r.id);
  const { error: updateError } = await supabaseAdmin
    .from('device_commands')
    .update({ delivered_at: new Date().toISOString() })
    .in('id', ids)
    .is('delivered_at', null); // Solo los que no tenían timestamp previo

  if (updateError) {
    logger.warn('[DeviceCommandService] Failed to mark delivered_at', { error: updateError, deviceId });
  }

  logger.debug('[DeviceCommandService] Commands delivered to heartbeat', {
    deviceId,
    count: data.length,
    ids,
  });

  return data.map((row) => ({
    id: row.id,
    type: row.type as DeviceCommandType,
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
 * @param commandId  - UUID del comando
 * @param deviceId   - UUID del dispositivo (para verificar propiedad)
 * @param success    - true si la ejecución fue exitosa
 * @param errorMsg   - mensaje de error si success = false
 */
export async function ackCommand(
  commandId: string,
  deviceId: string,
  success: boolean,
  errorMsg?: string,
): Promise<AckResult> {
  const newStatus = success ? 'acked' : 'failed';

  const { error } = await supabaseAdmin
    .from('device_commands')
    .update({
      status: newStatus,
      acked_at: new Date().toISOString(),
      ...(errorMsg ? { error: errorMsg } : {}),
    })
    .eq('id', commandId)
    .eq('device_id', deviceId) // Garantía de que el ack viene del dispositivo correcto
    .in('status', ['pending', 'delivered']); // Solo puede ackear comandos activos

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

  return { ok: true, status: newStatus };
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
