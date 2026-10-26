import assert from 'node:assert/strict';
import test from 'node:test';

import { prepareLocalEnvironment } from './local-env.mjs';

test('uses ephemeral local-only credentials by default', () => {
  const environment = prepareLocalEnvironment({
    DATABASE_URL: 'postgres://remote.example/app',
    SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'real-service-key',
  });

  assert.match(
    environment.DATABASE_URL,
    /^postgres:\/\/byebut:local-dev-only@127\.0\.0\.1:5432\//
  );
  assert.equal(environment.SUPABASE_URL, 'http://127.0.0.1:54321');
  assert.notEqual(environment.SUPABASE_SERVICE_ROLE_KEY, 'real-service-key');
  assert.equal(environment.JWT_SECRET.length, 43);
  assert.equal(environment.SWARM_ENCRYPTION_KEY.length, 64);
  assert.equal(environment.FORCE_SIMULATION_MODE, 'true');
});

test('preserves configured credentials only with explicit remote-service opt-in', () => {
  const source = {
    BYEBUT_ALLOW_REMOTE_DEV_SERVICES: 'true',
    DATABASE_URL: 'postgres://staging.example/app',
    SUPABASE_URL: 'https://staging.supabase.co',
    JWT_SECRET: 'staging-secret',
  };

  assert.deepEqual(prepareLocalEnvironment(source), source);
});
