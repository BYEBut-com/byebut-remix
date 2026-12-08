import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  proxyRequest: vi.fn(),
}));

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: mocks.from },
  verifySupabaseToken: vi.fn(),
}));

vi.mock('../services/rustBridge.js', () => ({
  RustSidecarBridge: vi.fn().mockImplementation(() => ({
    proxyRequest: mocks.proxyRequest,
  })),
}));

import esgUnifiedRouter from './esg_unified.js';

const app = express();
app.use(express.json());
app.use('/api/v1/esg/unified', esgUnifiedRouter);

function makeMembershipQuery(result: { data: unknown; error: unknown }) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    not: vi.fn(() => query),
    maybeSingle: vi.fn(async () => result),
  };
  return query;
}

describe('ESG unified organization authorization', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'development';
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('keeps the framework catalogue public', async () => {
    const response = await request(app).get('/api/v1/esg/unified/frameworks');

    expect(response.status).toBe(200);
    expect(response.body.frameworks).toHaveLength(7);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('requires authentication before accepting ESG input', async () => {
    process.env.NODE_ENV = 'test';

    const response = await request(app).post('/api/v1/esg/unified/ingest').send({});

    expect(response.status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('rejects invalid ESG inputs before querying organization data', async () => {
    const response = await request(app).post('/api/v1/esg/unified/ingest').send({
      organization_id: 'not-a-uuid',
      reporting_period_start: '2026-01-01',
      reporting_period_end: '2026-12-31',
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Invalid ESG input');
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('rejects organizations without an accepted membership', async () => {
    const membershipQuery = makeMembershipQuery({ data: null, error: null });
    mocks.from.mockReturnValue(membershipQuery);

    const response = await request(app).post('/api/v1/esg/unified/ingest').send({
      organization_id: '550e8400-e29b-41d4-a716-446655440001',
      reporting_period_start: '2026-01-01',
      reporting_period_end: '2026-12-31',
    });

    expect(response.status).toBe(403);
    expect(membershipQuery.not).toHaveBeenCalledWith('accepted_at', 'is', null);
    expect(mocks.proxyRequest).not.toHaveBeenCalled();
  });

  it('forwards valid data to the Rust core only for an active member', async () => {
    const membershipQuery = makeMembershipQuery({
      data: { org_id: '550e8400-e29b-41d4-a716-446655440001' },
      error: null,
    });
    const result = { outputs: { GRI: { framework: 'GRI', compliance_score: null, gaps: [] } } };
    mocks.from.mockReturnValue(membershipQuery);
    mocks.proxyRequest.mockResolvedValue(result);

    const response = await request(app).post('/api/v1/esg/unified/ingest').send({
      organization_id: '550e8400-e29b-41d4-a716-446655440001',
      reporting_period_start: '2026-01-01',
      reporting_period_end: '2026-12-31',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(result);
    expect(mocks.proxyRequest).toHaveBeenCalledWith(
      'POST',
      '/api/v1/esg/unified/ingest',
      expect.objectContaining({ additional_metrics: {} })
    );
  });

  it('generates an individual framework report from submitted data', async () => {
    const membershipQuery = makeMembershipQuery({
      data: { org_id: '550e8400-e29b-41d4-a716-446655440001' },
      error: null,
    });
    const result = {
      output: { framework: 'GRI', compliance_score: null, is_auditable: false, gaps: [] },
    };
    mocks.from.mockReturnValue(membershipQuery);
    mocks.proxyRequest.mockResolvedValue(result);

    const response = await request(app)
      .post('/api/v1/esg/unified/report/GRI')
      .send({
        organization_id: '550e8400-e29b-41d4-a716-446655440001',
        reporting_period_start: '2026-01-01',
        reporting_period_end: '2026-12-31',
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(result);
    expect(mocks.proxyRequest).toHaveBeenCalledWith(
      'POST',
      '/api/v1/esg/unified/report/GRI',
      expect.objectContaining({ organization_id: '550e8400-e29b-41d4-a716-446655440001' })
    );
  });

  it('does not present reports as persisted history', async () => {
    const response = await request(app).get(
      '/api/v1/esg/unified/report/GRI?organization_id=550e8400-e29b-41d4-a716-446655440001'
    );

    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('POST');
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.proxyRequest).not.toHaveBeenCalled();
  });
});
