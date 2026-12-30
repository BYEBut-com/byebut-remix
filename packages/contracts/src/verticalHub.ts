/**
 * Vertical Hub Items contracts (mirror of `vertical_hub_items` table and
 * `/api/v1/{vertical}/*` endpoints consumed by TierBHubDashboard).
 */
import { z } from 'zod';

export const VERTICAL_HUB_STATUSES = ['active', 'inactive', 'archived', 'pending'] as const;
export const VerticalHubStatusSchema = z.enum(VERTICAL_HUB_STATUSES);
export type VerticalHubStatus = z.infer<typeof VerticalHubStatusSchema>;

export const VerticalHubItemSchema = z.object({
  id: z.string().min(1),
  org_id: z.string().min(1).optional(),
  vertical: z.string().min(1).optional(),
  title: z.string().min(1),
  category: z.string().nullable().optional(),
  status: VerticalHubStatusSchema,
  value: z.number().finite().nullable().optional(),
  description: z.string().nullable().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  created_by: z.string().nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type VerticalHubItem = z.infer<typeof VerticalHubItemSchema>;

export const VerticalHubCreateItemSchema = z.object({
  title: z.string().trim().min(1, 'title es requerido'),
  category: z.string().trim().nullable().optional(),
  status: VerticalHubStatusSchema.default('active'),
  value: z.union([z.number().finite(), z.string(), z.null()]).optional(),
  description: z.string().trim().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  org_id: z.string().optional(),
});
export type VerticalHubCreateItem = z.infer<typeof VerticalHubCreateItemSchema>;

export const VerticalHubUpdateItemSchema = VerticalHubCreateItemSchema.partial();
export type VerticalHubUpdateItem = z.infer<typeof VerticalHubUpdateItemSchema>;

export const VerticalHubStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  active: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative().optional(),
  totalValue: z.number().finite(),
});
export type VerticalHubStats = z.infer<typeof VerticalHubStatsSchema>;
