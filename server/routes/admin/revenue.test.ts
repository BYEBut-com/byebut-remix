import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import revenueRouter from './revenue.js';
import { generateRevenueMetricsReport } from '../../services/revenueService.js';

vi.mock('../../middleware/auth.js', () => ({
  extractJWT: () => (req: any, res: any, next: () => void) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'UNAUTHORIZED' });
    req.user = { id: 'test-user', role: token === 'admin-token' ? 'admin' : 'user' };
    next();
  },
  authenticateUser: () => (_req: any, _res: any, next: () => void) => next(),
  requireAdmin: (req: any, res: any, next: () => void) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ error: 'FORBIDDEN' });
    next();
  },
}));

vi.mock('../../services/revenueService.js', () => ({
  generateRevenueMetricsReport: vi.fn(async () => ({
    data_status: 'unavailable',
    reason_code: 'BILLING_AND_PAYMENT_LEDGER_INCOMPLETE',
    currency: 'USD',
    revenue_collected_usd: null,
    mrr_usd: null,
    arr_usd: null,
    churn_rate: null,
    arpu_by_segment: null,
    calculated_at: new Date().toISOString(),
  })),
}));

function createApp() {
  const app = express();
  app.use('/admin', revenueRouter);
  return app;
}

describe('Admin revenue metrics route', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects authenticated non-admin users', async () => {
    await request(createApp())
      .get('/admin/revenue/metrics')
      .set('Authorization', 'Bearer user-token')
      .expect(403);

    expect(generateRevenueMetricsReport).not.toHaveBeenCalled();
  });

  it('returns unavailable metrics to admins', async () => {
    const response = await request(createApp())
      .get('/admin/revenue/metrics')
      .set('Authorization', 'Bearer admin-token')
      .expect(200);

    expect(response.body).toMatchObject({
      data_status: 'unavailable',
      mrr_usd: null,
      arr_usd: null,
      revenue_collected_usd: null,
      churn_rate: null,
      arpu_by_segment: null,
    });
  });
});
