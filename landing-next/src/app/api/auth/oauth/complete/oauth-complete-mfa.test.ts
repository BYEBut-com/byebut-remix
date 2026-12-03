import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getUserMock, getMfaStatusMock, getMfaAdminMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  getMfaStatusMock: vi.fn(),
  getMfaAdminMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: getUserMock },
  })),
}));

vi.mock('@/lib/mfa/admin', () => ({
  getMfaAdminClient: getMfaAdminMock,
}));

vi.mock('@/lib/mfa/service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/mfa/service')>();
  return { ...actual, getMfaStatus: getMfaStatusMock };
});

const FAKE_USER = {
  id: 'user-oauth-1',
  email: 'oauth@example.com',
  user_metadata: { displayName: 'OAuth User', user_type: 'family' },
};

function completeRequest(body: Record<string, unknown> = {}) {
  return new Request('http://localhost/api/auth/oauth/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accessToken: 'oauth-access-token',
      refreshToken: 'oauth-refresh-token',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      ...body,
    }),
  });
}

describe('POST /api/auth/oauth/complete — MFA gate', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    vi.stubEnv('MFA_CHALLENGE_SECRET', 'test-challenge-secret');
    vi.stubEnv('DEVICE_JWT_SECRET', '');
    vi.stubEnv('NODE_ENV', 'test');

    getUserMock.mockReset();
    getMfaStatusMock.mockReset();
    getMfaAdminMock.mockReset();

    getUserMock.mockResolvedValue({ data: { user: FAKE_USER }, error: null });
    getMfaAdminMock.mockReturnValue({ from: vi.fn() }); // admin "presente"
    getMfaStatusMock.mockResolvedValue({ totpEnabled: false, smsEnabled: false });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sin MFA habilitado → login normal idéntico (sesión + cookie)', async () => {
    const { POST } = await import('./route');
    const res = await POST(completeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.mfa_required).toBeUndefined();
    expect(body.token).toBe('oauth-access-token');
    expect(body.refreshToken).toBe('oauth-refresh-token');
    expect(body.userId).toBe('user-oauth-1');
    expect(res.cookies.get('byebut_session')?.value).toBe('oauth-access-token');
  });

  it('con TOTP habilitado → mfa_required + mfa_token, SIN sesión ni cookie', async () => {
    getMfaStatusMock.mockResolvedValue({ totpEnabled: true, smsEnabled: false });

    const { POST } = await import('./route');
    const res = await POST(completeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.mfa_required).toBe(true);
    expect(typeof body.mfa_token).toBe('string');
    expect(body.methods).toEqual(['totp', 'recovery']);
    // La sesión NO se emite: sin token ni cookie byebut_session.
    expect(body.token).toBeUndefined();
    expect(res.cookies.get('byebut_session')?.value).toBe('');
  });

  it('con SMS habilitado → methods incluye sms', async () => {
    getMfaStatusMock.mockResolvedValue({ totpEnabled: false, smsEnabled: true });

    const { POST } = await import('./route');
    const res = await POST(completeRequest());
    const body = await res.json();

    expect(body.mfa_required).toBe(true);
    expect(body.methods).toEqual(['sms']);
  });

  it('access token inválido → 401 y no consulta mfa_settings', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: { message: 'bad jwt' } });

    const { POST } = await import('./route');
    const res = await POST(completeRequest());
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.success).toBe(false);
    expect(getMfaStatusMock).not.toHaveBeenCalled();
  });

  it('body sin tokens → 400', async () => {
    const { POST } = await import('./route');
    const res = await POST(
      new Request('http://localhost/api/auth/oauth/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    );

    expect(res.status).toBe(400);
    expect(getUserMock).not.toHaveBeenCalled();
  });

  it('sin service-role key → degrada a login normal (fail-open documentado)', async () => {
    getMfaAdminMock.mockReturnValue(null);
    getMfaStatusMock.mockResolvedValue({ totpEnabled: true, smsEnabled: true });

    const { POST } = await import('./route');
    const res = await POST(completeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.mfa_required).toBeUndefined();
    expect(body.token).toBe('oauth-access-token');
  });

  it('usuario con MFA pero sin secreto de challenge → 503 fail-closed', async () => {
    vi.stubEnv('MFA_CHALLENGE_SECRET', '');
    vi.stubEnv('DEVICE_JWT_SECRET', '');
    getMfaStatusMock.mockResolvedValue({ totpEnabled: true, smsEnabled: false });

    const { POST } = await import('./route');
    const res = await POST(completeRequest());
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(body.success).toBe(false);
    expect(body.mfa_required).toBeUndefined();
    expect(body.token).toBeUndefined();
    expect(res.cookies.get('byebut_session')).toBeUndefined();
  });
});
