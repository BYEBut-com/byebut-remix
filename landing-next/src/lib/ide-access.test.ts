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
    delete process.env.ENABLE_INTERNAL_IDE;
    delete process.env.INTERNAL_IDE_ADMIN_IDS;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('permite loopback en desarrollo sin sesión', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    await expect(authorizeIDEAccess(new Headers({ host: '[::1]:3000' }))).resolves.toEqual({
      allowed: true,
      status: 200,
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

  it('mantiene deshabilitado el IDE en producción por defecto', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'public-key';

    await expect(
      authorizeIDEAccess(new Headers({ host: 'ide.example.com' }), 'session-token'),
    ).resolves.toEqual({ allowed: false, status: 404 });
    expect(getUser).not.toHaveBeenCalled();
  });

  it('requiere un rol administrativo en app_metadata en producción', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.ENABLE_INTERNAL_IDE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'public-key';
    getUser.mockResolvedValue({
      data: { user: { id: 'admin-id', app_metadata: { role: 'admin' } } },
      error: null,
    });

    await expect(
      authorizeIDEAccess(new Headers({ host: 'ide.example.com' }), 'session-token'),
    ).resolves.toEqual({ allowed: true, status: 200 });
    expect(getUser).toHaveBeenCalledWith('session-token');
  });

  it('rechaza roles de user_metadata en producción', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.ENABLE_INTERNAL_IDE = 'true';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'public-key';
    getUser.mockResolvedValue({
      data: { user: { id: 'user-id', user_metadata: { role: 'admin' } } },
      error: null,
    });

    await expect(
      authorizeIDEAccess(new Headers({ host: 'ide.example.com' }), 'session-token'),
    ).resolves.toEqual({ allowed: false, status: 403 });
  });
});