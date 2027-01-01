/**
 * Predictor Training Job — Batch nocturno para retraining automático
 *
 * Ejecuta nightly (via node-cron):
 * 1. Lee ux_feedback de la DB
 * 2. Lee domain_capability_pairs (training data)
 * 3. Envía a battery sidecar para retraining
 * 4. Refresh materialized view mv_app_ux_ratings
 *
 * Run: node --import tsx scripts/predictor-training-job.ts
 */

import { Pool } from 'pg';
import { logger } from '../services/logger.js';

const BATTERY_URL = process.env.BATTERY_URL || 'http://localhost:8087';
const DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

const pool = new Pool({ connectionString: DATABASE_URL });

/**
 * Collect UX feedback from the database
 */
async function collectUXFeedback(): Promise<
  Array<{ app_id: string; rating: number; category: string; feedback_text: string | null }>
> {
  try {
    const result = await pool.query(
      `SELECT app_id, rating, category, feedback_text
       FROM ux_feedback
       WHERE created_at > NOW() - INTERVAL '7 days'
       ORDER BY created_at DESC`
    );

    logger.info('[Predictor Training] Collected UX feedback', { count: result.rows.length });
    return result.rows;
  } catch (error) {
    logger.error('[Predictor Training] Failed to collect UX feedback', error);
    return [];
  }
}

/**
 * Collect training pairs from domain_capability_pairs
 */
async function collectTrainingPairs(): Promise<
  Array<{ prompt_text: string; domain: string; capabilities: string[] }>
> {
  try {
    const result = await pool.query(
      `SELECT prompt_text, domain, capabilities
       FROM domain_capability_pairs
       WHERE created_at > NOW() - INTERVAL '30 days'
       ORDER BY created_at DESC
       LIMIT 1000`
    );

    logger.info('[Predictor Training] Collected training pairs', { count: result.rows.length });
    return result.rows;
  } catch (error) {
    logger.error('[Predictor Training] Failed to collect training pairs', error);
    return [];
  }
}

/**
 * Send training data to battery sidecar
 */
async function sendToBattery(domain: string, data: unknown): Promise<boolean> {
  try {
    const response = await fetch(`${BATTERY_URL}/api/v1/battery/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        domain,
        query: 'predictor_training',
        output: data,
        dedup_key: `predictor_training_${Date.now()}`,
      }),
    });

    if (!response.ok) {
      logger.warn('[Predictor Training] Battery rejected data', { status: response.status });
      return false;
    }

    logger.info('[Predictor Training] Data sent to battery', { domain });
    return true;
  } catch (error) {
    logger.error('[Predictor Training] Failed to send to battery', error);
    return false;
  }
}

/**
 * Refresh materialized view
 */
async function refreshMaterializedView(): Promise<boolean> {
  try {
    await pool.query('SELECT refresh_mv_app_ux_ratings()');
    logger.info('[Predictor Training] Materialized view refreshed');
    return true;
  } catch (error) {
    logger.error('[Predictor Training] Failed to refresh materialized view', error);
    return false;
  }
}

/**
 * Main training job
 */
export async function runPredictorTrainingJob(): Promise<void> {
  logger.info('[Predictor Training] Starting nightly training job');

  // Step 1: Collect UX feedback
  const uxFeedback = await collectUXFeedback();

  if (uxFeedback.length > 0) {
    await sendToBattery('studio_ux_feedback', {
      feedback_count: uxFeedback.length,
      avg_rating: uxFeedback.reduce((sum, f) => sum + f.rating, 0) / uxFeedback.length,
      by_category: uxFeedback.reduce(
        (acc, f) => {
          acc[f.category] = (acc[f.category] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>
      ),
    });
  }

  // Step 2: Collect training pairs
  const trainingPairs = await collectTrainingPairs();

  if (trainingPairs.length > 0) {
    await sendToBattery('studio_capability_training', {
      pair_count: trainingPairs.length,
      domains: [...new Set(trainingPairs.map((p) => p.domain))],
      avg_capabilities_per_pair:
        trainingPairs.reduce((sum, p) => sum + p.capabilities.length, 0) / trainingPairs.length,
    });
  }

  // Step 3: Refresh materialized view
  await refreshMaterializedView();

  logger.info('[Predictor Training] Job completed');
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runPredictorTrainingJob()
    .then(() => {
      logger.info('[Predictor Training] Exiting');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('[Predictor Training] Job failed', error);
      process.exit(1);
    });
}
