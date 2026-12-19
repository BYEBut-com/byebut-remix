/**
 * ByeBut Backend - Device Telemetry Validation Schemas (Zod)
 * Wearable Bridge Fase A - docs/WEARABLE_BRIDGE_SPEC.md
 */

import { z } from 'zod';

/** Metric names: snake_case, max 64 chars (hr_bpm, hrv_ms, spO2_pct, acc_mg, battery_pct, temp_c, steps...) */
export const TelemetryMetricSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z][a-zA-Z0-9_.-]*$/, 'metric must be alphanumeric with _ . -');

export const TelemetrySampleSchema = z.object({
  ts: z.union([z.string().datetime({ offset: true }), z.number()]),
  metric: TelemetryMetricSchema,
  value: z.number().finite(),
  unit: z.string().max(32).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type TelemetrySample = z.infer<typeof TelemetrySampleSchema>;

export const TelemetryBatchSchema = z.object({
  samples: z.array(TelemetrySampleSchema).min(1).max(100),
});
export type TelemetryBatch = z.infer<typeof TelemetryBatchSchema>;

export const TelemetryQuerySchema = z.object({
  metric: TelemetryMetricSchema.optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(1000).optional(),
});
export type TelemetryQuery = z.infer<typeof TelemetryQuerySchema>;
