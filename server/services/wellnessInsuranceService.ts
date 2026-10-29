/**
 * Wellness Insurance Service
 *
 * Requirement 10: Seguros de Bienestar Digital
 * Manages wellness score calculation and insurance partner access validation.
 *
 * Key Functions:
 * - calculateWellnessScore: Computes aggregated wellness score from metrics (Property 23)
 * - validateInsuranceAccess: Checks if partner has valid insurance contract (Property 24)
 *
 * Privacy: All outputs are cohorte-level aggregates; never individual user/device data.
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

/**
 * Schema for wellness metrics input
 * All values normalized to [0, 1] range
 */
export const WellnessMetricsSchema = z.object({
  screenTimeRatio: z
    .number()
    .min(0)
    .max(2)
    .describe(
      'Actual screen time / baseline screen time. Ratio: 0=no screen, 1=exactly baseline, 2=double baseline'
    ),
  curfewAdherence: z
    .number()
    .min(0)
    .max(1)
    .describe('Adherence to configured curfews as percentage [0, 1]. 1 = perfect adherence'),
  appDiversityIndex: z
    .number()
    .min(0)
    .max(1)
    .describe('Diversity of app usage [0, 1]. 1 = highly diverse usage patterns'),
  co2ReductionPct: z
    .number()
    .min(0)
    .max(1)
    .describe('CO2 reduction as percentage of baseline [0, 1]. 1 = 100% reduction'),
});

export type WellnessMetrics = z.infer<typeof WellnessMetricsSchema>;

/**
 * Schema for wellness score weights
 * Must sum to approximately 1.0 (within 0.001 tolerance)
 */
export const WellnessWeightsSchema = z.object({
  screenTime: z.number().min(0).max(1).describe('Weight for screen time component'),
  curfew: z.number().min(0).max(1).describe('Weight for curfew adherence component'),
  appDiversity: z.number().min(0).max(1).describe('Weight for app diversity component'),
  co2: z.number().min(0).max(1).describe('Weight for CO2 reduction component'),
});

export type WellnessWeights = z.infer<typeof WellnessWeightsSchema>;

/**
 * Schema for wellness score response
 */
export const WellnessScoreResponseSchema = z.object({
  cohort_id: z.string().uuid().describe('ID of the cohort for which this score was calculated'),
  cohort_size: z.number().int().min(100).describe('Number of users in the cohort (minimum 100)'),
  wellness_score: z
    .number()
    .min(0)
    .max(1)
    .describe('Aggregated wellness score in [0, 1] range. 1 = maximum wellness'),
  calculated_at: z.string().datetime().describe('Timestamp when the score was calculated'),
  components: z
    .object({
      screen_time_component: z.number().min(0).max(1),
      curfew_component: z.number().min(0).max(1),
      app_diversity_component: z.number().min(0).max(1),
      co2_component: z.number().min(0).max(1),
    })
    .describe('Individual weighted components for transparency'),
});

export type WellnessScoreResponse = z.infer<typeof WellnessScoreResponseSchema>;

/**
 * Property 23: Wellness score is weighted sum normalized to [0, 1]
 *
 * calculateWellnessScore computes the aggregated wellness score from individual metrics.
 *
 * Formula:
 *   screenScore = max(0, 1 - screenTimeRatio)  // Invert: lower screen time = higher score
 *   raw = screenScore × weights.screenTime
 *         + metrics.curfewAdherence × weights.curfew
 *         + metrics.appDiversityIndex × weights.appDiversity
 *         + metrics.co2ReductionPct × weights.co2
 *   totalWeight = sum(all weights)
 *   score = raw / totalWeight  // Normalize by total weight
 *
 * Validates Requirements: 10.2
 *
 * Invariants:
 * - Input: weights must sum to approximately 1.0 (within 0.001 tolerance)
 * - Output: score ∈ [0, 1]
 * - Monotonicity: higher curfew_adherence, app_diversity, or co2_reduction → higher score
 * - Inversity: higher screen_time_ratio → lower score
 *
 * @param metrics - Normalized wellness metrics
 * @param weights - Configured weights (must sum to ~1.0)
 * @returns Wellness score in [0, 1]
 * @throws Error if weights don't sum to approximately 1.0
 */
export function calculateWellnessScore(metrics: WellnessMetrics, weights: WellnessWeights): number {
  // Validate inputs
  const validatedMetrics = WellnessMetricsSchema.parse(metrics);
  const validatedWeights = WellnessWeightsSchema.parse(weights);

  // Check that weights sum to approximately 1.0 (within 0.001 tolerance)
  const totalWeight =
    validatedWeights.screenTime +
    validatedWeights.curfew +
    validatedWeights.appDiversity +
    validatedWeights.co2;
  if (Math.abs(totalWeight - 1.0) > 0.001) {
    throw new Error(
      `INVALID_WELLNESS_WEIGHTS: weights must sum to ~1.0, got ${totalWeight.toFixed(4)}`
    );
  }

  // Component 1: Screen Time (inverted: lower screen time = higher score)
  // If screenTimeRatio > 1, user is exceeding baseline; if < 1, user is below baseline
  const screenScore = Math.max(0, Math.min(1, 1 - validatedMetrics.screenTimeRatio));

  // Component 2: Curfew Adherence (already normalized [0, 1])
  const curfewScore = validatedMetrics.curfewAdherence;

  // Component 3: App Diversity (already normalized [0, 1])
  const appDiversityScore = validatedMetrics.appDiversityIndex;

  // Component 4: CO2 Reduction (already normalized [0, 1])
  const co2Score = validatedMetrics.co2ReductionPct;

  // Calculate weighted sum
  const rawScore =
    screenScore * validatedWeights.screenTime +
    curfewScore * validatedWeights.curfew +
    appDiversityScore * validatedWeights.appDiversity +
    co2Score * validatedWeights.co2;

  // Normalize by total weight (should be 1.0, but be defensive)
  const normalizedScore = rawScore / totalWeight;

  // Ensure final score is in [0, 1] and round to 4 decimals for consistency
  return parseFloat(Math.max(0, Math.min(1, normalizedScore)).toFixed(4));
}

/**
 * Property 24: Solicitud de datos individuales retorna 403
 *
 * Validates that a request doesn't include individual user/device identifiers.
 * This check should be performed at the endpoint level before calling calculateWellnessScore.
 *
 * Forbidden fields (which must NOT be present):
 * - user_id
 * - device_id
 * - name
 * - email
 *
 * @param requestBody - The parsed request body to validate
 * @throws Error if individual identifiers are detected
 */
export function validateNoIndividualData(requestBody: Record<string, unknown>): void {
  const forbiddenFields = ['user_id', 'device_id', 'name', 'email'];

  for (const field of forbiddenFields) {
    if (field in requestBody && requestBody[field] !== null && requestBody[field] !== undefined) {
      throw new Error(
        `INDIVIDUAL_DATA_VIOLATION: field "${field}" not allowed in wellness-score request`
      );
    }
  }
}

/**
 * Validates that a partner organization has active insurance contract with valid DPA
 *
 * Requirement 10.1: Endpoint only accessible for organizations with partner_type='insurance'
 * and active DPA.
 *
 * Requirement 10.3: Reject requests with individual data and audit the attempt.
 *
 * Validates Requirements: 10.1, 10.2, 10.3
 *
 * @param orgId - Organization UUID
 * @returns true if organization is valid insurance partner with active DPA
 * @throws Error if validation fails or DB query fails
 */
export async function validateInsuranceAccess(orgId: string): Promise<boolean> {
  try {
    // Query data_contracts table for active insurance partnerships with valid DPA
    const { data, error } = await supabaseAdmin
      .from('data_contracts')
      .select('status, dpa_signed_at, partner_type')
      .eq('org_id', orgId)
      .eq('partner_type', 'insurance')
      .single();

    if (error) {
      // No matching contract found
      logger.info('[WellnessInsurance] No active insurance contract found', {
        orgId,
        error: error.message,
      });
      return false;
    }

    if (!data) {
      return false;
    }

    // Validate: contract must be active AND DPA must be signed
    const isValid = data.status === 'active' && data.dpa_signed_at !== null;

    if (!isValid) {
      logger.warn(
        '[WellnessInsurance] Insurance contract exists but is not active or DPA not signed',
        {
          orgId,
          status: data.status,
          dpa_signed: data.dpa_signed_at !== null,
        }
      );
    }

    return isValid;
  } catch (err) {
    logger.error('[WellnessInsurance] Error validating insurance access', {
      orgId,
      error: String(err),
    });
    throw err;
  }
}

/**
 * Loads current wellness score weights from database
 * Falls back to defaults if table is not populated
 *
 * @returns Wellness weights configuration
 */
export async function getWellnessWeights(): Promise<WellnessWeights> {
  try {
    // Query the latest wellness_score_weights configuration
    // (Usually there's only one row, but we get the most recent by updated_at)
    const { data, error } = await supabaseAdmin
      .from('wellness_score_weights')
      .select('screen_time, curfew, app_diversity, co2_reduction')
      .order('updated_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !data) {
      logger.warn('[WellnessInsurance] Using default wellness weights (DB load failed or empty)', {
        error: error?.message,
      });
      return {
        screenTime: 0.35,
        curfew: 0.3,
        appDiversity: 0.2,
        co2: 0.15,
      };
    }

    return {
      screenTime: parseFloat(data.screen_time),
      curfew: parseFloat(data.curfew),
      appDiversity: parseFloat(data.app_diversity),
      co2: parseFloat(data.co2_reduction),
    };
  } catch (err) {
    logger.error('[WellnessInsurance] Error loading wellness weights', { error: String(err) });
    // Return defaults on error to allow graceful degradation
    return {
      screenTime: 0.35,
      curfew: 0.3,
      appDiversity: 0.2,
      co2: 0.15,
    };
  }
}
