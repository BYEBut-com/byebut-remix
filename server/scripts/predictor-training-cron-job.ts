/**
 * Predictor Training Cron Job — Agendado nightly via node-cron
 *
 * Schedules: 02:00 AM (2 AM UYT) for predictor retraining
 *
 * Run: node --import tsx server/scripts/predictor-training-cron-job.ts
 */

import cron from 'node-cron';
import { runPredictorTrainingJob } from './predictor-training-job.js';
import { logger } from '../services/logger.js';

// Schedule: 02:00 AM UYT (UTC-3 = 05:00 UTC)
const CRON_SCHEDULE = '0 5 * * *'; // 5 AM UTC = 2 AM UYT

logger.info('[Predictor Training Cron] Scheduling nightly job', { schedule: CRON_SCHEDULE });

const job = cron.schedule(CRON_SCHEDULE, async () => {
  logger.info('[Predictor Training Cron] Running scheduled job');
  try {
    await runPredictorTrainingJob();
  } catch (error) {
    logger.error('[Predictor Training Cron] Scheduled job failed', error);
  }
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('[Predictor Training Cron] Stopping cron job');
  job.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('[Predictor Training Cron] Stopping cron job');
  job.stop();
  process.exit(0);
});

// Keep process alive for cron (in production, use PM2 or systemd)
if (process.env.NODE_ENV !== 'production') {
  logger.info('[Predictor Training Cron] Running in dev mode - will exit after 1 hour');
  setTimeout(
    () => {
      logger.info('[Predictor Training Cron] Dev timeout reached, exiting');
      job.stop();
      process.exit(0);
    },
    60 * 60 * 1000
  ); // 1 hour
}
