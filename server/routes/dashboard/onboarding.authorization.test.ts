import express, { type Request } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase-server', () => ({
  supabaseAdmin: { from: vi.fn() },
}));
vi.mock('../../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: vi.fn() },
  verifySupabaseToken: vi.fn(),
}));
vi.mock('../../lib/device-jwt', () => ({
  generateDeviceJWT: vi.fn(),
}));
vi.mock('../../lib/redis', () => ({ cacheInvalidatePattern: vi.fn() }));
vi.mock('../../services/logger', () => ({
  logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { supabaseAdmin } from '../../lib/supabase-server';
import onboardingRouter from './onboarding.js';

function createApp(userId: string) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as Request & { user: { id: string } }).user = { id: userId };
    next();
  });
  app.use('/', onboardingRouter);
  return app;
}

describe('device onboarding authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not register a device from another user onboarding session', async () => {
    const sessionQuery: Record<string, unknown> = {};
    sessionQuery.select = vi.fn(() => sessionQuery);
    sessionQuery.eq = vi.fn(() => sessionQuery);
    sessionQuery.single = vi.fn().mockResolvedValue({
      data: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        account_id: '550e8400-e29b-41d4-a716-446655440002',
        created_by_user_id: '550e8400-e29b-41d4-a716-446655440003',
        status: 'active',
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      },
      error: null,
    });
    vi.mocked(supabaseAdmin.from).mockReturnValue(sessionQuery as never);

    const response = await request(
      createApp('550e8400-e29b-41d4-a716-446655440004')
    )
      .post('/register')
      .send({
        session_token: 'valid-session-token',
        device_uuid: 'hardware-device',
        device_type: 'computer',
      });

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('FORBIDDEN');
    expect(supabaseAdmin.from).toHaveBeenCalledTimes(1);
  });

  it('rejects a session that was already consumed before device creation', async () => {
    const userId = '550e8400-e29b-41d4-a716-446655440004';
    const accountId = '550e8400-e29b-41d4-a716-446655440002';
    const sessionQuery: Record<string, unknown> = {};
    sessionQuery.select = vi.fn(() => sessionQuery);
    sessionQuery.eq = vi.fn(() => sessionQuery);
    sessionQuery.single = vi.fn().mockResolvedValue({
      data: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        account_id: accountId,
        created_by_user_id: userId,
        status: 'active',
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      },
      error: null,
    });

    const membershipQuery: Record<string, unknown> = {};
    membershipQuery.select = vi.fn(() => membershipQuery);
    membershipQuery.eq = vi.fn(() => membershipQuery);
    membershipQuery.maybeSingle = vi.fn().mockResolvedValue({
      data: { account_id: accountId },
      error: null,
    });

    const consumeQuery: Record<string, unknown> = {};
    consumeQuery.update = vi.fn(() => consumeQuery);
    consumeQuery.eq = vi.fn(() => consumeQuery);
    consumeQuery.select = vi.fn(() => consumeQuery);
    consumeQuery.maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });

    vi.mocked(supabaseAdmin.from).mockImplementation((table: string) => {
      if (table === 'account_members') return membershipQuery as never;
      return [sessionQuery, consumeQuery].shift() as never;
    });

    const response = await request(createApp(userId))
      .post('/register')
      .send({
        session_token: 'valid-session-token',
        device_uuid: 'hardware-device',
        device_type: 'computer',
      });

    expect(response.status).toBe(409);
    expect(response.body.error).toBe('SESSION_ALREADY_USED');
    expect(supabaseAdmin.from).not.toHaveBeenCalledWith('devices_unified');
  });
});
