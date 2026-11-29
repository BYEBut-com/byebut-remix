import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import axios from 'axios';
import landingRoutes from './landing.js';

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const app = express();
app.use(express.json());
app.use('/api/v1/landing', landingRoutes);

describe('Public landing routes', () => {
  beforeEach(() => {
    vi.mocked(axios.get).mockReset();
    vi.mocked(axios.post).mockReset();
  });

  it('proxies metrics through the Rust /api/landing path', async () => {
    vi.mocked(axios.get).mockResolvedValueOnce({ data: { co2_kg: 12 } } as never);

    const response = await request(app).get('/api/v1/landing/metrics');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ co2_kg: 12 });
    expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/api\/landing\/metrics$/), {
      timeout: 5000,
    });
  });

  it('returns 503 instead of simulated metrics when Rust is unavailable', async () => {
    vi.mocked(axios.get).mockRejectedValueOnce(new Error('sidecar unavailable'));

    const response = await request(app).get('/api/v1/landing/metrics');

    expect(response.status).toBe(503);
    expect(response.body.error).toBe('LANDING_METRICS_UNAVAILABLE');
    expect(response.body).not.toHaveProperty('co2_kg');
  });

  it('proxies ESG calculations to Rust and returns its result', async () => {
    const payload = { employees: 100, segment: 'enterprise', region: 'latam' };
    const result = { co2_kg_per_month: 4.2 };
    vi.mocked(axios.post).mockResolvedValueOnce({ data: result } as never);

    const response = await request(app).post('/api/v1/landing/esg-calculator').send(payload);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(result);
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/landing\/esg-calculator$/),
      payload,
      expect.objectContaining({ timeout: 5000 })
    );
  });
});
