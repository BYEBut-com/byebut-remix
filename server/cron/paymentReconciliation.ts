/**
 * Cron Job Scheduler for Payment Reconciliation
 *
 * Runs the daily reconciliation job at configured schedule
 * Default: 3:00 AM UTC daily
 */

import cron from 'node-cron';
import { runDailyReconciliation } from '../services/paymentReconciliation.js';
import { logger } from '../services/logger.js';

let reconciliationJob: ReturnType<typeof cron.schedule> | null = null;

/**
 * Start the payment reconciliation cron job
 */
export function startPaymentReconciliationCron(): ReturnType<typeof cron.schedule> {
  const schedule = process.env.RECONCILIATION_SCHEDULE || '0 3 * * *'; // 3 AM UTC daily

  logger.info('[Cron] Starting payment reconciliation scheduler', {
    schedule,
  });

  reconciliationJob = cron.schedule(
    schedule,
    async () => {
      try {
        logger.info('[Cron:Reconciliation] ⏱️  Scheduled reconciliation triggered');
        const result = await runDailyReconciliation();

        logger.info('[Cron:Reconciliation] ✅ Scheduled reconciliation completed', {
          ...result,
        });
      } catch (error) {
        logger.error('[Cron:Reconciliation] ❌ Scheduled reconciliation failed', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
      }
    },
    {
      timezone: 'UTC',
    }
  );

  logger.info('[Cron] Payment reconciliation scheduler started successfully');

  return reconciliationJob;
}

/**
 * Stop the payment reconciliation cron job (for graceful shutdown)
 */
export function stopPaymentReconciliationCron(): void {
  if (reconciliationJob) {
    reconciliationJob.stop();
    logger.info('[Cron] Payment reconciliation scheduler stopped');
  }
}

/**
 * Get the current cron job (for testing or status checks)
 */
export function getPaymentReconciliationCron(): ReturnType<typeof cron.schedule> | null {
  return reconciliationJob;
}
