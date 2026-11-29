import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const mocks = vi.hoisted(() => {
  const carbonQuery = {
    select: vi.fn(),
    eq: vi.fn(),
    gte: vi.fn(),
    lt: vi.fn(),
  };
  const certificateQuery = {
    insert: vi.fn(),
    select: vi.fn(),
    single: vi.fn(),
  };
  // Gate de suscripción (feature premium): plan pago activo vigente.
  const subscriptionQuery = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  };
  const organizationQuery = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  };

  return {
    from: vi.fn(),
    carbonQuery,
    certificateQuery,
    subscriptionQuery,
    organizationQuery,
    auditLog: vi.fn(),
  };
});

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: mocks.from },
}));

vi.mock('../middleware/auth.js', () => ({
  extractJWT: () => (_request: any, _response: any, next: any) => next(),
  extractJWTDevBypass: () => (_request: any, _response: any, next: any) => next(),
  authenticateUser: () => (request: any, _response: any, next: any) => {
    Object.assign(request, { user: { id: 'user-a' } });
    next();
  },
  authenticateUserDevBypass: () => (request: any, _response: any, next: any) => {
    Object.assign(request, { user: { id: 'user-a' } });
    next();
  },
}));

vi.mock('../services/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock('../services/auditLogger.js', () => ({
  auditLog: mocks.auditLog,
  extractIp: vi.fn(() => '127.0.0.1'),
}));

// El anclaje on-chain pega al rust-sidecar (:8080); en tests se mockea para
// mantener el contrato hermético (el route trata null como "no anclado").
vi.mock('../services/chainAnchor.js', () => ({
  anchorOnChainAudited: vi.fn(async () => null),
}));

import esgRouter from './esg.js';

const app = express();
app.use(express.json());
app.use('/api/v1/esg', esgRouter);
app.use((error: Error, _request: any, response: any, _next: any) => {
  response.status(500).json({ message: error.message });
});

describe('POST /api/v1/esg/certificate-claim', () => {
  beforeEach(() => {
    mocks.from.mockReset().mockImplementation((table: string) => {
      switch (table) {
        case 'carbon_logs':
          return mocks.carbonQuery;
        case 'subscriptions':
          return mocks.subscriptionQuery;
        case 'organizations':
          return mocks.organizationQuery;
        default:
          return mocks.certificateQuery;
      }
    });

    mocks.carbonQuery.select.mockReset().mockReturnValue(mocks.carbonQuery);
    mocks.carbonQuery.eq.mockReset().mockReturnValue(mocks.carbonQuery);
    mocks.carbonQuery.gte.mockReset().mockReturnValue(mocks.carbonQuery);
    mocks.carbonQuery.lt.mockReset().mockResolvedValue({ data: [], error: null });

    mocks.subscriptionQuery.select.mockReset().mockReturnValue(mocks.subscriptionQuery);
    mocks.subscriptionQuery.eq.mockReset().mockReturnValue(mocks.subscriptionQuery);
    mocks.subscriptionQuery.maybeSingle.mockReset().mockResolvedValue({
      data: {
        plan_type: 'pro',
        status: 'active',
        trial_ends_at: null,
        current_period_ends_at: '2099-01-01T00:00:00.000Z',
      },
      error: null,
    });

    mocks.organizationQuery.select.mockReset().mockReturnValue(mocks.organizationQuery);
    mocks.organizationQuery.eq.mockReset().mockReturnValue(mocks.organizationQuery);
    mocks.organizationQuery.maybeSingle.mockReset().mockResolvedValue({
      data: { id: 'org-1' },
      error: null,
    });

    mocks.certificateQuery.insert.mockReset().mockReturnValue(mocks.certificateQuery);
    mocks.certificateQuery.select.mockReset().mockReturnValue(mocks.certificateQuery);
    mocks.certificateQuery.single.mockReset().mockResolvedValue({ data: null, error: null });
    mocks.auditLog.mockReset().mockResolvedValue(undefined);
  });

  it.each([
    {
      period: '2026',
      start: '2026-01-01T00:00:00.000Z',
      end: '2027-01-01T00:00:00.000Z',
    },
    {
      period: '2026-09',
      start: '2026-09-01T00:00:00.000Z',
      end: '2026-10-01T00:00:00.000Z',
    },
    {
      period: '2026-Q3',
      start: '2026-07-01T00:00:00.000Z',
      end: '2026-10-01T00:00:00.000Z',
    },
    {
      period: '2026-Q4',
      start: '2026-10-01T00:00:00.000Z',
      end: '2027-01-01T00:00:00.000Z',
    },
  ])('uses correct UTC bounds for $period', async ({ period, start, end }) => {
    const response = await request(app)
      .post('/api/v1/esg/certificate-claim')
      .send({ period, region: 'US' });

    expect(response.status).toBe(201);
    expect(mocks.carbonQuery.gte).toHaveBeenCalledWith('created_at', start);
    expect(mocks.carbonQuery.lt).toHaveBeenCalledWith('created_at', end);
  });

  it.each(['2026-13', '2026-00', '2026-Q5'])(
    'rejects invalid period %s before querying data',
    async (period) => {
      const response = await request(app)
        .post('/api/v1/esg/certificate-claim')
        .send({ period, region: 'US' });

      expect(response.status).toBe(400);
      expect(mocks.from).not.toHaveBeenCalled();
    }
  );

  it('rejects a body user_id that differs from the authenticated user', async () => {
    const response = await request(app)
      .post('/api/v1/esg/certificate-claim')
      .send({ user_id: 'user-b', period: '2026-09', region: 'US' });

    expect(response.status, JSON.stringify(response.body)).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.auditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: 'user-a',
        eventType: 'unauthorized_access',
        success: false,
        failureReason: 'AUTHENTICATED_USER_MISMATCH',
      })
    );
  });

  it('scopes a certificate claim to the authenticated user', async () => {
    const response = await request(app)
      .post('/api/v1/esg/certificate-claim')
      .send({ period: '2026-09', region: 'US' });

    expect(response.status).toBe(201);
    expect(mocks.carbonQuery.eq).toHaveBeenCalledWith('user_id', 'user-a');
    expect(mocks.certificateQuery.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'user-a' })
    );
  });
});
