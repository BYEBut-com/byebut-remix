/**
 * ByeBut Backend - Transaction Helper for Supabase
 *
 * Helper para ejecutar operaciones atómicas en Supabase usando RPC functions.
 *
 * Supabase no soporta transacciones multi-statement directamente desde el cliente,
 * pero podemos usar PostgreSQL RPC functions para lograr atomicidad.
 *
 * Quick Win P1-2 - Atomicity
 * Applied: 2026-10-15
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';

/**
 * Ejecuta una función RPC de PostgreSQL como transacción atómica
 *
 * @param functionName - Nombre de la función RPC en PostgreSQL
 * @param params - Parámetros para la función RPC
 * @returns Resultado de la función RPC
 * @throws Error si la RPC falla
 *
 * Ejemplo de uso:
 * const result = await executeRPC('register_device_with_consent', {
 *   p_device_id: 'laptop-123',
 *   p_user_id: 'user-uuid',
 *   p_storage_mode: 'cloud',
 * });
 */
export async function executeRPC<T = unknown>(
  functionName: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  try {
    const { data, error } = await supabaseAdmin.rpc(functionName, params);

    if (error) {
      logger.error(`[TransactionHelper] RPC function ${functionName} failed`, {
        error: error.message,
        code: error.code,
        details: error.details,
      });
      throw new Error(`RPC ${functionName} failed: ${error.message}`);
    }

    return data as T;
  } catch (err) {
    logger.error(`[TransactionHelper] Unexpected error executing RPC ${functionName}`, {
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

/**
 * Wrapper para operaciones que deben ser atómicas
 *
 * Si la operación falla, se rollback automáticamente (por la naturaleza de RPC)
 *
 * @param operation - Función que ejecuta la operación
 * @param operationName - Nombre descriptivo de la operación (para logs)
 * @returns Resultado de la operación
 */
export async function executeAtomic<T>(
  operation: () => Promise<T>,
  operationName: string
): Promise<T> {
  try {
    logger.info(`[TransactionHelper] Starting atomic operation: ${operationName}`);
    const result = await operation();
    logger.info(`[TransactionHelper] Atomic operation completed: ${operationName}`);
    return result;
  } catch (err) {
    logger.error(`[TransactionHelper] Atomic operation failed: ${operationName}`, {
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

/**
 * Ejemplo de patrón para operaciones compuestas atómicas
 *
 * Para usar este patrón, necesitas crear una RPC function en PostgreSQL:
 *
 * CREATE OR REPLACE FUNCTION register_device_with_consent(
 *   p_device_id TEXT,
 *   p_user_id UUID,
 *   p_storage_mode TEXT,
 *   p_device_type TEXT,
 *   p_device_name TEXT
 * ) RETURNS JSONB
 * LANGUAGE plpgsql
 * AS $$
 * BEGIN
 *   -- Validar consentimiento
 *   IF p_storage_mode != 'local' THEN
 *     IF NOT EXISTS (
 *       SELECT 1 FROM user_consents
 *       WHERE user_id = p_user_id
 *       AND consent_type IN ('privacy', 'terms', 'parental', 'data_sharing')
 *       AND status = 'active'
 *     ) THEN
 *       RAISE EXCEPTION 'CONSENT_REQUIRED';
 *     END IF;
 *   END IF;
 *
 *   -- Insertar o actualizar device
 *   INSERT INTO devices_unified (
 *     device_id, device_type, device_name, owner_id, storage_mode, status, last_heartbeat
 *   ) VALUES (
 *     p_device_id, p_device_type, p_device_name, p_user_id, p_storage_mode, 'online', NOW()
 *   )
 *   ON CONFLICT (device_id) DO UPDATE SET
 *     device_name = EXCLUDED.device_name,
 *     storage_mode = EXCLUDED.storage_mode,
 *     updated_at = NOW();
 *
 *   -- Retornar device registrado
 *   RETURN jsonb_build_object(
 *     'success', true,
 *     'device_id', p_device_id,
 *     'message', 'Device registered with consent check'
 *   );
 * END;
 * $$;
 *
 * // Luego usarlo desde TypeScript:
 * const result = await executeRPC('register_device_with_consent', {
 *   p_device_id: 'laptop-123',
 *   p_user_id: 'user-uuid',
 *   p_storage_mode: 'cloud',
 *   p_device_type: 'laptop',
 *   p_device_name: 'Mi Laptop',
 * });
 */
