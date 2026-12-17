/**
 * Cron del ECC scrub del ledger $BYE — corre `runByeLedgerScrub`
 * periódicamente (default: cada hora, minuto 17). Schedule por env:
 * BYE_SCRUB_SCHEDULE (cron expr, UTC).
 */

import cron from 'node-cron';
import { runByeLedgerScrub } from '../services/byeLedgerScrub.js';
import { logger } from '../services/logger.js';

let scrubJob: ReturnType<typeof cron.schedule> | null = null;

export function startByeLedgerScrubCron(): ReturnType<typeof cron.schedule> {
  const schedule = process.env.BYE_SCRUB_SCHEDULE || '17 * * * *';

  logger.info('[Cron] Starting $BYE ledger scrub (ECC parity) scheduler', { schedule });

  scrubJob = cron.schedule(
    schedule,
    async () => {
      try {
        const report = await runByeLedgerScrub(24);
        if (!report.ok) {
          logger.error('[Cron:ByeScrub] ECC divergences found — revisión manual requerida', {
            critical: report.findings.filter((f) => f.severity === 'critical').length,
            spends: report.checked_spend_events,
          });
        }
      } catch (error) {
        logger.error('[Cron:ByeScrub] scrub failed', {
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    },
    { timezone: 'UTC' }
  );

  logger.info('[Cron] $BYE ledger scrub scheduler started');
  return scrubJob;
}

export function stopByeLedgerScrubCron(): void {
  scrubJob?.stop();
  scrubJob = null;
}
