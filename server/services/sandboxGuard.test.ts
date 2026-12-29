import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertAllowedCommand, buildSandboxedEnv, resolveSandboxPath } from './sandboxGuard';

describe('sandboxGuard', () => {
  const root = path.resolve('/tmp/byebut-sandbox-test');

  it('allows safe relative paths inside sandbox root', () => {
    const resolved = resolveSandboxPath(root, 'src/app/page.tsx');
    expect(resolved).toBe(path.join(root, 'src/app/page.tsx'));
  });

  it('blocks traversal, absolute paths, and null bytes', () => {
    expect(() => resolveSandboxPath(root, '../secret.env')).toThrow(/escape/i);
    expect(() => resolveSandboxPath(root, 'src/../../etc/passwd')).toThrow(/escape/i);
    expect(() => resolveSandboxPath(root, path.resolve('/etc/passwd'))).toThrow(/absolutas/i);
    expect(() => resolveSandboxPath(root, 'ok\0bad.txt')).toThrow(/null/i);
  });

  it('strips secret env vars and keeps only safe defaults', () => {
    const env = buildSandboxedEnv({
      PATH: '/usr/bin',
      NODE_ENV: 'development',
      SUPABASE_SERVICE_ROLE_KEY: 'super-secret',
      DATABASE_URL: 'postgres://user:pass@host/db',
      REDIS_URL: 'redis://secret',
      MERCADOPAGO_ACCESS_TOKEN: 'mp-secret',
      R2_SECRET_ACCESS_KEY: 'r2-secret',
      CUSTOM_PORT: '4001',
    });

    expect(env.PATH).toBe('/usr/bin');
    expect(env.NODE_ENV).toBe('development');
    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.REDIS_URL).toBeUndefined();
    expect(env.MERCADOPAGO_ACCESS_TOKEN).toBeUndefined();
    expect(env.R2_SECRET_ACCESS_KEY).toBeUndefined();
    expect(env.CUSTOM_PORT).toBeUndefined();
  });

  it('enforces command allowlist', () => {
    expect(assertAllowedCommand('node')).toBe('node');
    expect(assertAllowedCommand('npm.cmd')).toBe('npm');
    expect(() => assertAllowedCommand('curl')).toThrow(/bloqueado/i);
    expect(() => assertAllowedCommand('powershell')).toThrow(/bloqueado/i);
  });
});
