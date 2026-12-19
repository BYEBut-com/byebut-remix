import { describe, it, expect } from 'vitest';
import {
  DeviceCommandRequestSchema,
  DeviceCommandAckSchema,
  ROBOT_COMMAND_TYPES,
} from '../../schemas/deviceCommands.js';

/**
 * Arita Fase 3 — validación de comandos robot (actuate/navigate/gesture/
 * emergency_stop) + comandos de gestión existentes.
 */

describe('DeviceCommandRequestSchema', () => {
  it('accepts a robot actuate command', () => {
    const r = DeviceCommandRequestSchema.safeParse({
      command: 'actuate',
      params: { joint: 'shoulder', value: 45, unit: 'deg' },
    });
    expect(r.success).toBe(true);
  });

  it('accepts emergency_stop with no params', () => {
    const r = DeviceCommandRequestSchema.safeParse({ command: 'emergency_stop' });
    expect(r.success).toBe(true);
  });

  it('accepts all robot command types', () => {
    for (const command of ROBOT_COMMAND_TYPES) {
      expect(DeviceCommandRequestSchema.safeParse({ command }).success).toBe(true);
    }
  });

  it('accepts legacy management commands', () => {
    for (const command of ['reboot', 'shutdown', 'pause', 'resume', 'set_curfew', 'custom']) {
      expect(DeviceCommandRequestSchema.safeParse({ command }).success).toBe(true);
    }
  });

  it('rejects unknown command types', () => {
    expect(DeviceCommandRequestSchema.safeParse({ command: 'self_destruct' }).success).toBe(false);
    expect(DeviceCommandRequestSchema.safeParse({ command: 'dance' }).success).toBe(false);
  });

  it('rejects ttl_seconds out of range', () => {
    expect(
      DeviceCommandRequestSchema.safeParse({ command: 'actuate', ttl_seconds: 0 }).success
    ).toBe(false);
    expect(
      DeviceCommandRequestSchema.safeParse({ command: 'actuate', ttl_seconds: 999999 }).success
    ).toBe(false);
    expect(
      DeviceCommandRequestSchema.safeParse({ command: 'actuate', ttl_seconds: 300 }).success
    ).toBe(true);
  });
});

describe('DeviceCommandAckSchema', () => {
  it('accepts success ack', () => {
    expect(DeviceCommandAckSchema.safeParse({ success: true }).success).toBe(true);
  });

  it('accepts failure ack with error', () => {
    const r = DeviceCommandAckSchema.safeParse({ success: false, error: 'joint_fault' });
    expect(r.success).toBe(true);
  });

  it('rejects missing success', () => {
    expect(DeviceCommandAckSchema.safeParse({}).success).toBe(false);
  });
});
