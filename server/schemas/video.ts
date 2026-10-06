/**
 * Zod schemas for video streaming API
 * Validates input/output for video routes
 */

import { z } from 'zod';

/**
 * Video metadata schema
 */
export const VideoMetadataSchema = z.object({
  duration_seconds: z.number().int().positive().optional(),
  bitrate_kbps: z.number().int().positive().optional(),
  resolution: z
    .string()
    .regex(/^\d+x\d+$/)
    .optional(),
  file_size_bytes: z.number().int().positive().optional(),
});

/**
 * Video upload schema
 */
export const VideoUploadSchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  storage_url: z.string().url(),
  thumbnail_url: z.string().url().optional(),
  metadata: VideoMetadataSchema.optional(),
});

/**
 * Video schedule schema
 */
export const VideoScheduleSchema = z.object({
  scheduled_at: z.string().datetime().optional().nullable(),
});

/**
 * Video status enum
 */
export const VideoStatusEnum = z.enum(['draft', 'scheduled', 'published', 'failed', 'archived']);

/**
 * Video response schema
 */
export const VideoResponseSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  title: z.string(),
  description: z.string().nullable(),
  storage_url: z.string(),
  thumbnail_url: z.string().nullable(),
  duration_seconds: z.number().nullable(),
  bitrate_kbps: z.number().nullable(),
  resolution: z.string().nullable(),
  file_size_bytes: z.number().nullable(),
  scheduled_at: z.string().datetime().nullable(),
  status: VideoStatusEnum,
  error_message: z.string().nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  published_at: z.string().datetime().nullable(),
});

/**
 * List videos query schema
 */
export const ListVideosQuerySchema = z.object({
  status: VideoStatusEnum.optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
  offset: z.coerce.number().int().nonnegative().default(0),
});

/**
 * Type exports
 */
export type VideoMetadata = z.infer<typeof VideoMetadataSchema>;
export type VideoUpload = z.infer<typeof VideoUploadSchema>;
export type VideoSchedule = z.infer<typeof VideoScheduleSchema>;
export type VideoResponse = z.infer<typeof VideoResponseSchema>;
export type ListVideosQuery = z.infer<typeof ListVideosQuerySchema>;
