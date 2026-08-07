/**
 * ByeBut Backend - Device Repository
 *
 * Data access layer for device operations using PostgreSQL connection pool.
 */

import { query, transaction } from '../services/dbPool.js';
import { NotFoundError, ConflictError } from '../middleware/errorHandler.js';

export interface Device {
  id: string;
  owner_id: string;
  device_id: string;
  device_name: string | null;
  device_type: 'android' | 'ios' | 'web' | 'desktop';
  last_seen_at: Date | null;
  ip_address: string | null;
  user_agent: string | null;
  registered_at: Date;
  is_active: boolean;
  enforcement_status: 'unlocked' | 'locked' | 'pending';
}

export interface CreateDeviceInput {
  owner_id: string;
  device_id: string;
  device_name?: string;
  device_type?: 'android' | 'ios' | 'web' | 'desktop';
}

export interface UpdateDeviceInput {
  device_name?: string;
  device_type?: 'android' | 'ios' | 'web' | 'desktop';
  is_active?: boolean;
  last_seen_at?: Date;
  enforcement_status?: 'unlocked' | 'locked' | 'pending';
}

export class DeviceRepository {
  /**
   * Find device by ID
   */
  async findById(id: string): Promise<Device> {
    const result = await query<Device>(
      'SELECT * FROM devices WHERE id = $1',
      [id]
    );

    if (result.length === 0) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    const device = result[0];
    if (!device) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    return device;
  }

  /**
   * Find device by device_id (client-generated ID)
   */
  async findByDeviceId(deviceId: string): Promise<Device | null> {
    const result = await query<Device>(
      'SELECT * FROM devices WHERE device_id = $1',
      [deviceId]
    );

    return result[0] ?? null;
  }

  /**
   * Find all devices for a user
   */
  async findByOwnerId(ownerId: string): Promise<Device[]> {
    return query<Device>(
      'SELECT * FROM devices WHERE owner_id = $1 ORDER BY registered_at DESC',
      [ownerId]
    );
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
    const deviceType = input.device_type ?? 'web';

    const result = await query<Device>(
      `INSERT INTO devices (owner_id, device_id, device_name, device_type, registered_at, is_active, last_seen_at)
        VALUES ($1, $2, $3, $4, NOW(), true, NOW())
        RETURNING *`,
      [
        input.owner_id,
        input.device_id,
        deviceName,
        deviceType,
      ]
    );

    const createdDevice = result[0];
    if (!createdDevice) {
      throw new NotFoundError('Failed to create device', 'DEVICE_CREATE_FAILED');
    }

    return createdDevice;
  }

  /**
   * Update device
   */
  async update(id: string, input: UpdateDeviceInput): Promise<Device> {
    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (input.device_name !== undefined) {
      updates.push(`device_name = $${paramIndex++}`);
      values.push(input.device_name);
    }
    if (input.device_type !== undefined) {
      updates.push(`device_type = $${paramIndex++}`);
      values.push(input.device_type);
    }
    if (input.is_active !== undefined) {
      updates.push(`is_active = $${paramIndex++}`);
      values.push(input.is_active);
    }
    if (input.enforcement_status !== undefined) {
      updates.push(`enforcement_status = $${paramIndex++}`);
      values.push(input.enforcement_status);
    }
    if (input.last_seen_at !== undefined) {
      updates.push(`last_seen_at = $${paramIndex++}`);
      values.push(input.last_seen_at);
    } else {
      updates.push(`last_seen_at = $${paramIndex++}`);
      values.push(new Date());
    }

    if (updates.length === 0) {
      return this.findById(id);
    }

    values.push(id);
    const queryStr = `UPDATE devices SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`;

    const result = await query<Device>(queryStr, values);

    if (result.length === 0) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    const updatedDevice = result[0];
    if (!updatedDevice) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    return updatedDevice;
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
   * Delete device (soft delete by setting is_active to false)
   */
  async delete(id: string): Promise<void> {
    const result = await query<Device>(
      'UPDATE devices SET is_active = false WHERE id = $1 RETURNING *',
      [id]
    );

    if (result.length === 0) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }
  }

  /**
   * Check if user owns device
   */
  async isOwnedByUser(deviceId: string, userId: string): Promise<boolean> {
    const result = await query<{ count: number }>(
      'SELECT COUNT(*) as count FROM devices WHERE id = $1 AND owner_id = $2',
      [deviceId, userId]
    );

    return (result[0]?.count ?? 0) > 0;
  }

  /**
   * Get active devices for user
   */
  async findActiveByOwnerId(ownerId: string): Promise<Device[]> {
    return query<Device>(
      'SELECT * FROM devices WHERE owner_id = $1 AND is_active = true ORDER BY registered_at DESC',
      [ownerId]
    );
  }

  /**
   * Update last seen timestamp
   */
  async updateLastSeen(deviceId: string): Promise<void> {
    await query(
      'UPDATE devices SET last_seen_at = NOW() WHERE device_id = $1',
      [deviceId]
    );
  }

  /**
   * Update enforcement status for a device
   */
  async updateEnforcementStatus(deviceId: string, status: 'unlocked' | 'locked' | 'pending'): Promise<void> {
    await query(
      'UPDATE devices SET enforcement_status = $1 WHERE device_id = $2',
      [status, deviceId]
    );
  }

  /**
   * Get enforcement status for a device by device_id
   */
  async getEnforcementStatusByDeviceId(deviceId: string): Promise<'unlocked' | 'locked' | 'pending' | null> {
    const result = await query<{ enforcement_status: string }>(
      'SELECT enforcement_status FROM devices WHERE device_id = $1',
      [deviceId]
    );

    if (result.length === 0) return null;
    return result[0]?.enforcement_status as 'unlocked' | 'locked' | 'pending';
  }
}

export const deviceRepository = new DeviceRepository();
