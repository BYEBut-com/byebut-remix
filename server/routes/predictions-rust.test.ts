import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  axiosRequest: vi.fn(),
  allowAdmin: true,
}));

vi.mock('axios', () => ({
  default: mocks.axiosRequest,
}));

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock('../middleware/adminAuth.js', () => ({
  requireAdmin: (
    _req: unknown,
    res: { status: (code: number) => { json: (body: unknown) => unknown } },
    next: () => void
  ) => {
    if (mocks.allowAdmin) {
      next();
      return;
    }
    res.status(403).json({ error: 'Forbidden' });
  },
}));

import predictionRustRouter from './predictions-rust.js';

describe('Prediction Rust proxy routes', () => {
  let app: express.Express;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.allowAdmin = true;
    app = express();
    app.use(express.json());
    app.use('/api/v1/predictions', predictionRustRouter);
  });

  it('proxies all-domain metrics to the prediction sidecar', async () => {
    const sidecarResponse = {
      domains: { security: { prediction_accuracy_pct: 92 } },
      total_domains: 1,
      last_updated: '2026-12-06T00:00:00.000Z',
    };
    mocks.axiosRequest.mockResolvedValueOnce({ status: 200, data: sidecarResponse });

    const response = await request(app).get('/api/v1/predictions/metrics/all-domains');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(sidecarResponse);
    expect(mocks.axiosRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: expect.stringMatching(/\/api\/v1\/predictions\/metrics\/all-domains$/),
      })
    );
  });

  it.each([
    ['/oracles/status', '/api/v1/predictions/oracles/status'],
    ['/ensemble/weights', '/api/v1/predictions/ensemble/weights'],
    ['/ensemble/drift', '/api/v1/predictions/ensemble/drift'],
    ['/ml/status', '/api/v1/predictions/ml/status'],
    ['/calibration/latest', '/api/v1/predictions/calibration/latest'],
  ])('proxies GET %s to the matching sidecar endpoint', async (route, upstream) => {
    mocks.axiosRequest.mockResolvedValueOnce({ status: 200, data: { ok: true } });

    const response = await request(app).get(`/api/v1/predictions${route}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(mocks.axiosRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: expect.stringMatching(new RegExp(`${upstream}$`)),
      })
    );
  });

  it('proxies ensemble predictions with the request body', async () => {
    const payload = {
      domain: 'EnergySystems',
      features: { capacity_factor: 0.24 },
      horizons: [7, 30],
    };
    mocks.axiosRequest.mockResolvedValueOnce({ status: 200, data: { status: 'ok' } });

    const response = await request(app).post('/api/v1/predictions/ensemble/predict').send(payload);

    expect(response.status).toBe(200);
    expect(mocks.axiosRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        url: expect.stringMatching(/\/api\/v1\/predictions\/ensemble\/predict$/),
        data: payload,
      })
    );
  });

  it('restricts manual oracle cycles to admins', async () => {
    mocks.allowAdmin = false;

    const denied = await request(app).post('/api/v1/predictions/oracles/run');

    expect(denied.status).toBe(403);
    expect(mocks.axiosRequest).not.toHaveBeenCalled();

    mocks.allowAdmin = true;
    mocks.axiosRequest.mockResolvedValueOnce({
      status: 200,
      data: { engine: 'outcome_oracles', status: 'ok' },
    });

    const allowed = await request(app).post('/api/v1/predictions/oracles/run');

    expect(allowed.status).toBe(200);
    expect(allowed.body).toEqual({ engine: 'outcome_oracles', status: 'ok' });
    expect(mocks.axiosRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        url: expect.stringMatching(/\/api\/v1\/predictions\/oracles\/run$/),
        timeout: 30000,
      })
    );
  });
});
