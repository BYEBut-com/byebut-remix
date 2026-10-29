import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getUserMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({ auth: { getUser: getUserMock } })),
}));

describe('POST /api/auth/session', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-test-key');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('NODE_ENV', 'test');
    getUserMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sets an HTTP-only cookie only after Supabase verifies the access token', async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: 'user-123' } },
      error: null,
    });
    const { POST } = await import('./route');
    const response = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: 'verified-access-token',
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(response.cookies.get('byebut_session')?.value).toBe('verified-access-token');
    expect(response.cookies.get('byebut_session')?.httpOnly).toBe(true);
    expect(getUserMock).toHaveBeenCalledWith('verified-access-token');
  });

  it('does not set a cookie when Supabase rejects the access token', async () => {
    getUserMock.mockResolvedValue({
      data: { user: null },
      error: new Error('Invalid JWT'),
    });
    const { POST } = await import('./route');
    const response = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: 'invalid-access-token',
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
        }),
      })
    );

    expect(response.status).toBe(401);
    expect(response.cookies.get('byebut_session')).toBeUndefined();
  });

  it('rejects expired sessions before making a Supabase request', async () => {
    const { POST } = await import('./route');
    const response = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: 'expired-access-token',
          expiresAt: Math.floor(Date.now() / 1000) - 1,
        }),
      })
    );

    expect(response.status).toBe(400);
    expect(getUserMock).not.toHaveBeenCalled();
  });
});
