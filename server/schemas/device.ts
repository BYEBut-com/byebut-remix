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
export const DeviceTypeEnum = z.enum(['laptop', 'tv', 'tablet', 'phone', 'other']);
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
  device_id: z.string()
    .min(1, 'device_id is required')
    .max(255, 'device_id too long')
    .regex(/^[a-zA-Z0-9_-]+$/, 'device_id must contain only alphanumeric characters, hyphens, and underscores'),
  
  device_type: DeviceTypeEnum,
  
  device_name: z.string()
    .min(1)
    .max(255)
    .optional(),
  
  owner_user_id: z.string()
    .uuid('owner_user_id must be a valid UUID')
    .optional(), // If not provided, will be extracted from JWT
  
  child_profile_id: z.string()
    .uuid('child_profile_id must be a valid UUID')
    .optional()
    .nullable(),
  
  organization_id: z.string()
    .uuid('organization_id must be a valid UUID')
    .optional()
    .nullable(),
  
  storage_mode: StorageModeEnum
    .default('cloud'),
  
  metadata: z.record(z.any())
    .optional()
    .default({}),
  
  agent_version: z.string()
    .max(50)
    .optional()
    .nullable(),
  
  os_info: z.string()
    .max(255)
    .optional()
    .nullable(),
  
  hardware_info: z.record(z.any())
    .optional()
    .nullable(),
});

export type DeviceRegistrationInput = z.infer<typeof DeviceRegistrationSchema>;

/**
 * Device record response schema
 * Returned after successful registration
 */
export const DeviceRecordSchema = z.object({
  id: z.string().uuid(),
  device_id: z.string(),
  device_type: DeviceTypeEnum,
  device_name: z.string().nullable(),
  owner_id: z.string().uuid(),
  child_profile_id: z.string().uuid().nullable(),
  organization_id: z.string().uuid().nullable(),
  storage_mode: StorageModeEnum,
  status: DeviceStatusEnum,
  last_heartbeat: z.string().nullable(), // ISO timestamp
  last_ip_address: z.string().nullable(),
  metadata: z.record(z.any()),
  agent_version: z.string().nullable(),
  os_info: z.string().nullable(),
  hardware_info: z.record(z.any()).nullable(),
  created_at: z.string(), // ISO timestamp
  updated_at: z.string(), // ISO timestamp
});

export type DeviceRecord = z.infer<typeof DeviceRecordSchema>;

/**
 * Device list query parameters
 * GET /api/v1/devices/list
 */
export const DeviceListQuerySchema = z.object({
  status: DeviceStatusEnum.optional(),
  device_type: DeviceTypeEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type DeviceListQuery = z.infer<typeof DeviceListQuerySchema>;
