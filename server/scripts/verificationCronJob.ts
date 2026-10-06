/**
 * Verification Codes Cleanup Cron Job
 *
 * Purpose:
 * - Clean up expired verification codes periodically
 * - Run daily to remove codes expired more than 24 hours ago
 * - Can be scheduled via cron or Railway cron jobs
 */

import { cleanupExpiredCodes } from '../services/verificationCodeService.js';
import { logger } from '../services/logger.js';

async function runCleanup() {
  try {
    logger.info('[VerificationCron] Starting verification codes cleanup...');

    const result = await cleanupExpiredCodes();

    if (result.success) {
      logger.info(
        `[VerificationCron] ✅ Cleanup completed successfully. Deleted: ${result.deletedCount || 'unknown'} codes`
      );
    } else {
      logger.error(`[VerificationCron] ❌ Cleanup failed: ${result.error}`);
    }

    process.exit(0);
  } catch (error: any) {
    logger.error(`[VerificationCron] ❌ Unexpected error: ${error.message}`);
    process.exit(1);
  }
}

runCleanup();
