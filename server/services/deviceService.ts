/**
 * ⚠️ DEPRECATED - LEGACY SERVICE
 *
 * This file is DEPRECATED. Use deviceRegistration.ts instead.
 *
 * MIGRATION GUIDE:
 *   - OLD: deviceService.registerDevice()
 *   - NEW: registerDevice() from deviceRegistration.ts
 *
 * Business logic layer for device operations.
 */

import { deviceRepository } from '../repositories/index.js';
import { rustBridge } from '../index.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../middleware/errorHandler.js';
import { auditLog, extractIp } from './auditLogger.js';
import { supabaseAdmin } from './supabaseClient.js';
import { appendDecisions, createParentDeviceDecision } from './swarmDecisionStore.js';
import { issueUnlockToken } from './unlockTokenService.js';

export interface RegisterDeviceInput {
  device_id: string;
  device_name?: string;
  device_type?: 'android' | 'ios' | 'web' | 'desktop';
}

export interface UpdateDeviceInput {
  device_name?: string;
  device_type?: 'android' | 'ios' | 'web' | 'desktop';
  is_active?: boolean;
}

export interface EnforcementStatus {
  device_id: string;
  device_name: string;
  is_active: boolean;
  is_paused: boolean;
  curfew_active: boolean;
  curfew_start: string;
  curfew_end: string;
  current_time: string;
  next_curfew_at: string;
  until: string | null;
  last_seen_at: Date | string | null;
  enforcement_type: string;
}

export class DeviceService {
  /**
   * Registra un nuevo dispositivo para el usuario
   *
   * @param userId - ID del usuario que registra el dispositivo
   * @param input - Datos del dispositivo a registrar
   * @returns Promise con el dispositivo registrado
   * @throws {BadRequestError} Si el device_id ya existe para otro usuario
   * @throws {NotFoundError} Si el usuario no existe
   */
  async registerDevice(userId: string, input: RegisterDeviceInput) {
    // Validate device type
    const validTypes = ['android', 'ios', 'web', 'desktop'];
    if (input.device_type && !validTypes.includes(input.device_type)) {
      throw new BadRequestError(
        `device_type must be one of: ${validTypes.join(', ')}`,
        'INVALID_DEVICE_TYPE'
      );
    }

    // Check if device already exists
    const existing = await deviceRepository.findByDeviceId(input.device_id);

    if (existing) {
      // Verify ownership
      if (existing.owner_id !== userId) {
        throw new ForbiddenError(
          'Device already registered by another user',
          'DEVICE_OWNERSHIP_CONFLICT'
        );
      }

      // Update existing device
      const device = await deviceRepository.update(existing.id, {
        device_name: input.device_name ?? existing.device_name ?? undefined,
        device_type: input.device_type || existing.device_type,
        is_active: true,
        last_seen_at: new Date(),
      });

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        deviceId: device.id,
        eventType: 'device_register',
        success: true,
        additionalMetadata: {
          device_id: input.device_id,
          device_type: input.device_type,
          action: 'updated',
        },
      });

      return { device, message: 'Device updated' };
    }

    // Register new device
    const device = await deviceRepository.create({
      owner_id: userId,
      device_id: input.device_id,
      device_name: input.device_name,
      device_type: input.device_type,
    });

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      deviceId: device.id,
      eventType: 'device_register',
      success: true,
      additionalMetadata: {
        device_id: input.device_id,
        device_type: input.device_type,
        action: 'created',
      },
    });

    return { device };
  }

  /**
   * List all devices for user
   */
  async listDevices(userId: string) {
    const devices = await deviceRepository.findByOwnerId(userId);

    // Transform to API response format
    const mapped = devices.map((d) => ({
      name: d.device_name,
      platform: d.device_type,
      last_heartbeat_at: d.last_heartbeat,
    }));

    return { devices: mapped };
  }

  /**
   * Get device by ID
   */
  async getDevice(userId: string, deviceId: string) {
    const device = await deviceRepository.findById(deviceId);

    if (!device) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    // Verify ownership
    if (device.owner_id !== userId) {
      throw new ForbiddenError('Device does not belong to user', 'DEVICE_ACCESS_DENIED');
    }

    return { device };
  }

  /**
   * Update device
   */
  async updateDevice(userId: string, deviceId: string, input: UpdateDeviceInput) {
    const device = await deviceRepository.findById(deviceId);

    if (!device) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    // Verify ownership
    if (device.owner_id !== userId) {
      throw new ForbiddenError('Device does not belong to user', 'DEVICE_ACCESS_DENIED');
    }

    const updated = await deviceRepository.update(deviceId, {
      ...input,
      last_seen_at: new Date(),
    });

    return { device: updated };
  }

  /**
   * Pause device (parent action)
   */
  async pauseDevice(userId: string, deviceId: string) {
    const device = await deviceRepository.findById(deviceId);

    if (!device) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    // Verify ownership
    if (device.owner_id !== userId) {
      throw new ForbiddenError('Device does not belong to user', 'DEVICE_ACCESS_DENIED');
    }

    // Update device
    const updated = await deviceRepository.update(deviceId, {
      is_active: false,
      last_seen_at: new Date(),
      enforcement_status: 'locked',
    });

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      deviceId: device.id,
      eventType: 'device_pause',
      success: true,
      additionalMetadata: {
        device_id: device.device_id,
        initiated_by: 'parent',
        is_active: false,
      },
    });

    // Dispatch to swarm
    let swarmDecisions: unknown[] = [];
    try {
      const autonomyResult = await rustBridge.getSwarmAutonomy(userId);
      const autonomyLevel = String((autonomyResult as { level?: string }).level || 'shadow');

      const swarmResult = await rustBridge.dispatchSwarmEvent(userId, {
        event_type: 'curfew_check',
        user_id: userId,
        device_id: device.device_id,
        action: 'parent_pause',
      });

      if (Array.isArray((swarmResult as { decisions?: unknown[] }).decisions)) {
        swarmDecisions = (swarmResult as { decisions: unknown[] }).decisions;
        appendDecisions(userId, swarmDecisions);
      } else {
        const localDecision = createParentDeviceDecision(userId, {
          deviceId: device.device_id,
          deviceName: device.device_name || 'Dispositivo',
          action: 'parent_pause',
          autonomyLevel,
        });
        swarmDecisions = [localDecision];
      }
    } catch (swarmErr) {
      console.warn('[DeviceService] Swarm dispatch failed after pause:', swarmErr);
      const localDecision = createParentDeviceDecision(userId, {
        deviceId: device.device_id,
        deviceName: device.device_name || 'Dispositivo',
        action: 'parent_pause',
        autonomyLevel: 'shadow',
      });
      swarmDecisions = [localDecision];
    }

    return {
      device: updated,
      message: 'Device paused successfully',
      swarm_decisions: swarmDecisions,
    };
  }

  /**
   * Resume device (parent action)
   */
  async resumeDevice(userId: string, deviceId: string) {
    const device = await deviceRepository.findById(deviceId);

    if (!device) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    // Verify ownership
    if (device.owner_id !== userId) {
      throw new ForbiddenError('Device does not belong to user', 'DEVICE_ACCESS_DENIED');
    }

    // Update device
    const updated = await deviceRepository.update(deviceId, {
      is_active: true,
      last_seen_at: new Date(),
      enforcement_status: 'unlocked',
    });

    // Issue new unlock token for the device
    let newToken: string | null = null;
    try {
      newToken = await issueUnlockToken(
        device.id, // Use UUID (PK), not device_id (TEXT) — fixes FK constraint
        60, // 60 seconds TTL
        userId,
        undefined, // IP address not available in this context
        undefined // User agent not available in this context
      );
      console.log(
        `[DeviceService] New unlock token issued for device ${device.device_id} on resume`
      );
    } catch (tokenErr) {
      console.warn('[DeviceService] Failed to issue unlock token on resume:', tokenErr);
      // Don't fail the resume operation if token issuance fails
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      deviceId: device.id,
      eventType: 'device_resume',
      success: true,
      additionalMetadata: {
        device_id: device.device_id,
        initiated_by: 'parent',
        is_active: true,
        token_issued: !!newToken,
      },
    });

    // Dispatch to swarm
    let swarmDecisions: unknown[] = [];
    try {
      const autonomyResult = await rustBridge.getSwarmAutonomy(userId);
      const autonomyLevel = String((autonomyResult as { level?: string }).level || 'shadow');

      const swarmResult = await rustBridge.dispatchSwarmEvent(userId, {
        event_type: 'curfew_check',
        user_id: userId,
        device_id: device.device_id,
        action: 'parent_resume',
      });

      if (Array.isArray((swarmResult as { decisions?: unknown[] }).decisions)) {
        swarmDecisions = (swarmResult as { decisions: unknown[] }).decisions;
        appendDecisions(userId, swarmDecisions);
      } else {
        const localDecision = createParentDeviceDecision(userId, {
          deviceId: device.device_id,
          deviceName: device.device_name || 'Dispositivo',
          action: 'parent_resume',
          autonomyLevel,
        });
        swarmDecisions = [localDecision];
      }
    } catch (swarmErr) {
      console.warn('[DeviceService] Swarm dispatch failed after resume:', swarmErr);
      const localDecision = createParentDeviceDecision(userId, {
        deviceId: device.device_id,
        deviceName: device.device_name || 'Dispositivo',
        action: 'parent_resume',
        autonomyLevel: 'shadow',
      });
      swarmDecisions = [localDecision];
    }

    return {
      device: updated,
      message: 'Device resumed successfully',
      swarm_decisions: swarmDecisions,
      unlock_token: newToken, // Include the new token in response (for testing/debugging)
    };
  }

  /**
   * Unregister device (soft delete)
   */
  async unregisterDevice(userId: string, deviceId: string) {
    const device = await deviceRepository.findById(deviceId);

    if (!device) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    // Verify ownership
    if (device.owner_id !== userId) {
      throw new ForbiddenError('Device does not belong to user', 'DEVICE_ACCESS_DENIED');
    }

    await deviceRepository.delete(deviceId);

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      deviceId: device.id,
      eventType: 'device_unregister',
      success: true,
    });

    return { message: 'Device unregistered successfully' };
  }

  /**
   * Get enforcement status for device
   */
  async getEnforcementStatus(userId: string, deviceId: string): Promise<EnforcementStatus> {
    const device = await deviceRepository.findById(deviceId);

    if (!device) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    // Verify ownership
    if (device.owner_id !== userId) {
      throw new ForbiddenError('Device does not belong to user', 'DEVICE_ACCESS_DENIED');
    }

    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTimeMinutes = currentHour * 60 + currentMinute;

    // Default curfew: 21:00 - 07:00 (can be overridden per-family in future)
    const curfewStartMinutes = 21 * 60; // 21:00
    const curfewEndMinutes = 7 * 60; // 07:00

    // Determine if curfew is active (overnight window)
    let curfewActive = false;
    if (curfewStartMinutes <= curfewEndMinutes) {
      // Same-day window (e.g. 09:00-17:00)
      curfewActive =
        currentTimeMinutes >= curfewStartMinutes && currentTimeMinutes < curfewEndMinutes;
    } else {
      // Overnight window (e.g. 21:00-07:00)
      curfewActive =
        currentTimeMinutes >= curfewStartMinutes || currentTimeMinutes < curfewEndMinutes;
    }

    const isPaused = device.is_active === false;

    // Calculate next curfew start
    const nextCurfewDate = new Date(now);
    nextCurfewDate.setHours(21, 0, 0, 0);
    if (currentTimeMinutes >= curfewStartMinutes) {
      // Curfew already started today — next is tomorrow
      nextCurfewDate.setDate(nextCurfewDate.getDate() + 1);
    }

    // Deactivate curfew check if device is paused (parent pause overrides)
    const effectiveCurfewActive = curfewActive && !isPaused;

    // Audit log for enforcement status query
    await auditLog(supabaseAdmin, {
      userId,
      deviceId: device.id,
      eventType: 'enforcement_status_check',
      success: true,
      additionalMetadata: {
        device_id: device.device_id,
        is_paused: isPaused,
        curfew_active: effectiveCurfewActive,
        enforcement_type: 'signal_only',
      },
    });

    return {
      device_id: device.id,
      device_name: device.device_name || 'Dispositivo',
      is_active: device.is_active ?? false,
      is_paused: isPaused,
      curfew_active: effectiveCurfewActive,
      curfew_start: '21:00',
      curfew_end: '07:00',
      current_time: `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`,
      next_curfew_at: nextCurfewDate.toISOString(),
      until: null,
      last_seen_at: device.last_seen_at ?? null,
      enforcement_type: 'signal_only',
    };
  }

  /**
   * Update last seen timestamp
   */
  async updateLastSeen(userId: string, deviceId: string) {
    const device = await deviceRepository.findByDeviceId(deviceId);

    if (!device) {
      throw new NotFoundError('Device not found', 'DEVICE_NOT_FOUND');
    }

    // Verify ownership
    if (device.owner_id !== userId) {
      throw new ForbiddenError('Device does not belong to user', 'DEVICE_ACCESS_DENIED');
    }

    await deviceRepository.updateLastSeen(deviceId);

    return { message: 'Last seen updated' };
  }
}

export const deviceService = new DeviceService();
