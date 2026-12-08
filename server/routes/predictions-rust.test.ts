import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  axiosRequest: vi.fn(),
}));

vi.mock('axios', () => ({
  default: mocks.axiosRequest,
}));

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import predictionRustRouter from './predictions-rust.js';

describe('Prediction Rust proxy routes', () => {
  let app: express.Express;

  beforeEach(() => {
    vi.clearAllMocks();
    app = express();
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
});
