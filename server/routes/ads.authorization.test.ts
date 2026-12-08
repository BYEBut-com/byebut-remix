import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: mocks.from },
  verifySupabaseToken: vi.fn(),
}));

import adsRouter from './ads.js';

const app = express();
app.use(express.json());
app.use('/api/v1/ads', adsRouter);

function makeMembershipQuery(result: { data: unknown; error: unknown }) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    not: vi.fn(() => query),
    maybeSingle: vi.fn(async () => result),
  };
  return query;
}

describe('Ads organization authorization', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('rejects unauthenticated requests outside development', async () => {
    process.env.NODE_ENV = 'test';

    const response = await request(app).get(
      '/api/v1/ads/campaigns?org_id=550e8400-e29b-41d4-a716-446655440001'
    );

    expect(response.status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('rejects users without an accepted organization membership', async () => {
    process.env.NODE_ENV = 'development';
    const membershipQuery = makeMembershipQuery({ data: null, error: null });
    mocks.from.mockReturnValue(membershipQuery);

    const response = await request(app).get(
      '/api/v1/ads/campaigns?org_id=550e8400-e29b-41d4-a716-446655440001'
    );

    expect(response.status).toBe(403);
    expect(membershipQuery.not).toHaveBeenCalledWith('accepted_at', 'is', null);
  });

  it('lists campaigns for an accepted organization member', async () => {
    process.env.NODE_ENV = 'development';
    const membershipQuery = makeMembershipQuery({
      data: { role: 'member' },
      error: null,
    });
    const campaignQuery = {
      select: vi.fn(() => campaignQuery),
      eq: vi.fn(() => campaignQuery),
      order: vi.fn(async () => ({ data: [], error: null })),
    };
    mocks.from.mockImplementation((table: string) =>
      table === 'organization_members' ? membershipQuery : campaignQuery
    );

    const response = await request(app).get(
      '/api/v1/ads/campaigns?org_id=550e8400-e29b-41d4-a716-446655440001'
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ campaigns: [] });
    expect(campaignQuery.eq).toHaveBeenCalledWith(
      'org_id',
      '550e8400-e29b-41d4-a716-446655440001'
    );
  });

  it('rejects malformed campaign data before querying the database', async () => {
    process.env.NODE_ENV = 'development';

    const response = await request(app).post('/api/v1/ads/campaigns').send({
      org_id: 'not-a-uuid',
      name: '',
      budget_usd: 0,
      start_date: '2026-02-31',
      end_date: '2026-01-01',
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Invalid campaign data');
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
