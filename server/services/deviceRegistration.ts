/**
 * ByeBut Backend - Device Registration Service
 * 
 * Handles device registration, ownership validation, and upsert logic.
 * Uses supabaseAdmin (service_role) to bypass RLS for insert/update operations.
 */

import { supabaseAdmin } from './supabaseClient.js';
import type { DeviceRegistrationInput, DeviceRecord } from '../schemas/device.js';
import { hasRemoteStorageConsent } from './storageConsent.js';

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
  const storageMode = input.storage_mode || 'cloud';
  if (storageMode !== 'local' && !(await hasRemoteStorageConsent(authenticatedUserId))) {
    throw new DeviceRegistrationError(
      'CONSENT_REQUIRED',
      'Active privacy, terms, parental, and data-sharing consent is required for cloud or hybrid storage',
      409
    );
  }

  const ownerId = input.owner_user_id || authenticatedUserId;

  // Validate ownership: owner_user_id (if provided) must match authenticated user
  if (input.owner_user_id && input.owner_user_id !== authenticatedUserId) {
    throw new DeviceRegistrationError(
      'FORBIDDEN',
      'Cannot register device for another user',
      403
    );
  }

  // Check for ownership conflict: device_id exists with different owner
  const { data: existingDevice } = await supabaseAdmin
    .from('devices_unified')
    .select('id, owner_id, device_id')
    .eq('device_id', input.device_id)
    .single();

  if (existingDevice && existingDevice.owner_id !== ownerId) {
    throw new DeviceRegistrationError(
      'DEVICE_OWNERSHIP_CONFLICT',
      `Device ${input.device_id} is already registered to another user`,
      409
    );
  }

  // Prepare device data for upsert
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

  // Upsert device using supabaseAdmin (bypasses RLS)
  const { data, error } = await supabaseAdmin
    .from('devices_unified')
    .upsert(deviceData, {
      onConflict: 'device_id',
      ignoreDuplicates: false, // Always update on conflict
    })
    .select()
    .single();

  if (error) {
    console.error('[Device Registration] Supabase error:', JSON.stringify(error, null, 2));
    console.error('[Device Registration] Error code:', error.code);
    console.error('[Device Registration] Error message:', error.message);
    console.error('[Device Registration] Error details:', error.details);
    console.error('[Device Registration] Error hint:', error.hint);
    
    // Handle specific Postgres errors
    if (error.code === '23505') { // Unique violation
      throw new DeviceRegistrationError(
        'DEVICE_OWNERSHIP_CONFLICT',
        'Device ID already exists',
        409
      );
    }
    
    if (error.code === '23503') { // Foreign key violation
      throw new DeviceRegistrationError(
        'INVALID_OWNER',
        'Owner user does not exist',
        400
      );
    }
    
    if (error.code === '23514') { // Check constraint violation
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
    throw new DeviceRegistrationError(
      'DATABASE_ERROR',
      'Failed to list devices',
      500
    );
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
