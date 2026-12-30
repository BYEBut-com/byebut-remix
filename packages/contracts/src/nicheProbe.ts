/**
 * Niche Probe contracts for automated vertical/opportunity discovery probes.
 */
import { z } from 'zod';

export const NicheProbeStatusSchema = z.enum(['pending', 'running', 'completed', 'failed']);
export type NicheProbeStatus = z.infer<typeof NicheProbeStatusSchema>;

export const NicheProbeRequestSchema = z.object({
  vertical: z.string().trim().min(1),
  query: z.string().trim().min(1),
  region: z.string().trim().default('UY'),
  max_results: z.number().int().min(1).max(100).default(20),
});
export type NicheProbeRequest = z.infer<typeof NicheProbeRequestSchema>;

export const NicheProbeResultSchema = z.object({
  probe_id: z.string().min(1),
  vertical: z.string().min(1),
  status: NicheProbeStatusSchema,
  score: z.number().min(0).max(1).nullable().optional(),
  summary: z.string().nullable().optional(),
  signals: z.array(z.string()).default([]),
  created_at: z.string().optional(),
});
export type NicheProbeResult = z.infer<typeof NicheProbeResultSchema>;
