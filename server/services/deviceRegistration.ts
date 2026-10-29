/**
 * ByeBut Backend - Device Registration Service
 *
 * Handles device registration, ownership validation, and upsert logic.
 * Uses supabaseAdmin (service_role) to bypass RLS for insert/update operations.
 *
 * Quick Win P1-2: Added atomic transaction support via RPC functions
 */

import { supabaseAdmin } from './supabaseClient.js';
import type { DeviceRegistrationInput, DeviceRecord } from '../schemas/device.js';
import { hasRemoteStorageConsent } from './storageConsent.js';
import { executeRPC } from './transactionHelper.js';

/**
 * Custom error for device registration failures
 */
export class DeviceRegistrationError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'DeviceRegistrationError';
  }
}

/**
 * Register or update a device (upsert behavior)
 *
 * @param input - Device registration data (validated by Zod)
 * @param authenticatedUserId - User ID from JWT token (req.user.id)
 * @returns DeviceRecord with complete device data
 * @throws DeviceRegistrationError for validation failures
 */
export async function registerDevice(
  input: DeviceRegistrationInput,
  authenticatedUserId: string
): Promise<DeviceRecord> {
  const ownerId = input.owner_user_id || authenticatedUserId;

  // Validate ownership: owner_user_id (if provided) must match authenticated user
  if (input.owner_user_id && input.owner_user_id !== authenticatedUserId) {
    throw new DeviceRegistrationError('FORBIDDEN', 'Cannot register device for another user', 403);
  }

  const storageMode = input.storage_mode || 'cloud';
  if (storageMode !== 'local' && !(await hasRemoteStorageConsent(authenticatedUserId))) {
    throw new DeviceRegistrationError(
      'CONSENT_REQUIRED',
      'Active privacy, terms, parental, and data-sharing consent is required for cloud or hybrid storage',
      409
    );
  }

  const deviceData = {
    device_id: input.device_id,
    device_type: input.device_type,
    device_name: input.device_name || `${input.device_type}-${input.device_id.slice(0, 8)}`,
    owner_id: ownerId,
    child_profile_id: input.child_profile_id || null,
    organization_id: input.organization_id || null,
    storage_mode: storageMode,
    metadata: input.metadata || {},
    agent_version: input.agent_version || null,
    os_info: input.os_info || null,
    hardware_info: input.hardware_info || null,
    status: 'online' as const,
    last_heartbeat: new Date().toISOString(),
  };

  const insertResult = await supabaseAdmin
    .from('devices_unified')
    .upsert(deviceData, {
      onConflict: 'device_id',
      ignoreDuplicates: true,
    })
    .select()
    .maybeSingle();

  let { data, error } = insertResult;

  if (!error && !data) {
    const updateResult = await supabaseAdmin
      .from('devices_unified')
      .update({
        device_type: deviceData.device_type,
        device_name: deviceData.device_name,
        child_profile_id: deviceData.child_profile_id,
        organization_id: deviceData.organization_id,
        storage_mode: deviceData.storage_mode,
        metadata: deviceData.metadata,
        agent_version: deviceData.agent_version,
        os_info: deviceData.os_info,
        hardware_info: deviceData.hardware_info,
        status: deviceData.status,
        last_heartbeat: deviceData.last_heartbeat,
      })
      .eq('device_id', input.device_id)
      .eq('owner_id', ownerId)
      .select()
      .maybeSingle();

    data = updateResult.data;
    error = updateResult.error;

    if (!error && !data) {
      throw new DeviceRegistrationError(
        'DEVICE_OWNERSHIP_CONFLICT',
        'Device ID is already registered to another user',
        409
      );
    }
  }

  if (error) {
    console.error('[Device Registration] Supabase error:', JSON.stringify(error, null, 2));
    console.error('[Device Registration] Error code:', error.code);
    console.error('[Device Registration] Error message:', error.message);
    console.error('[Device Registration] Error details:', error.details);
    console.error('[Device Registration] Error hint:', error.hint);

    // Handle specific Postgres errors
    if (error.code === '23505') {
      // Unique violation
      throw new DeviceRegistrationError(
        'DEVICE_OWNERSHIP_CONFLICT',
        'Device ID already exists',
        409
      );
    }

    if (error.code === '23503') {
      // Foreign key violation
      throw new DeviceRegistrationError('INVALID_OWNER', 'Owner user does not exist', 400);
    }

    if (error.code === '23514') {
      // Check constraint violation
      throw new DeviceRegistrationError(
        'INVALID_INPUT',
        error.message || 'Input validation failed',
        400
      );
    }

    throw new DeviceRegistrationError(
      'DATABASE_ERROR',
      `Failed to register device: ${error.message} (code: ${error.code})`,
      500
    );
  }

  if (!data) {
    throw new DeviceRegistrationError(
      'DATABASE_ERROR',
      'No data returned from device registration',
      500
    );
  }

  // Return device record
  return {
    id: data.id,
    device_id: data.device_id,
    device_type: data.device_type,
    device_name: data.device_name,
    owner_id: data.owner_id,
    child_profile_id: data.child_profile_id,
    organization_id: data.organization_id,
    storage_mode: data.storage_mode,
    status: data.status,
    last_heartbeat: data.last_heartbeat,
    last_ip_address: data.last_ip_address,
    metadata: data.metadata || {},
    agent_version: data.agent_version,
    os_info: data.os_info,
    hardware_info: data.hardware_info,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

/**
 * Register or update a device using atomic transaction (RPC function)
 *
 * Esta versión usa una función RPC de PostgreSQL que garantiza atomicidad:
 * - Validación de consentimiento
 * - Upsert de device
 * - Todo en una sola transacción atómica
 *
 * @param input - Device registration data (validated by Zod)
 * @param authenticatedUserId - User ID from JWT token (req.user.id)
 * @returns DeviceRecord with complete device data
 * @throws DeviceRegistrationError for validation failures
 *
 * Quick Win P1-2: Atomic transaction support
 */
export async function registerDeviceAtomic(
  input: DeviceRegistrationInput,
  authenticatedUserId: string
): Promise<DeviceRecord> {
  const ownerId = input.owner_user_id || authenticatedUserId;

  // Validate ownership: owner_user_id (if provided) must match authenticated user
  if (input.owner_user_id && input.owner_user_id !== authenticatedUserId) {
    throw new DeviceRegistrationError('FORBIDDEN', 'Cannot register device for another user', 403);
  }

  try {
    // Execute atomic RPC function
    const result = await executeRPC<{
      success: boolean;
      device_id: string;
      device_uuid: string;
      storage_mode: string;
      consent_required: boolean;
      consent_check_passed: boolean;
      message: string;
      error?: string;
      error_code?: string;
    }>('register_device_with_consent', {
      p_device_id: input.device_id,
      p_user_id: ownerId,
      p_storage_mode: input.storage_mode || 'cloud',
      p_device_type: input.device_type,
      p_device_name: input.device_name || null,
      p_child_profile_id: input.child_profile_id || null,
      p_organization_id: input.organization_id || null,
      p_metadata: input.metadata || {},
      p_agent_version: input.agent_version || null,
      p_os_info: input.os_info || null,
      p_hardware_info: input.hardware_info || {},
    });

    if (!result.success) {
      // Map RPC errors to DeviceRegistrationError
      if (result.error?.includes('CONSENT_REQUIRED')) {
        throw new DeviceRegistrationError(
          'CONSENT_REQUIRED',
          'Active consent is required for cloud or hybrid storage',
          409
        );
      }

      if (result.error?.includes('FORBIDDEN')) {
        throw new DeviceRegistrationError('FORBIDDEN', result.error, 403);
      }

      if (result.error?.includes('DEVICE_NOT_FOUND')) {
        throw new DeviceRegistrationError('DEVICE_NOT_FOUND', result.error, 404);
      }

      throw new DeviceRegistrationError(
        'DATABASE_ERROR',
        result.error || 'Atomic registration failed',
        500
      );
    }

    // Fetch the complete device record (RPC returns minimal data)
    const { data: device, error: fetchError } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('device_id', result.device_id)
      .single();

    if (fetchError || !device) {
      throw new DeviceRegistrationError(
        'DATABASE_ERROR',
        'Failed to fetch device after atomic registration',
        500
      );
    }

    // Return device record
    return {
      id: device.id,
      device_id: device.device_id,
      device_type: device.device_type,
      device_name: device.device_name,
      owner_id: device.owner_id,
      child_profile_id: device.child_profile_id,
      organization_id: device.organization_id,
      storage_mode: device.storage_mode,
      status: device.status,
      last_heartbeat: device.last_heartbeat,
      last_ip_address: device.last_ip_address,
      metadata: device.metadata || {},
      agent_version: device.agent_version,
      os_info: device.os_info,
      hardware_info: device.hardware_info,
      created_at: device.created_at,
      updated_at: device.updated_at,
    };
  } catch (err) {
    if (err instanceof DeviceRegistrationError) {
      throw err;
    }

    console.error('[Device Registration Atomic] Unexpected error:', err);
    throw new DeviceRegistrationError(
      'INTERNAL_ERROR',
      'An unexpected error occurred during atomic registration',
      500
    );
  }
}

/**
 * Get all devices for a user (with RLS enforcement)
 *
 * @param userId - User ID from JWT token
 * @param filters - Optional filters (status, device_type)
 * @param limit - Max number of results (default 50)
 * @param offset - Pagination offset (default 0)
 * @returns Array of DeviceRecord
 */
export async function listUserDevices(
  userId: string,
  filters?: { status?: string; device_type?: string },
  limit: number = 50,
  offset: number = 0
): Promise<DeviceRecord[]> {
  let query = supabaseAdmin
    .from('devices_unified')
    .select('*')
    .eq('owner_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (filters?.status) {
    query = query.eq('status', filters.status);
  }

  if (filters?.device_type) {
    query = query.eq('device_type', filters.device_type);
  }

  const { data, error } = await query;

  if (error) {
    console.error('[Device List] Supabase error:', error);
    throw new DeviceRegistrationError('DATABASE_ERROR', 'Failed to list devices', 500);
  }

  return (data || []).map((d) => ({
    id: d.id,
    device_id: d.device_id,
    device_type: d.device_type,
    device_name: d.device_name,
    owner_id: d.owner_id,
    child_profile_id: d.child_profile_id,
    organization_id: d.organization_id,
    storage_mode: d.storage_mode,
    status: d.status,
    last_heartbeat: d.last_heartbeat,
    last_ip_address: d.last_ip_address,
    metadata: d.metadata || {},
    agent_version: d.agent_version,
    os_info: d.os_info,
    hardware_info: d.hardware_info,
    created_at: d.created_at,
    updated_at: d.updated_at,
  }));
}

/**
 * Get device by device_id (with ownership check)
 *
 * @param deviceId - Device ID to look up
 * @param userId - User ID from JWT token
 * @returns DeviceRecord or null if not found/not owned
 */
export async function getDeviceById(
  deviceId: string,
  userId: string
): Promise<DeviceRecord | null> {
  const { data, error } = await supabaseAdmin
    .from('devices_unified')
    .select('*')
    .eq('device_id', deviceId)
    .eq('owner_id', userId)
    .single();

  if (error || !data) {
    return null;
  }

  return {
    id: data.id,
    device_id: data.device_id,
    device_type: data.device_type,
    device_name: data.device_name,
    owner_id: data.owner_id,
    child_profile_id: data.child_profile_id,
    organization_id: data.organization_id,
    storage_mode: data.storage_mode,
    status: data.status,
    last_heartbeat: data.last_heartbeat,
    last_ip_address: data.last_ip_address,
    metadata: data.metadata || {},
    agent_version: data.agent_version,
    os_info: data.os_info,
    hardware_info: data.hardware_info,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}
