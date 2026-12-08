/**
 * Clasificación de procesos PM2 programados (cron_restart + autorestart:false).
 *
 * - isCronJob: proceso que PM2 revive por cron — su estado "stopped" entre
 *   corridas NO significa servicio caído. Una corrida fallida (exit != 0)
 *   se recupera sola en el próximo tick del cron.
 * - isHealthyScheduledIdle: cron esperando el próximo tick con última
 *   corrida limpia (exit 0).
 * - isFailedCronRun: cron cuya ÚLTIMA corrida terminó con error — warn
 *   (revisar logs), no crítico.
 */
export function isCronJob(processInfo) {
  const env = processInfo?.pm2_env;
  return (
    env?.autorestart === false &&
    typeof env.cron_restart === 'string' &&
    env.cron_restart.trim().length > 0
  );
}

export function isHealthyScheduledIdle(processInfo) {
  const env = processInfo?.pm2_env;
  return (
    env?.status === 'stopped' &&
    isCronJob(processInfo) &&
    env.exit_code === 0
  );
}

export function isFailedCronRun(processInfo) {
  const env = processInfo?.pm2_env;
  return (
    env?.status === 'stopped' &&
    isCronJob(processInfo) &&
    env.exit_code !== 0
  );
}
