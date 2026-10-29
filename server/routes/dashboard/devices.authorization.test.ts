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
  verifyDeviceJWTMiddleware: vi.fn(() => (_req: Request, _res: unknown, next: () => void) => next()),
}));
vi.mock('../../lib/redis', () => ({ cacheSet: vi.fn() }));
vi.mock('../../services/logger', () => ({
  logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock('../../index', () => ({ rustBridge: { analyzeLocalAi: vi.fn() } }));

import { supabaseAdmin as devicesDb } from '../../lib/supabase-server';
import devicesRouter from './devices.js';

function queryResult(result: { data: unknown; error: unknown }) {
  const query: Record<string, unknown> = {};
  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.maybeSingle = vi.fn().mockResolvedValue(result);
  query.single = vi.fn().mockResolvedValue(result);
  return query;
}

function createApp(userId: string) {
  const app = express();
  app.use((req, _res, next) => {
    (req as Request & { user: { id: string } }).user = { id: userId };
    next();
  });
  app.use('/', devicesRouter);
  return app;
}

describe('dashboard device authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('denies a device request when the authenticated user is not its owner or account member', async () => {
    const deviceLookup = queryResult({
      data: {
        owner_id: '550e8400-e29b-41d4-a716-446655440010',
        account_id: '550e8400-e29b-41d4-a716-446655440020',
      },
      error: null,
    });
    const membershipLookup = queryResult({ data: null, error: null });
    vi.mocked(devicesDb.from)
      .mockReturnValueOnce(deviceLookup as never)
      .mockReturnValueOnce(membershipLookup as never);

    const response = await request(
      createApp('550e8400-e29b-41d4-a716-446655440030')
    ).get('/device-private');

    expect(response.status).toBe(403);
    expect(devicesDb.from).toHaveBeenCalledTimes(2);
    expect(devicesDb.from).toHaveBeenCalledWith('account_members');
  });

  it('allows the device owner to read the device without an account lookup', async () => {
    const deviceLookup = queryResult({
      data: {
        owner_id: '550e8400-e29b-41d4-a716-446655440030',
        account_id: null,
      },
      error: null,
    });
    const deviceDetails = queryResult({
      data: { device_id: 'device-owned', owner_id: '550e8400-e29b-41d4-a716-446655440030' },
      error: null,
    });
    vi.mocked(devicesDb.from)
      .mockReturnValueOnce(deviceLookup as never)
      .mockReturnValueOnce(deviceDetails as never);

    const response = await request(
      createApp('550e8400-e29b-41d4-a716-446655440030')
    ).get('/device-owned');

    expect(response.status).toBe(200);
    expect(devicesDb.from).toHaveBeenCalledTimes(2);
  });
});
