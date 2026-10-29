import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import analyticsRoutes from './analytics.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: Request, _res: Response, next: NextFunction) => {
    const role = req.headers['x-test-role'];
    Object.defineProperty(req, 'user', {
      configurable: true,
      value: {
        id: 'test-user',
        email: 'test@example.invalid',
        app_metadata: { role },
      },
    });
    next();
  },
  requireAdmin: (req: Request, res: Response, next: NextFunction) => {
    const user = (
      req as Request & {
        user?: { app_metadata?: { role?: string | string[] } };
      }
    ).user;

    if (user?.app_metadata?.role === 'admin') {
      next();
      return;
    }

    res.status(403).json({ error: 'FORBIDDEN' });
  },
}));

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: vi.fn() },
}));

const app = express();
app.use('/api/analytics', analyticsRoutes);

describe('analytics routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ['GET', '/status'],
    ['GET', '/events'],
    ['POST', '/event'],
    ['POST', '/identify'],
  ] as const)('retires external telemetry endpoint %s %s without collecting data', async (method, path) => {
    const response =
      method === 'GET'
        ? await request(app).get(`/api/analytics${path}`)
        : await request(app).post(`/api/analytics${path}`).send({ distinctId: 'private-id' });

    expect(response.status).toBe(410);
    expect(response.body.error).toBe('ANALYTICS_DISABLED');
    expect(supabaseAdmin.from).not.toHaveBeenCalled();
  });

  it('rejects conversion metrics for non-admin users before querying data', async () => {
    const response = await request(app)
      .get('/api/analytics/conversion')
      .set('x-test-role', 'family');

    expect(response.status).toBe(403);
    expect(supabaseAdmin.from).not.toHaveBeenCalled();
  });
});
