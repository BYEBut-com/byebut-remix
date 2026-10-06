/**
 * Utility to resolve the unified PK (id: UUID) from device_id (TEXT)
 *
 * Purpose: Translate user-facing device_id (TEXT) to internal database id (UUID)
 * for FK lookups and record access.
 *
 * Pattern: devices_unified has TWO identifiers:
 *   - id (UUID): Primary Key, auto-generated, for FK references
 *   - device_id (TEXT, UNIQUE): User/client-facing identifier
 *
 * This function queries the DB to find the UUID when only device_id is known.
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';

/**
 * Resolve device_id (TEXT) to id (UUID)
 *
 * @param deviceId - The client-provided device identifier (TEXT)
 * @param userId - The owner user ID (optional, for RLS context)
 * @returns The UUID primary key, or null if not found
 * @throws If database query fails
 *
 * @example
 * const deviceIdText = "laptop-abc123";
 * const deviceUuid = await resolveUnifiedPk(deviceIdText, "user-123");
 * // Returns: "550e8400-e29b-41d4-a716-446655440000"
 */
export async function resolveUnifiedPk(deviceId: string, userId?: string): Promise<string | null> {
  if (!deviceId || typeof deviceId !== 'string') {
    logger.warn('[resolveUnifiedPk] Invalid device_id parameter', {
      deviceId,
      type: typeof deviceId,
    });
    return null;
  }

  try {
    const query = supabaseAdmin.from('devices_unified').select('id').eq('device_id', deviceId);

    // Add user filter if provided (for extra safety)
    if (userId) {
      query.eq('owner_id', userId);
    }

    const { data, error } = await query.single();

    if (error) {
      if ((error as any).code === 'PGRST116') {
        // No rows found — not an error, just return null
        logger.debug('[resolveUnifiedPk] Device not found', {
          device_id: deviceId,
          user_id: userId,
        });
        return null;
      }
      logger.error('[resolveUnifiedPk] Query failed', error, {
        device_id: deviceId,
        user_id: userId,
      });
      throw new Error(`Failed to resolve unified PK: ${(error as any).message}`);
    }

    if (!data || !data.id) {
      logger.warn('[resolveUnifiedPk] Device found but no id returned', {
        device_id: deviceId,
        user_id: userId,
      });
      return null;
    }

    logger.debug('[resolveUnifiedPk] Resolved device_id to id', {
      device_id: deviceId,
      id: data.id,
    });
    return data.id;
  } catch (err) {
    logger.error('[resolveUnifiedPk] Unexpected error', err, {
      device_id: deviceId,
      user_id: userId,
    });
    throw err;
  }
}

/**
 * Resolve multiple device_ids to their UUIDs (batch operation)
 *
 * @param deviceIds - Array of client-provided identifiers
 * @param userId - The owner user ID (optional, for RLS context)
 * @returns Object mapping device_id → id (UUID), or null if not found
 *
 * @example
 * const mapping = await resolveUnifiedPkBatch(["laptop-abc", "phone-xyz"], "user-123");
 * // Returns: { "laptop-abc": "550e8400...", "phone-xyz": "6ba7b810..." }
 */
export async function resolveUnifiedPkBatch(
  deviceIds: string[],
  userId?: string
): Promise<Record<string, string>> {
  if (!Array.isArray(deviceIds) || deviceIds.length === 0) {
    logger.warn('[resolveUnifiedPkBatch] No device IDs provided', { count: deviceIds?.length });
    return {};
  }

  try {
    const query = supabaseAdmin
      .from('devices_unified')
      .select('id, device_id')
      .in('device_id', deviceIds);

    if (userId) {
      query.eq('owner_id', userId);
    }

    const { data, error } = await query;

    if (error) {
      logger.error('[resolveUnifiedPkBatch] Query failed', error, {
        device_ids: deviceIds.slice(0, 3),
        user_id: userId,
      });
      throw new Error(`Failed to resolve unified PKs: ${(error as any).message}`);
    }

    const result: Record<string, string> = {};
    if (data && Array.isArray(data)) {
      for (const row of data) {
        if (row.device_id && row.id) {
          result[row.device_id] = row.id;
        }
      }
    }

    logger.debug('[resolveUnifiedPkBatch] Resolved device_ids to ids', {
      count: Object.keys(result).length,
    });
    return result;
  } catch (err) {
    logger.error('[resolveUnifiedPkBatch] Unexpected error', err, {
      device_ids_count: deviceIds.length,
    });
    throw err;
  }
}
