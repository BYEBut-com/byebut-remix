/**
 * Background Job: Process marketing queue every 30 seconds
 * Llamado desde cron o health-check loop
 */

import axios from 'axios';
import logger from '../services/logger.js';

const INTERNAL_QUEUE_TOKEN = process.env.INTERNAL_QUEUE_TOKEN || 'change-me';
const API_URL = process.env.API_URL || 'http://localhost:3002';

export async function processMarketingQueue() {
  try {
    await axios.post(
      `${API_URL}/api/v1/marketing/queue/process`,
      {},
      {
        headers: {
          'x-internal-token': INTERNAL_QUEUE_TOKEN,
        },
        timeout: 60_000,
      }
    );
  } catch (error) {
    logger.error('[Queue Processor] Job failed', {
      error: (error as any).message,
    });
  }
}

// Ejecutar cada 30 segundos
let queueProcessInterval: NodeJS.Timeout | null = null;

export function startQueueProcessor() {
  if (queueProcessInterval) {
    logger.warn('[Queue Processor] Already started');
    return;
  }

  logger.info('[Queue Processor] Starting background job (every 30s)');
  processMarketingQueue(); // Once immediately
  queueProcessInterval = setInterval(processMarketingQueue, 30_000); // Then every 30s
}

export function stopQueueProcessor() {
  if (queueProcessInterval) {
    clearInterval(queueProcessInterval);
    queueProcessInterval = null;
    logger.info('[Queue Processor] Stopped');
  }
}
