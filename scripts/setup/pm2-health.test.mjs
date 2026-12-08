import assert from 'node:assert/strict';
import test from 'node:test';
import { isHealthyScheduledIdle } from './pm2-health.mjs';

test('a successful one-shot cron job is healthy while waiting for its next run', () => {
  assert.equal(
    isHealthyScheduledIdle({
      pm2_env: {
        status: 'stopped',
        autorestart: false,
        cron_restart: '0 4 * * 0',
        exit_code: 0,
      },
    }),
    true,
  );
});

test('failed or unscheduled stopped processes remain unhealthy', () => {
  assert.equal(
    isHealthyScheduledIdle({
      pm2_env: {
        status: 'stopped',
        autorestart: false,
        cron_restart: '0 4 * * 0',
        exit_code: 1,
      },
    }),
    false,
  );
  assert.equal(
    isHealthyScheduledIdle({ pm2_env: { status: 'stopped', autorestart: false } }),
    false,
  );
});
