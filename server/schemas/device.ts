/**
 * ByeBut Backend - Device Validation Schemas (Zod)
 *
 * Validation schemas for device registration and management endpoints.
 * Aligned with devices_unified table schema.
 */

import { z } from 'zod';

/**
 * Device type enum - matches DB constraint
 */
export const DeviceTypeEnum = z.enum([
  'laptop',
  'tv',
  'tablet',
  'phone',
  'wearable',
  'robot',
  'other',
]);
export type DeviceType = z.infer<typeof DeviceTypeEnum>;

/**
 * Storage mode enum - matches DB constraint
 */
export const StorageModeEnum = z.enum(['local', 'cloud', 'hybrid']);
export type StorageMode = z.infer<typeof StorageModeEnum>;

/**
 * Device status enum - matches DB constraint
 */
export const DeviceStatusEnum = z.enum(['online', 'offline', 'locked', 'suspended']);
export type DeviceStatus = z.infer<typeof DeviceStatusEnum>;

/**
 * Device registration request schema
 * POST /api/v1/devices/register
 */
export const DeviceRegistrationSchema = z.object({
  device_id: z
    .string()
    .min(1, 'device_id is required')
    .max(255, 'device_id too long')
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      'device_id must contain only alphanumeric characters, hyphens, and underscores'
    ),

  device_type: DeviceTypeEnum,

  device_name: z.string().min(1).max(255).optional(),

  owner_user_id: z
    .string()
    .refine(
      (val) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val),
      'owner_user_id must be a valid UUID'
    )
    .optional(),

  child_profile_id: z
    .union([
      z
        .string()
        .refine(
          (val) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val),
          'child_profile_id must be a valid UUID'
        ),
      z.null(),
    ])
    .optional(),

  organization_id: z
    .union([
      z
        .string()
        .refine(
          (val) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val),
          'organization_id must be a valid UUID'
        ),
      z.null(),
    ])
    .optional(),

  storage_mode: StorageModeEnum.optional(),

  metadata: z.record(z.string(), z.any()).optional(),

  agent_version: z.union([z.string().max(50), z.null()]).optional(),

  os_info: z.union([z.string().max(255), z.null()]).optional(),

  hardware_info: z.union([z.record(z.string(), z.any()), z.null()]).optional(),
});

export type DeviceRegistrationInput = z.infer<typeof DeviceRegistrationSchema>;

/**
 * Device record response schema
 * Returned after successful registration
 */
export const DeviceRecordSchema = z.object({
  id: z.string(),
  device_id: z.string(),
  device_type: DeviceTypeEnum,
  device_name: z.union([z.string(), z.null()]),
  owner_id: z.string(),
  child_profile_id: z.union([z.string(), z.null()]),
  organization_id: z.union([z.string(), z.null()]),
  storage_mode: StorageModeEnum,
  status: DeviceStatusEnum,
  last_heartbeat: z.union([z.string(), z.null()]),
  last_ip_address: z.union([z.string(), z.null()]),
  metadata: z.record(z.string(), z.any()),
  agent_version: z.union([z.string(), z.null()]),
  os_info: z.union([z.string(), z.null()]),
  hardware_info: z.union([z.record(z.string(), z.any()), z.null()]),
  created_at: z.string(),
  updated_at: z.string(),
});

export type DeviceRecord = z.infer<typeof DeviceRecordSchema>;

/**
 * Device list query parameters
 * GET /api/v1/devices/list
 */
export const DeviceListQuerySchema = z.object({
  status: DeviceStatusEnum.optional(),
  device_type: DeviceTypeEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export type DeviceListQuery = z.infer<typeof DeviceListQuerySchema>;
