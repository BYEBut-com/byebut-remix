import assert from 'node:assert/strict';
import test from 'node:test';

import { prepareLocalEnvironment } from './local-env.mjs';

test('uses ephemeral local-only credentials by default', () => {
  const environment = prepareLocalEnvironment({
    POSTGRES_PASSWORD: 'local-test-password',
    DATABASE_URL: 'postgres://remote.example/app',
    SUPABASE_URL: 'https://project.supabase.co',
    NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'remote-publishable-key',
    NEXT_PUBLIC_API_URL: 'https://api.example.test',
    NEXT_PUBLIC_RUST_SIDECAR_URL: 'https://rust.example.test',
    NEXT_PUBLIC_AGENT_URL: 'https://agent.example.test',
    NEXT_PUBLIC_CRM_ENABLED: 'true',
    NEXT_PUBLIC_CRM_PROVIDER: 'hubspot',
    NEXT_PUBLIC_CRM_API_KEY: 'remote-crm-key',
    CDN_URL: 'https://cdn.example.test',
    R2_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
    R2_ACCESS_KEY_ID: 'remote-r2-key',
    R2_SECRET_ACCESS_KEY: 'remote-r2-secret',
    REDIS_URL: 'redis://remote.example.test',
    SUPABASE_SERVICE_ROLE_KEY: 'real-service-key',
    MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-production-token',
    MERCADOPAGO_PUBLIC_KEY: 'APP_USR-production-key',
    MERCADOPAGO_APP_ID: 'production-app-id',
    MERCADOPAGO_APP_SECRET: 'production-app-secret',
    MERCADOPAGO_WEBHOOK_SECRET: 'production-webhook-secret',
    OPENAI_API_KEY: 'provider-key',
    GROQ_API_KEY: 'provider-key',
    DEEPSEEK_API_KEY: 'provider-key',
    DEEPSEEK_API_BASE_URL: 'https://provider.example',
    LLM_API_URL: 'https://provider.example',
    GEMINI_API_KEY: 'provider-key',
    SENDGRID_API_KEY: 'provider-key',
    TWILIO_AUTH_TOKEN: 'provider-key',
    STRIPE_SECRET_KEY: 'provider-key',
    BRAVE_SEARCH_API_KEY: 'provider-key',
    DEEPSEEK_LOCAL_ENABLED: 'true',
    DEEPSEEK_LOCAL_DOWNLOAD: 'true',
  });

  assert.equal(
    environment.DATABASE_URL,
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
  );
  assert.equal(environment.DB_HOST, '127.0.0.1');
  assert.equal(environment.DB_PORT, '54322');
  assert.equal(environment.DB_NAME, 'postgres');
  assert.equal(environment.DB_USER, 'postgres');
  assert.equal(environment.DB_PASSWORD, 'postgres');
  assert.equal(environment.SUPABASE_URL, 'http://127.0.0.1:54321');
  assert.equal(environment.NEXT_PUBLIC_SUPABASE_URL, 'http://127.0.0.1:54321');
  // Keys must be real Supabase credentials (JWT or sb_*), never random hex.
  assert.match(environment.SUPABASE_ANON_KEY, /^(eyJ|sb_publishable_)/);
  assert.match(environment.SUPABASE_SERVICE_ROLE_KEY, /^(eyJ|sb_secret_)/);
  assert.equal(environment.NEXT_PUBLIC_SUPABASE_ANON_KEY, environment.SUPABASE_ANON_KEY);
  assert.ok(environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.length > 0);
  assert.equal(environment.NEXT_PUBLIC_API_URL, 'http://127.0.0.1:3002');
  assert.equal(environment.NEXT_PUBLIC_RUST_SIDECAR_URL, 'http://127.0.0.1:8080');
  assert.equal(environment.NEXT_PUBLIC_AGENT_URL, '');
  assert.equal(environment.NEXT_PUBLIC_CRM_ENABLED, 'false');
  assert.equal(environment.NEXT_PUBLIC_CRM_PROVIDER, 'none');
  assert.equal(environment.NEXT_PUBLIC_CRM_API_KEY, '');
  assert.equal(environment.CDN_URL, '');
  assert.equal(environment.R2_ENDPOINT, 'http://127.0.0.1:9000');
  assert.equal(environment.R2_ACCESS_KEY_ID, '');
  assert.equal(environment.R2_SECRET_ACCESS_KEY, '');
  assert.equal(environment.REDIS_URL, '');
  assert.notEqual(environment.SUPABASE_SERVICE_ROLE_KEY, 'real-service-key');
  assert.equal(environment.JWT_SECRET.length, 43);
  assert.equal(environment.SWARM_ENCRYPTION_KEY.length, 64);
  assert.equal(environment.FORCE_SIMULATION_MODE, 'true');
  assert.equal(environment.BYEBUT_MERCADOPAGO_MODE, 'simulation');
  assert.equal(environment.USE_DYNAMIC_MERCADOPAGO_TOKEN, 'false');
  assert.equal(environment.MERCADOPAGO_ACCESS_TOKEN, 'SIMULATION_TOKEN');
  assert.equal(environment.MERCADOPAGO_PUBLIC_KEY, 'SIMULATION_PUBLIC_KEY');
  assert.equal(environment.MERCADOPAGO_APP_ID, '');
  assert.equal(environment.MERCADOPAGO_APP_SECRET, '');
  assert.equal(environment.MERCADOPAGO_WEBHOOK_SECRET, '');
  assert.equal(environment.LLM_PROVIDER, 'auto');
  assert.equal(environment.DEEPSEEK_LOCAL_ENABLED, 'false');
  assert.equal(environment.DEEPSEEK_LOCAL_DOWNLOAD, 'false');
  for (const name of [
    'OPENAI_API_KEY',
    'GROQ_API_KEY',
    'DEEPSEEK_API_KEY',
    'DEEPSEEK_API_BASE_URL',
    'LLM_API_URL',
    'GEMINI_API_KEY',
    'SENDGRID_API_KEY',
    'TWILIO_AUTH_TOKEN',
    'STRIPE_SECRET_KEY',
    'BRAVE_SEARCH_API_KEY',
  ]) {
    assert.equal(environment[name], '');
  }
});

test('allows Mercado Pago test mode only with test credentials', () => {
  const source = {
    BYEBUT_MERCADOPAGO_MODE: 'test',
    POSTGRES_PASSWORD: 'local-test-password',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-local-access-token',
    MERCADOPAGO_PUBLIC_KEY: 'TEST-local-public-key',
    MERCADOPAGO_WEBHOOK_SECRET: 'local-test-webhook-secret',
  };

  const environment = prepareLocalEnvironment(source);

  assert.equal(environment.FORCE_SIMULATION_MODE, 'false');
  assert.equal(environment.BYEBUT_MERCADOPAGO_MODE, 'test');
  assert.equal(environment.MERCADOPAGO_ACCESS_TOKEN, source.MERCADOPAGO_ACCESS_TOKEN);
  assert.equal(environment.USE_DYNAMIC_MERCADOPAGO_TOKEN, 'false');
  assert.equal(
    environment.DATABASE_URL,
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
  );
});

test('requires a URL-safe local Postgres password', () => {
  assert.throws(
    () => prepareLocalEnvironment({ DATABASE_URL: 'postgres://remote.example/app' }),
    /requires POSTGRES_PASSWORD/
  );
  assert.throws(
    () =>
      prepareLocalEnvironment({
        POSTGRES_PASSWORD: 'not/a/url-safe/password',
      }),
    /requires POSTGRES_PASSWORD/
  );
});

test('rejects production credentials in local Mercado Pago test mode', () => {
  assert.throws(
    () =>
      prepareLocalEnvironment({
        BYEBUT_MERCADOPAGO_MODE: 'test',
        MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-production-token',
        MERCADOPAGO_PUBLIC_KEY: 'APP_USR-production-key',
        MERCADOPAGO_WEBHOOK_SECRET: 'test-secret',
      }),
    /only accepts TEST-/
  );
});

test('rejects incomplete Mercado Pago test credentials', () => {
  assert.throws(
    () =>
      prepareLocalEnvironment({
        BYEBUT_MERCADOPAGO_MODE: 'test',
        MERCADOPAGO_ACCESS_TOKEN: 'TEST-local-access-token',
        MERCADOPAGO_PUBLIC_KEY: 'TEST-local-public-key',
      }),
    /MERCADOPAGO_WEBHOOK_SECRET/
  );
});

test('rejects unsupported Mercado Pago modes for local runs', () => {
  assert.throws(
    () => prepareLocalEnvironment({ BYEBUT_MERCADOPAGO_MODE: 'production' }),
    /must be "simulation" or "test"/
  );
});

test('rejects the remote development services opt-in', () => {
  assert.throws(
    () =>
      prepareLocalEnvironment({
        BYEBUT_ALLOW_REMOTE_DEV_SERVICES: 'true',
      }),
    /Remote development services are disabled/
  );
});

test('keeps data services on loopback while Mercado Pago remains simulated by default', () => {
  const environment = prepareLocalEnvironment({
    POSTGRES_PASSWORD: 'local-test-password',
    DATABASE_URL: 'postgres://staging.example/app',
    SUPABASE_URL: 'https://staging.supabase.co',
    MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-production-token',
    MERCADOPAGO_PUBLIC_KEY: 'APP_USR-production-key',
    MERCADOPAGO_WEBHOOK_SECRET: 'production-webhook-secret',
  });

  assert.equal(
    environment.DATABASE_URL,
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
  );
  assert.equal(environment.SUPABASE_URL, 'http://127.0.0.1:54321');
  assert.equal(environment.FORCE_SIMULATION_MODE, 'true');
  assert.equal(environment.MERCADOPAGO_ACCESS_TOKEN, 'SIMULATION_TOKEN');
  assert.equal(environment.MERCADOPAGO_PUBLIC_KEY, 'SIMULATION_PUBLIC_KEY');
  assert.equal(environment.MERCADOPAGO_WEBHOOK_SECRET, '');
});
