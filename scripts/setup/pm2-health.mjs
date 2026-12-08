export function isHealthyScheduledIdle(processInfo) {
  const env = processInfo?.pm2_env;
  return (
    env?.status === 'stopped' &&
    env.autorestart === false &&
    typeof env.cron_restart === 'string' &&
    env.cron_restart.trim().length > 0 &&
    env.exit_code === 0
  );
}
