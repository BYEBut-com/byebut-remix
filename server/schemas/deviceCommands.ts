/**
 * ByeBut Backend - Device Commands Validation Schemas (Zod)
 * Arita Fase 3 - Embodiment (docs/ARITA_SPEC.md)
 *
 * Cola de comandos server→device sobre device_commands (misma tabla que
 * usa childDevices; lifecycle pending→delivered→acked/failed/expired).
 */

import { z } from 'zod';

/** Verbos de actuación robotica — subset que el firmware de Arita ejecuta. */
export const ROBOT_COMMAND_TYPES = ['actuate', 'navigate', 'gesture', 'emergency_stop'] as const;
export type RobotCommandType = (typeof ROBOT_COMMAND_TYPES)[number];

/** Todos los comandos permitidos por device_commands_command_check (prod + Arita). */
export const DeviceCommandTypeSchema = z.enum([
  'reboot',
  'shutdown',
  'lock',
  'unlock',
  'screenshot',
  'restart_agent',
  'update_config',
  'custom',
  'pause',
  'resume',
  'set_curfew',
  'actuate',
  'navigate',
  'gesture',
  'emergency_stop',
]);

export const DeviceCommandRequestSchema = z.object({
  command: DeviceCommandTypeSchema,
  params: z.record(z.string(), z.unknown()).optional(),
  ttl_seconds: z.number().int().min(1).max(86400).optional(),
});
export type DeviceCommandRequest = z.infer<typeof DeviceCommandRequestSchema>;

export const DeviceCommandAckSchema = z.object({
  success: z.boolean(),
  error: z.string().max(500).optional(),
  // Firma Ed25519 opcional-pero-recomendada (misma canonical que
  // childDevices ack): device_id|timestamp|nonce|command_id|status|
  // sha256(error_msg). OBLIGATORIA si el device registró public_key en
  // devices_unified.metadata.public_key.
  timestamp: z.number().int().positive().optional(),
  nonce: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  signature: z
    .string()
    .regex(/^[0-9a-f]{128}$/)
    .optional(),
});
export type DeviceCommandAck = z.infer<typeof DeviceCommandAckSchema>;
