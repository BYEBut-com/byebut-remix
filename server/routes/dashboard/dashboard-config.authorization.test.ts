import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFrom, mockSelect, mockEq, mockMaybeSingle, mockCacheGet, mockCacheSet } = vi.hoisted(
  () => ({
    mockFrom: vi.fn(),
    mockSelect: vi.fn(),
    mockEq: vi.fn(),
    mockMaybeSingle: vi.fn(),
    mockCacheGet: vi.fn(),
    mockCacheSet: vi.fn(),
  })
);

vi.mock('../../lib/supabase-server', () => ({
  supabaseAdmin: { from: mockFrom },
}));
vi.mock('../../lib/redis', () => ({
  cacheGet: mockCacheGet,
  cacheSet: mockCacheSet,
  cacheDelete: vi.fn(),
}));
vi.mock('../../services/logger', () => ({
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

import dashboardConfigRouter from './dashboard-config';

const accountId = '550e8400-e29b-41d4-a716-446655440000';

function makeQuery(table: string, data: unknown) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    gte: vi.fn(),
    lte: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    then: (
      resolve: (value: { data: unknown; error: null }) => unknown,
      reject: (error: unknown) => unknown
    ) => Promise.resolve({ data, error: null }).then(resolve, reject),
  };
  query.select.mockImplementation((column: string) => {
    if (table === 'carbon_logs') selectedCarbonColumns.push(column);
    return query;
  });
  query.eq.mockReturnValue(query);
  query.in.mockReturnValue(query);
  query.gte.mockReturnValue(query);
  query.lte.mockReturnValue(query);
  query.order.mockReturnValue(query);
  query.limit.mockReturnValue(query);
  return query;
}

const selectedCarbonColumns: string[] = [];

describe('dashboard config account authorization', () => {
  beforeEach(() => {
    selectedCarbonColumns.length = 0;
    mockCacheGet.mockReset().mockResolvedValue(null);
    mockCacheSet.mockReset().mockResolvedValue(undefined);
    mockFrom.mockReset();
    mockSelect.mockReset().mockReturnThis();
    mockEq.mockReset().mockReturnThis();
    mockMaybeSingle.mockReset().mockResolvedValue({ data: null, error: null });
    mockFrom.mockReturnValue({
      select: mockSelect,
      eq: mockEq,
      maybeSingle: mockMaybeSingle,
    });
  });

  it.each([
    ['GET config', 'get', `/?account_id=${accountId}`],
    ['GET stats', 'get', `/stats?account_id=${accountId}`],
    ['PUT widget layout', 'put', '/widgets'],
  ])('rejects a non-member before serving %s', async (_name, method, path) => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, { user: { id: '550e8400-e29b-41d4-a716-446655440001' } });
      next();
    });
    app.use('/', dashboardConfigRouter);

    const response =
      method === 'put'
        ? await request(app).put(path).send({ account_id: accountId, layout: [] })
        : await request(app).get(path);

    expect(response.status).toBe(403);
    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith('account_members');
    expect(mockEq).toHaveBeenCalledWith('user_id', '550e8400-e29b-41d4-a716-446655440001');
  });

  it('authorizes PUT using the body account_id, not a query account_id', async () => {
    const otherAccountId = '550e8400-e29b-41d4-a716-446655440009';
    mockMaybeSingle.mockImplementation(async () => {
      const accountFilter = mockEq.mock.calls.find(([column]) => column === 'account_id')?.[1];
      return accountFilter === accountId
        ? { data: { account_id: accountId }, error: null }
        : { data: null, error: null };
    });

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, { user: { id: '550e8400-e29b-41d4-a716-446655440001' } });
      next();
    });
    app.use('/', dashboardConfigRouter);

    const response = await request(app)
      .put(`/widgets?account_id=${accountId}`)
      .send({ account_id: otherAccountId, layout: [] });

    expect(response.status).toBe(403);
    expect(mockEq).toHaveBeenCalledWith('account_id', otherAccountId);
  });

  it('aggregates carbon_logs per member user and returns the weekly/monthly DTO', async () => {
    const memberUserId = 'user-member-1';
    const day = 864e5;
    const now = Date.now();
    // account_members se consulta dos veces: maybeSingle (auth middleware)
    // y await directo (handler → memberUserIds para agregados user-keyed).
    const membershipQuery = makeQuery('account_members', [{ user_id: memberUserId }]);
    membershipQuery.maybeSingle.mockResolvedValue({ data: { account_id: accountId }, error: null });
    const devicesQuery = makeQuery('devices_unified', []);
    // 1250g hace 1 día (semana) + 3250g hace 20 días (solo mes) → 1.25 / 4.5 kg.
    const carbonQuery = makeQuery('carbon_logs', [
      { co2_grams: 1250, created_at: new Date(now - 1 * day).toISOString() },
      { co2_grams: 3250, created_at: new Date(now - 20 * day).toISOString() },
    ]);
    const screenQuery = makeQuery('screen_time_logs', []);
    const pointsQuery = makeQuery('eco_points_transactions', null);
    mockFrom.mockImplementation((table: string) => {
      if (table === 'account_members') return membershipQuery;
      if (table === 'devices_unified') return devicesQuery;
      if (table === 'carbon_logs') return carbonQuery;
      if (table === 'screen_time_logs') return screenQuery;
      if (table === 'eco_points_transactions') return pointsQuery;
      throw new Error(`Unexpected table ${table}`);
    });

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, { user: { id: '550e8400-e29b-41d4-a716-446655440001' } });
      next();
    });
    app.use('/', dashboardConfigRouter);

    const response = await request(app).get(`/stats?account_id=${accountId}`);

    expect(response.status).toBe(200);
    expect(response.body.carbon).toEqual({ weekKg: 1.25, monthKg: 4.5 });
    expect(selectedCarbonColumns).toEqual(['co2_grams, created_at']);
  });
});
