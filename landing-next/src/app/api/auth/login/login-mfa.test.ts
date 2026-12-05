import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { signInMock, getMfaStatusMock, getMfaAdminMock } = vi.hoisted(() => ({
  signInMock: vi.fn(),
  getMfaStatusMock: vi.fn(),
  getMfaAdminMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: { signInWithPassword: signInMock },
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
  id: 'user-mfa-1',
  email: 'mfa@example.com',
  user_metadata: { displayName: 'MFA User', user_type: 'family' },
};

const FAKE_SESSION = {
  access_token: 'supabase-access-token',
  refresh_token: 'supabase-refresh-token',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
};

function loginRequest() {
  return new Request('http://localhost/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'mfa@example.com', password: 'password123' }),
  });
}

describe('POST /api/auth/login — MFA gate', () => {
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

    signInMock.mockReset();
    getMfaStatusMock.mockReset();
    getMfaAdminMock.mockReset();

    signInMock.mockResolvedValue({ data: { user: FAKE_USER, session: FAKE_SESSION }, error: null });
    getMfaAdminMock.mockReturnValue({ from: vi.fn() }); // admin "presente"
    getMfaStatusMock.mockResolvedValue({ totpEnabled: false, smsEnabled: false });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sin MFA habilitado → login normal idéntico (sesión + cookie)', async () => {
    const { POST } = await import('./route');
    const res = await POST(loginRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.mfa_required).toBeUndefined();
    expect(body.token).toBe('supabase-access-token');
    expect(body.userId).toBe('user-mfa-1');
    expect(res.cookies.get('byebut_session')?.value).toBe('supabase-access-token');
  });

  it('preserva espacios iniciales y finales de la contraseña', async () => {
    const request = new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mfa@example.com', password: '  password123  ' }),
    });

    const { POST } = await import('./route');
    await POST(request);

    expect(signInMock).toHaveBeenCalledWith({
      email: 'mfa@example.com',
      password: '  password123  ',
    });
  });

  it('con TOTP habilitado → mfa_required + mfa_token, SIN sesión ni cookie', async () => {
    getMfaStatusMock.mockResolvedValue({ totpEnabled: true, smsEnabled: false });

    const { POST } = await import('./route');
    const res = await POST(loginRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.mfa_required).toBe(true);
    expect(typeof body.mfa_token).toBe('string');
    expect(body.methods).toEqual(['totp', 'recovery']);
    // La sesión NO se emite: sin token ni cookie.
    expect(body.token).toBeUndefined();
    expect(res.cookies.get('byebut_session')).toBeUndefined();
  });

  it('con SMS habilitado → methods incluye sms', async () => {
    getMfaStatusMock.mockResolvedValue({ totpEnabled: false, smsEnabled: true });

    const { POST } = await import('./route');
    const res = await POST(loginRequest());
    const body = await res.json();

    expect(body.mfa_required).toBe(true);
    expect(body.methods).toEqual(['sms']);
  });

  it('sin service-role key → degrada a login normal (fail-open documentado)', async () => {
    getMfaAdminMock.mockReturnValue(null);
    getMfaStatusMock.mockResolvedValue({ totpEnabled: true, smsEnabled: true });

    const { POST } = await import('./route');
    const res = await POST(loginRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.mfa_required).toBeUndefined();
    expect(body.token).toBe('supabase-access-token');
  });

  it('usuario con MFA pero sin secreto de challenge → 503 fail-closed', async () => {
    vi.stubEnv('MFA_CHALLENGE_SECRET', '');
    vi.stubEnv('DEVICE_JWT_SECRET', '');
    getMfaStatusMock.mockResolvedValue({ totpEnabled: true, smsEnabled: false });

    const { POST } = await import('./route');
    const res = await POST(loginRequest());
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(body.success).toBe(false);
    expect(body.mfa_required).toBeUndefined();
    expect(res.cookies.get('byebut_session')).toBeUndefined();
  });

  it('error de Supabase → 401 igual que antes', async () => {
    signInMock.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    });

    const { POST } = await import('./route');
    const res = await POST(loginRequest());
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.success).toBe(false);
    expect(getMfaStatusMock).not.toHaveBeenCalled();
  });
});
