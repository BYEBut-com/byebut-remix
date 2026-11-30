/**
 * Trial End Job - Scheduled Job
 *
 * Corre diariamente para procesar:
 * - Trials por expirar (enviar emails de advertencia)
 * - Trials expirados (auto-charge o conversión a free plan)
 *
 * Se puede ejecutar manualmente o via cron (node-cron, agenda, etc)
 */

import { runTrialAutomationJob } from '../services/trialAutomation.js';
import { logger } from '../services/logger.js';

/**
 * Ejecuta el job de trial automation
 */
export async function executeTrialEndJob(): Promise<void> {
  try {
    logger.info('[TrialEndJob] Starting scheduled trial end job');

    const result = await runTrialAutomationJob();

    logger.info('[TrialEndJob] Job completed successfully:', result);

    // Si hay errores, podríamos enviar alerta a monitoreo
    if (result.errors > 0) {
      logger.warn(`[TrialEndJob] Job completed with ${result.errors} errors`);
    }
  } catch (error) {
    logger.error('[TrialEndJob] Job failed:', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Función para configurar el job con node-cron (si se usa)
 * Ejemplo de uso:
 *
 * import cron from 'node-cron';
 * cron.schedule('0 2 * * *', executeTrialEndJob); // Corre a las 2 AM diariamente
 */
export function scheduleTrialEndJob(cronSchedule: string = '0 2 * * *'): void {
  try {
    // Importación dinámica para no fallar si node-cron no está instalado
    import('node-cron')
      .then((cron) => {
        cron.default.schedule(cronSchedule, executeTrialEndJob, { timezone: 'UTC' });
        logger.info(`[TrialEndJob] Scheduled to run at: ${cronSchedule} (UTC)`);
      })
      .catch((error) => {
        logger.warn('[TrialEndJob] node-cron not available, job not scheduled:', error);
      });
  } catch (error) {
    logger.error('[TrialEndJob] Error scheduling job:', error);
  }
}

// Ejecución directa si se corre el archivo directamente
if (import.meta.url === `file://${process.argv[1]}`) {
  executeTrialEndJob()
    .then(() => {
      logger.info('[TrialEndJob] Manual execution completed');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('[TrialEndJob] Manual execution failed:', error);
      process.exit(1);
    });
}

export default {
  executeTrialEndJob,
  scheduleTrialEndJob,
};
