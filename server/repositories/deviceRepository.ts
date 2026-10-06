/**
 * ByeBut Backend - Device Repository
 *
 * Data access layer for device operations using Supabase.
 * Changed from PostgreSQL pool to Supabase for consistency.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { NotFoundError, ConflictError } from '../middleware/errorHandler.js';

// Constants
const DEVICES_TABLE = 'devices_unified';
const DEVICE_TYPES = ['android', 'ios', 'web', 'desktop'] as const;
const ENFORCEMENT_STATUSES = ['unlocked', 'locked', 'pending'] as const;

type DeviceType = 'android' | 'ios' | 'web' | 'desktop';
type EnforcementStatus = 'unlocked' | 'locked' | 'pending';

export interface Device {
  id: string;
  owner_id: string;
  device_id: string;
  device_name: string | null;
  device_type: string;
  last_heartbeat: string | null;
  last_ip_address: string | null;
  status: string;
  storage_mode: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  agent_version?: string | null;
  os_info?: string | null;
  is_active?: boolean | null;
  last_seen_at?: string | null;
}

export interface CreateDeviceInput {
  owner_id: string;
  device_id: string;
  device_name?: string;
  device_type?: DeviceType;
}

export interface UpdateDeviceInput {
  device_name?: string;
  device_type?: string;
  is_active?: boolean;
  last_seen_at?: Date;
  enforcement_status?: EnforcementStatus;
}

export class DeviceRepository {
  /**
   * Find device by ID
   */
  async findById(id: string): Promise<Device> {
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    return data as Device;
  }

  /**
   * Find device by device_id (client-generated ID)
   */
  async findByDeviceId(deviceId: string): Promise<Device | null> {
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('device_id', deviceId)
      .single();

    if (error) return null;
    return data as Device;
  }

  /**
   * Find all devices for a user
   */
  async findByOwnerId(ownerId: string): Promise<Device[]> {
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as Device[];
  }

  /**
   * Create a new device
   */
  async create(input: CreateDeviceInput): Promise<Device> {
    const existing = await this.findByDeviceId(input.device_id);

    if (existing) {
      throw new ConflictError('Device with this device_id already exists', 'DEVICE_ALREADY_EXISTS');
    }

    const deviceName = input.device_name ?? `Device ${input.device_id.slice(0, 8)}`;
    const deviceType = input.device_type ?? 'other';

    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .insert({
        owner_id: input.owner_id,
        device_id: input.device_id,
        device_name: deviceName,
        device_type: deviceType,
        status: 'online',
        storage_mode: 'local',
        metadata: {},
        last_heartbeat: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !data) {
      throw new NotFoundError('Failed to create device', 'DEVICE_CREATE_FAILED');
    }

    return data as Device;
  }

  /**
   * Update device
   */
  async update(id: string, input: UpdateDeviceInput): Promise<Device> {
    const updates: Record<string, any> = {};

    if (input.device_name !== undefined) updates.device_name = input.device_name;
    if (input.device_type !== undefined) updates.device_type = input.device_type;
    if (input.is_active !== undefined) updates.status = input.is_active ? 'online' : 'offline';
    if (input.enforcement_status !== undefined)
      updates.metadata = { enforcement_status: input.enforcement_status };
    updates.last_heartbeat = new Date().toISOString();

    if (Object.keys(updates).length === 0) {
      return this.findById(id);
    }

    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    return data as Device;
  }

  /**
   * Update device by device_id (upsert)
   */
  async upsertByDeviceId(deviceId: string, input: Partial<CreateDeviceInput>): Promise<Device> {
    const existing = await this.findByDeviceId(deviceId);

    if (existing) {
      const updateInput: UpdateDeviceInput = {};
      if (input.device_name !== undefined) {
        updateInput.device_name = input.device_name;
      }
      if (input.device_type !== undefined) {
        updateInput.device_type = input.device_type;
      }

      return this.update(existing.id, {
        ...updateInput,
        is_active: true,
        last_seen_at: new Date(),
      });
    }

    const createInput: CreateDeviceInput = {
      owner_id: input.owner_id!,
      device_id: deviceId,
    };
    if (input.device_name !== undefined) {
      createInput.device_name = input.device_name;
    }
    if (input.device_type !== undefined) {
      createInput.device_type = input.device_type;
    }

    return this.create({
      ...createInput,
    });
  }

  /**
   * Delete device (soft delete by setting status to offline)
   */
  async delete(id: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from('devices_unified')
      .update({ status: 'suspended' })
      .eq('id', id);

    if (error) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }
  }

  /**
   * Check if user owns device
   */
  async isOwnedByUser(deviceId: string, userId: string): Promise<boolean> {
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('id')
      .eq('id', deviceId)
      .eq('owner_id', userId)
      .single();

    if (error) return false;
    return !!data;
  }

  /**
   * Get active devices for user
   */
  async findActiveByOwnerId(ownerId: string): Promise<Device[]> {
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('owner_id', ownerId)
      .neq('status', 'suspended')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as Device[];
  }

  /**
   * Update last seen timestamp
   */
  async updateLastSeen(deviceId: string): Promise<void> {
    await supabaseAdmin
      .from('devices_unified')
      .update({ last_heartbeat: new Date().toISOString() })
      .eq('device_id', deviceId);
  }

  /**
   * Update enforcement status for a device
   */
  async updateEnforcementStatus(
    deviceId: string,
    status: 'unlocked' | 'locked' | 'pending'
  ): Promise<void> {
    await supabaseAdmin
      .from('devices_unified')
      .update({ metadata: { enforcement_status: status } })
      .eq('device_id', deviceId);
  }

  /**
   * Get enforcement status for a device by device_id
   */
  async getEnforcementStatusByDeviceId(
    deviceId: string
  ): Promise<'unlocked' | 'locked' | 'pending' | null> {
    const { data, error } = await supabaseAdmin
      .from('devices_unified')
      .select('metadata')
      .eq('device_id', deviceId)
      .single();

    if (error) return null;
    return (data?.metadata?.enforcement_status as 'unlocked' | 'locked' | 'pending') || null;
  }
}

export const deviceRepository = new DeviceRepository();
