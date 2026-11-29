import { afterEach, describe, expect, it, vi } from 'vitest';

const localCredentials = {
  JWT_SECRET: 'j'.repeat(40),
  DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_ANON_KEY: 'a'.repeat(32),
  SUPABASE_SERVICE_ROLE_KEY: 's'.repeat(40),
  SWARM_ENCRYPTION_KEY: 'e'.repeat(40),
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('SecretManager local Supabase URL validation', () => {
  it('accepts loopback HTTP Supabase in development', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('RAILWAY_ENVIRONMENT', '');
    for (const [name, value] of Object.entries(localCredentials)) vi.stubEnv(name, value);

    const { secretManager } = await import('./secretManager.js');

    expect(secretManager.initialize()).toBe(true);
  });

  it('rejects loopback HTTP Supabase in production', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RAILWAY_ENVIRONMENT', '');
    for (const [name, value] of Object.entries(localCredentials)) vi.stubEnv(name, value);

    const { secretManager } = await import('./secretManager.js');

    expect(secretManager.initialize()).toBe(false);
    expect(secretManager.getValidationErrors()).toContain(
      'Invalid secret format: Supabase URL (SUPABASE_URL)'
    );
  });
});
