/**
 * Device Service Tests
 * 
 * CRITICAL: Tests for device registration, management, and enforcement status.
 * These tests cover device agent communication which is core to the product functionality.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { deviceService } from './deviceService.js';
import type { RegisterDeviceInput, UpdateDeviceInput } from './deviceService.js';

// Mock dependencies
vi.mock('../repositories/index.js', () => ({
  deviceRepository: {
    findByDeviceId: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateLastSeen: vi.fn(),
    findById: vi.fn(),
    findByOwnerId: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../index.js', () => ({
  rustBridge: {
    getSwarmAutonomy: vi.fn(),
    dispatchSwarmEvent: vi.fn(),
  },
}));

vi.mock('./auditLogger.js', () => ({
  auditLog: vi.fn(),
  extractIp: vi.fn(),
}));

vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      insert: vi.fn(() => ({ error: null })),
    })),
  },
}));

vi.mock('./swarmDecisionStore.js', () => ({
  appendDecisions: vi.fn(),
  createParentDeviceDecision: vi.fn(() => ({
    decision_id: 'dec-123',
    agent_role: 'ParentAgent',
    action_proposed: 'PAUSE_DEVICE',
    rationale: 'Parent initiated pause',
    confidence: 1.0,
    autonomy_level: 'shadow',
    was_executed: true,
    pending_approval: false,
    requires_user_approval: false,
    approved: true,
    created_at_ms: Date.now(),
  })),
}));

vi.mock('./unlockTokenService.js', () => ({
  issueUnlockToken: vi.fn(),
}));

describe('Device Service - Register Device', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should register a new device successfully', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findByDeviceId as any).mockResolvedValue(null);
    (deviceRepository.create as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Test Device',
      device_type: 'android',
    });

    const input: RegisterDeviceInput = {
      device_id: 'device-abc',
      device_name: 'Test Device',
      device_type: 'android',
    };

    const result = await deviceService.registerDevice('user-123', input);

    expect(result.device).toBeDefined();
    expect(result.device.device_id).toBe('device-abc');
    expect(deviceRepository.create).toHaveBeenCalled();
  });

  it('should update existing device when already registered by same user', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findByDeviceId as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Old Name',
      device_type: 'android',
    });
    
    (deviceRepository.update as any).mockResolvedValue({
      id: 'dev-123',
      device_id: 'device-abc',
      device_name: 'New Name',
      device_type: 'ios',
    });

    const input: RegisterDeviceInput = {
      device_id: 'device-abc',
      device_name: 'New Name',
      device_type: 'ios',
    };

    const result = await deviceService.registerDevice('user-123', input);

    expect(result.device.device_name).toBe('New Name');
    expect(result.message).toBe('Device updated');
  });

  it('should reject device registered by another user', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findByDeviceId as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'other-user',
      device_id: 'device-abc',
    });

    const input: RegisterDeviceInput = {
      device_id: 'device-abc',
    };

    await expect(deviceService.registerDevice('user-123', input)).rejects.toThrow();
  });

  it('should validate device type', async () => {
    const input: RegisterDeviceInput = {
      device_id: 'device-abc',
      device_type: 'invalid_type' as any,
    };

    await expect(deviceService.registerDevice('user-123', input)).rejects.toThrow();
  });
});

describe('Device Service - List Devices', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should list all devices for user', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findByOwnerId as any).mockResolvedValue([
      { id: 'dev-1', device_id: 'device-abc' },
      { id: 'dev-2', device_id: 'device-def' },
    ]);

    const result = await deviceService.listDevices('user-123');

    expect(result.devices).toHaveLength(2);
  });
});

describe('Device Service - Get Device', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should get device by ID', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
    });

    const result = await deviceService.getDevice('user-123', 'dev-123');

    expect(result.device).toBeDefined();
    expect(result.device.id).toBe('dev-123');
  });

  it('should throw when device not found', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findById as any).mockResolvedValue(null);

    await expect(deviceService.getDevice('user-123', 'dev-123')).rejects.toThrow();
  });

  it('should reject access to device owned by another user', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'other-user',
      device_id: 'device-abc',
    });

    await expect(deviceService.getDevice('user-123', 'dev-123')).rejects.toThrow();
  });
});

describe('Device Service - Update Device', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should update device successfully', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
    });
    
    (deviceRepository.update as any).mockResolvedValue({
      id: 'dev-123',
      device_name: 'Updated Name',
    });

    const input: UpdateDeviceInput = {
      device_name: 'Updated Name',
    };

    const result = await deviceService.updateDevice('user-123', 'dev-123', input);

    expect(result.device.device_name).toBe('Updated Name');
  });
});

describe('Device Service - Pause Device', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should pause device successfully', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    const { rustBridge } = await import('../index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Test Device',
    });
    
    (deviceRepository.update as any).mockResolvedValue({
      id: 'dev-123',
      is_active: false,
      enforcement_status: 'locked',
    });
    
    (rustBridge.getSwarmAutonomy as any).mockResolvedValue({ level: 'shadow' });
    (rustBridge.dispatchSwarmEvent as any).mockResolvedValue({ decisions: [] });

    const result = await deviceService.pauseDevice('user-123', 'dev-123');

    expect(result.device.is_active).toBe(false);
    expect(result.message).toBe('Device paused successfully');
  });

  it('should handle swarm dispatch failure gracefully', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    const { rustBridge } = await import('../index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Test Device',
    });
    
    (deviceRepository.update as any).mockResolvedValue({
      id: 'dev-123',
      is_active: false,
    });
    
    (rustBridge.getSwarmAutonomy as any).mockRejectedValue(new Error('Swarm unavailable'));
    (rustBridge.dispatchSwarmEvent as any).mockRejectedValue(new Error('Swarm unavailable'));

    const result = await deviceService.pauseDevice('user-123', 'dev-123');

    expect(result.device).toBeDefined();
    expect(result.swarm_decisions).toBeDefined();
  });
});

describe('Device Service - Resume Device', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should resume device and issue unlock token', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    const { rustBridge } = await import('../index.js');
    const { issueUnlockToken } = await import('./unlockTokenService.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Test Device',
    });
    
    (deviceRepository.update as any).mockResolvedValue({
      id: 'dev-123',
      is_active: true,
      enforcement_status: 'unlocked',
    });
    
    (rustBridge.getSwarmAutonomy as any).mockResolvedValue({ level: 'shadow' });
    (rustBridge.dispatchSwarmEvent as any).mockResolvedValue({ decisions: [] });
    (issueUnlockToken as any).mockResolvedValue('token-abc123');

    const result = await deviceService.resumeDevice('user-123', 'dev-123');

    expect(result.device.is_active).toBe(true);
    expect(result.unlock_token).toBe('token-abc123');
    expect(result.message).toBe('Device resumed successfully');
  });

  it('should handle unlock token issuance failure gracefully', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    const { rustBridge } = await import('../index.js');
    const { issueUnlockToken } = await import('./unlockTokenService.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Test Device',
    });
    
    (deviceRepository.update as any).mockResolvedValue({
      id: 'dev-123',
      is_active: true,
    });
    
    (rustBridge.getSwarmAutonomy as any).mockResolvedValue({ level: 'shadow' });
    (rustBridge.dispatchSwarmEvent as any).mockResolvedValue({ decisions: [] });
    (issueUnlockToken as any).mockRejectedValue(new Error('Token service unavailable'));

    const result = await deviceService.resumeDevice('user-123', 'dev-123');

    expect(result.device.is_active).toBe(true);
    expect(result.unlock_token).toBeNull();
  });
});

describe('Device Service - Unregister Device', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should unregister device successfully', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
    });
    
    (deviceRepository.delete as any).mockResolvedValue(undefined);

    const result = await deviceService.unregisterDevice('user-123', 'dev-123');

    expect(result.message).toBe('Device unregistered successfully');
  });
});

describe('Device Service - Get Enforcement Status', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should get enforcement status for device', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Test Device',
      is_active: true,
      last_seen_at: new Date(),
    });

    const result = await deviceService.getEnforcementStatus('user-123', 'dev-123');

    expect(result.device_id).toBe('dev-123');
    expect(result.device_name).toBe('Test Device');
    expect(result.is_active).toBe(true);
    expect(result.curfew_start).toBe('21:00');
    expect(result.curfew_end).toBe('07:00');
  });

  it('should calculate curfew active status correctly', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Test Device',
      is_active: true,
    });

    const result = await deviceService.getEnforcementStatus('user-123', 'dev-123');

    expect(typeof result.curfew_active).toBe('boolean');
  });

  it('should show paused status when device is inactive', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findById as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
      device_name: 'Test Device',
      is_active: false,
    });

    const result = await deviceService.getEnforcementStatus('user-123', 'dev-123');

    expect(result.is_paused).toBe(true);
  });
});

describe('Device Service - Update Last Seen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should update last seen timestamp', async () => {
    const { deviceRepository } = await import('../repositories/index.js');
    
    (deviceRepository.findByDeviceId as any).mockResolvedValue({
      id: 'dev-123',
      owner_id: 'user-123',
      device_id: 'device-abc',
    });
    
    (deviceRepository.updateLastSeen as any).mockResolvedValue(undefined);

    const result = await deviceService.updateLastSeen('user-123', 'device-abc');

    expect(result.message).toBe('Last seen updated');
  });
});
