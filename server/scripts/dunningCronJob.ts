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

import { processScheduledRetries } from '../services/dunningService.js';
import { logger } from '../services/logger.js';

async function main() {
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
    
    process.exit(0);
  } catch (error) {
    logger.error('[Dunning Cron] Error processing retries', error);
    process.exit(1);
  }
}

// Run the cron job
main();