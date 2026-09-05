/**
 * Insurance Service - Wellness Score and Premium Calculation
 *
 * Calculates wellness scores based on user metrics and determines
 * insurance premium discounts.
 *
 * Requirements: 21.1, 21.2
 *
 * Wellness Score Calculation:
 * - Screen time: lower is better (inverse relationship)
 * - Carbon saved: higher is better (direct relationship)
 * - Sleep quality: higher is better (direct relationship)
 * - Physical activity: higher is better (direct relationship)
 * - Digital wellness: higher is better (direct relationship)
 *
 * Premium Discount:
 * - Wellness score 0.9-1.0: 50% discount
 * - Wellness score 0.8-0.9: 40% discount
 * - Wellness score 0.7-0.8: 30% discount
 * - Wellness score 0.6-0.7: 20% discount
 * - Wellness score 0.5-0.6: 10% discount
 * - Wellness score < 0.5: 0% discount
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Types & Schemas
// ═══════════════════════════════════════════════════════════════════════════════

export const WellnessMetricsSchema = z.object({
  sleep_quality: z.number().min(0).max(1),
  physical_activity: z.number().min(0).max(1),
  digital_wellness: z.number().min(0).max(1),
});

export type WellnessMetrics = z.infer<typeof WellnessMetricsSchema>;

export interface WellnessScoreInput {
  screen_time_hours: number;
  carbon_saved_grams: number;
  wellness_metrics: WellnessMetrics;
}

export interface WellnessScoreRecord {
  user_id: string;
  screen_time_hours: number;
  carbon_saved_grams: number;
  wellness_metrics: WellnessMetrics;
  calculated_score: number;
  premium_discount_percentage: number;
  recorded_at: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Pure Functions
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calculates wellness score from user metrics.
 * Pure function — no side effects.
 *
 * Formula:
 * - Screen time score: max(0, 1 - (screen_time_hours / 12))  // 12 hours = 0 score
 * - Carbon score: min(1, carbon_saved_grams / 500)  // 500g = full score
 * - Wellness metrics average: (sleep + activity + digital) / 3
 * - Final score: (screen_score * 0.3) + (carbon_score * 0.3) + (wellness_avg * 0.4)
 *
 * @param screenTimeHours Daily screen time in hours
 * @param carbonSavedGrams Carbon saved in grams
 * @param wellnessMetrics Wellness metrics (sleep, activity, digital)
 * @returns Wellness score between 0 and 1
 */
export function calculateWellnessScore(
  screenTimeHours: number,
  carbonSavedGrams: number,
  wellnessMetrics: WellnessMetrics
): number {
  // Screen time score (inverse: less screen time = higher score)
  const screenScore = Math.max(0, 1 - (screenTimeHours / 12));

  // Carbon score (direct: more carbon saved = higher score)
  const carbonScore = Math.min(1, carbonSavedGrams / 500);

  // Wellness metrics average
  const wellnessAvg = (
    wellnessMetrics.sleep_quality +
    wellnessMetrics.physical_activity +
    wellnessMetrics.digital_wellness
  ) / 3;

  // Weighted final score
  const finalScore = (screenScore * 0.3) + (carbonScore * 0.3) + (wellnessAvg * 0.4);

  // Clamp to [0, 1]
  return Math.max(0, Math.min(1, finalScore));
}

/**
 * Calculates premium discount percentage based on wellness score.
 * Pure function — no side effects.
 *
 * @param wellnessScore Wellness score between 0 and 1
 * @returns Discount percentage between 0 and 50
 */
export function calculatePremiumDiscount(wellnessScore: number): number {
  if (wellnessScore >= 0.9) return 50;
  if (wellnessScore >= 0.8) return 40;
  if (wellnessScore >= 0.7) return 30;
  if (wellnessScore >= 0.6) return 20;
  if (wellnessScore >= 0.5) return 10;
  return 0;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Operations
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Records a wellness score in the database.
 *
 * @param userId User UUID
 * @param data Wellness score data
 * @throws Error if insertion fails
 */
export async function recordWellnessScore(
  userId: string,
  data: Omit<WellnessScoreRecord, 'user_id' | 'recorded_at'>
): Promise<void> {
  const payload = {
    user_id: userId,
    screen_time_hours: data.screen_time_hours,
    carbon_saved_grams: data.carbon_saved_grams,
    wellness_metrics: data.wellness_metrics,
    calculated_score: data.calculated_score,
    premium_discount_percentage: data.premium_discount_percentage,
    recorded_at: new Date().toISOString(),
  };

  const { error } = await supabaseAdmin
    .from('wellness_scores')
    .insert(payload);

  if (error) {
    logger.error('[InsuranceService] Failed to record wellness score', {
      userId,
      error: error.message,
    });
    throw new Error(`wellness_scores insert failed: ${error.message}`);
  }

  logger.info('[InsuranceService] Wellness score recorded', {
    userId,
    score: data.calculated_score,
    discount: data.premium_discount_percentage,
  });
}
