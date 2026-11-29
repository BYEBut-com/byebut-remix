/**
 * Data Exports Cleanup Cron Job
 *
 * Purpose:
 * - Clean up expired data export files periodically
 * - Daily cadence: removes exports expired more than 7 days ago
 *   (la lógica de expiración vive en el RPC cleanup_expired_data_exports)
 *
 * Wired in-app: `startDataExportsCleanupCron()` corre desde index.ts
 * (backgroundJobsEnabled). El entrypoint one-shot de abajo se mantiene
 * para el npm script `data-exports:cron` (scheduler externo/manual).
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export async function runDataExportsCleanup(): Promise<boolean> {
  try {
    logger.info('[DataExportsCron] Starting data exports cleanup...');

    // Call the cleanup function from the database
    const { data, error } = await supabaseAdmin.rpc('cleanup_expired_data_exports');

    if (error) {
      logger.error(`[DataExportsCron] ❌ Cleanup failed: ${error.message}`);
      return false;
    }

    const deletedCount = data || 0;
    logger.info(
      `[DataExportsCron] ✅ Cleanup completed successfully. Deleted: ${deletedCount} exports`
    );
    return true;
  } catch (error: any) {
    logger.error(`[DataExportsCron] ❌ Unexpected error: ${error.message}`);
    return false;
  }
}

/**
 * Start recurring cleanup — corrida inicial ~1min después del boot y
 * luego cada 24h. Errores se loguean y no frenan el intervalo.
 */
export function startDataExportsCleanupCron(): void {
  setTimeout(() => {
    runDataExportsCleanup().catch((err) =>
      logger.error('[DataExportsCron] Initial run error:', err)
    );
  }, 60_000);

  setInterval(() => {
    runDataExportsCleanup().catch((err) =>
      logger.error('[DataExportsCron] Interval run error:', err)
    );
  }, TWENTY_FOUR_HOURS_MS);

  logger.info('[DataExportsCron] Scheduled data exports cleanup (every 24h)');
}

// One-shot entrypoint (npm run data-exports:cron / scheduler externo).
if (import.meta.url === `file://${process.argv[1]}`) {
  runDataExportsCleanup()
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch(() => process.exit(1));
}
