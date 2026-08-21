/**
 * Dunning Cron Job - Process Scheduled Payment Retries
 *
 * Purpose:
 * - Automatically process subscriptions due for retry
 * - Call payment processor to retry failed payments
 * - Update dunning state based on retry results
 * - Should be run periodically (e.g., every hour via cron)
 *
 * Usage:
 * node --import tsx server/scripts/dunningCronJob.ts
 */

import cron from 'node-cron';
import { processScheduledRetries } from '../services/dunningService.js';
import { logger } from '../services/logger.js';

/**
 * Execute dunning retry processing
 */
async function runDunningProcessing() {
  logger.info('[Dunning Cron] Starting scheduled retry processing');
  
  try {
    const result = await processScheduledRetries();
    
    logger.info('[Dunning Cron] Retry processing completed', {
      processed: result.processed,
      successful: result.successful,
      failed: result.failed,
    });
    
    if (result.processed > 0) {
      logger.info('[Dunning Cron] Summary', {
        totalProcessed: result.processed,
        successRate: `${((result.successful / result.processed) * 100).toFixed(1)}%`,
        failureRate: `${((result.failed / result.processed) * 100).toFixed(1)}%`,
      });
    } else {
      logger.info('[Dunning Cron] No subscriptions due for retry');
    }
    
    return {
      success: true,
      processed: result.processed,
      successful: result.successful,
      failed: result.failed,
      successRate: result.processed > 0 ? ((result.successful / result.processed) * 100).toFixed(1) : '0',
      failureRate: result.processed > 0 ? ((result.failed / result.processed) * 100).toFixed(1) : '0',
    };
  } catch (error) {
    logger.error('[Dunning Cron] Error processing retries', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Start the dunning cron job
 * Default schedule: Every hour
 * Can be customized via DUNNING_SCHEDULE environment variable
 */
export function startDunningCron() {
  const schedule = process.env.DUNNING_SCHEDULE || '0 * * * *'; // Default: Every hour
  
  logger.info(`[Dunning Cron] Starting dunning cron job with schedule: ${schedule}`);
  
  // Schedule the dunning processing
  cron.schedule(schedule, async () => {
    try {
      await runDunningProcessing();
    } catch (error) {
      logger.error('[Dunning Cron] Scheduled dunning processing failed:', error);
    }
  });
  
  logger.info('[Dunning Cron] Dunning cron job scheduled successfully');
}

/**
 * Manual trigger for dunning processing (for testing)
 */
export async function manualDunningProcessing(): Promise<any> {
  try {
    logger.info('[Dunning Cron] Manual dunning processing triggered');
    const result = await runDunningProcessing();
    logger.info('[Dunning Cron] Manual dunning processing completed');
    return result;
  } catch (error) {
    logger.error('[Dunning Cron] Manual dunning processing failed:', error);
    throw error;
  }
}

// Run standalone if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runDunningProcessing()
    .then(() => {
      logger.info('[Dunning Cron] Dunning processing finished');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('[Dunning Cron] Dunning processing failed:', error);
      process.exit(1);
    });
}

export default { startDunningCron, manualDunningProcessing, runDunningProcessing };