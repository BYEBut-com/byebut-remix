/**
 * Verification Codes Cleanup Cron Job
 *
 * Purpose:
 * - Clean up expired verification codes periodically
 * - Daily cadence: removes codes expired more than 24 hours ago
 *
 * Wired in-app: `startVerificationCleanupCron()` corre desde index.ts
 * (backgroundJobsEnabled). El entrypoint one-shot de abajo se mantiene
 * para el npm script `verification:cron` (scheduler externo/manual).
 */

import { cleanupExpiredCodes } from '../services/verificationCodeService.js';
import { logger } from '../services/logger.js';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export async function runVerificationCleanup(): Promise<boolean> {
  try {
    logger.info('[VerificationCron] Starting verification codes cleanup...');

    const result = await cleanupExpiredCodes();

    if (result.success) {
      logger.info(
        `[VerificationCron] ✅ Cleanup completed successfully. Deleted: ${result.deletedCount || 'unknown'} codes`
      );
      return true;
    }

    logger.error(`[VerificationCron] ❌ Cleanup failed: ${result.error}`);
    return false;
  } catch (error: any) {
    logger.error(`[VerificationCron] ❌ Unexpected error: ${error.message}`);
    return false;
  }
}

/**
 * Start recurring cleanup — corrida inicial ~1min después del boot y
 * luego cada 24h. Errores se loguean y no frenan el intervalo.
 */
export function startVerificationCleanupCron(): void {
  setTimeout(() => {
    runVerificationCleanup().catch((err) =>
      logger.error('[VerificationCron] Initial run error:', err)
    );
  }, 60_000);

  setInterval(() => {
    runVerificationCleanup().catch((err) =>
      logger.error('[VerificationCron] Interval run error:', err)
    );
  }, TWENTY_FOUR_HOURS_MS);

  logger.info('[VerificationCron] Scheduled verification codes cleanup (every 24h)');
}

// One-shot entrypoint (npm run verification:cron / scheduler externo).
if (import.meta.url === `file://${process.argv[1]}`) {
  runVerificationCleanup()
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch(() => process.exit(1));
}
