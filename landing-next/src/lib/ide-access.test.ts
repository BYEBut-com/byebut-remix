import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser } }),
}));

import { authorizeIDEAccess } from './ide-access';

describe('authorizeIDEAccess', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('permite loopback en desarrollo sin sesión', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    await expect(authorizeIDEAccess(new Headers({ host: '[::1]:3000' }))).resolves.toEqual({
      allowed: true,
      status: 401,
    });
    expect(getUser).not.toHaveBeenCalled();
  });

  it('deniega un host remoto si no hay Supabase configurado', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    await expect(authorizeIDEAccess(new Headers({ host: '192.0.2.10:3000' }))).resolves.toEqual({
      allowed: false,
      status: 503,
    });
  });

  it('valida la sesión en producción', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'public-key';
    getUser.mockResolvedValue({ data: { user: { id: 'user-id' } }, error: null });

    await expect(
      authorizeIDEAccess(new Headers({ host: 'ide.example.com' }), 'session-token'),
    ).resolves.toEqual({ allowed: true, status: 401 });
    expect(getUser).toHaveBeenCalledWith('session-token');
  });
});