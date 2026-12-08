import request from 'supertest';
import express from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import metricsRouter from './metrics.js';

const mocks = vi.hoisted(() => {
  const redis = {
    zadd: vi.fn<(...args: unknown[]) => Promise<number>>(),
    zrangebyscore: vi.fn<(...args: unknown[]) => Promise<string[]>>(),
    zremrangebyscore: vi.fn<(...args: unknown[]) => Promise<number>>(),
    expire: vi.fn<(...args: unknown[]) => Promise<number>>(),
  };
  const state = { redisAvailable: true };

  return {
    redis,
    state,
    getRedisClient: vi.fn(() => redis),
    isRedisAvailable: vi.fn(() => state.redisAvailable),
    loggerError: vi.fn(),
  };
});

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (authHeader === 'Bearer admin-token') {
      req.user = { role: 'admin' };
      return next();
    }
    if (authHeader === 'Bearer user-token') {
      req.user = { role: 'user' };
      return next();
    }
    return res.status(401).json({ error: 'No autorizado' });
  },
  requireAdmin: (req: any, res: any, next: any) => {
    if (req.user?.role === 'admin') return next();
    return res.status(403).json({ error: 'Acceso denegado' });
  },
}));

vi.mock('../lib/redis.js', () => ({
  getRedisClient: mocks.getRedisClient,
  isRedisAvailable: mocks.isRedisAvailable,
}));

vi.mock('../services/logger.js', () => ({
  logger: { error: mocks.loggerError },
}));

const app = express();
app.use(express.json());
app.use('/api/v1/metrics', metricsRouter);

function storedSample(source: string, metricName: string, value: number, timestamp: number): string {
  return JSON.stringify({
    source,
    metric_name: metricName,
    value,
    timestamp,
    labels: {},
  });
}

describe('Metrics UMS routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.redisAvailable = true;
    mocks.getRedisClient.mockReturnValue(mocks.redis);
    mocks.isRedisAvailable.mockImplementation(() => mocks.state.redisAvailable);
    mocks.redis.zadd.mockResolvedValue(1);
    mocks.redis.zrangebyscore.mockResolvedValue([]);
    mocks.redis.zremrangebyscore.mockResolvedValue(0);
    mocks.redis.expire.mockResolvedValue(1);
  });

  it('requires authentication and the admin role for UMS routes', async () => {
    const unauthenticated = await request(app)
      .post('/api/v1/metrics/emit')
      .send({});
    const nonAdmin = await request(app)
      .get('/api/v1/metrics/query?source=api&metric_name=latency')
      .set('Authorization', 'Bearer user-token');

    expect(unauthenticated.status).toBe(401);
    expect(nonAdmin.status).toBe(403);
    expect(mocks.getRedisClient).not.toHaveBeenCalled();
  });

  it('rejects invalid samples before obtaining a Redis client', async () => {
    const response = await request(app)
      .post('/api/v1/metrics/emit')
      .set('Authorization', 'Bearer admin-token')
      .send({
        source: 'api-gateway',
        metric_name: 'latency_ms',
        value: 10,
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/timestamp/i);
    expect(mocks.getRedisClient).not.toHaveBeenCalled();
  });

  it('persists a sample with encoded key segments and 30-day retention', async () => {
    const timestamp = Date.now() - 1;
    const response = await request(app)
      .post('/api/v1/metrics/emit')
      .set('Authorization', 'Bearer admin-token')
      .send({
        source: 'api:gateway',
        metric_name: 'latency:ms',
        value: 125.5,
        timestamp,
        labels: { route: '/api/v1/test' },
      });

    const key = 'ums:metric:api%3Agateway:latency%3Ams';
    expect(response.status).toBe(201);
    expect(response.body.sample).toMatchObject({
      source: 'api:gateway',
      metric_name: 'latency:ms',
      value: 125.5,
      timestamp,
      labels: { route: '/api/v1/test' },
    });
    expect(mocks.redis.zadd).toHaveBeenCalledWith(key, timestamp, expect.any(String));
    const member = JSON.parse(mocks.redis.zadd.mock.calls[0][2] as string);
    expect(member).toMatchObject({ value: 125.5, member_id: expect.any(String) });
    expect(mocks.redis.zremrangebyscore).toHaveBeenCalledWith(key, '-inf', expect.any(Number));
    expect(mocks.redis.expire).toHaveBeenCalledWith(key, 30 * 24 * 60 * 60);
  });

  it('returns 503 when Redis is not available', async () => {
    mocks.state.redisAvailable = false;
    const response = await request(app)
      .get('/api/v1/metrics/query?source=api&metric_name=latency')
      .set('Authorization', 'Bearer admin-token');

    expect(response.status).toBe(503);
    expect(mocks.redis.zrangebyscore).not.toHaveBeenCalled();
  });

  it('returns the requested average and sample count from the sorted set', async () => {
    const now = Date.now();
    mocks.redis.zrangebyscore.mockResolvedValue([
      storedSample('api-gateway', 'latency_ms', 10, now - 30),
      storedSample('api-gateway', 'latency_ms', 20, now - 20),
      storedSample('api-gateway', 'latency_ms', 30, now - 10),
    ]);

    const response = await request(app)
      .get('/api/v1/metrics/query?source=api-gateway&metric_name=latency_ms&aggregation=avg&window_seconds=3600')
      .set('Authorization', 'Bearer admin-token');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      source: 'api-gateway',
      metric_name: 'latency_ms',
      window_seconds: 3600,
      aggregation: 'avg',
      value: 20,
      sample_count: 3,
    });
    expect(mocks.redis.zrangebyscore).toHaveBeenCalledWith(
      'ums:metric:api-gateway:latency_ms',
      expect.any(Number),
      expect.any(Number),
    );
  });

  it('returns null when the requested window contains no samples', async () => {
    const response = await request(app)
      .get('/api/v1/metrics/query?source=api-gateway&metric_name=latency_ms&aggregation=count')
      .set('Authorization', 'Bearer admin-token');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ value: null, sample_count: 0 });
  });

  it('reports corrupt stored samples instead of silently dropping them', async () => {
    mocks.redis.zrangebyscore.mockResolvedValue(['{invalid']);

    const response = await request(app)
      .get('/api/v1/metrics/query?source=api-gateway&metric_name=latency_ms')
      .set('Authorization', 'Bearer admin-token');

    expect(response.status).toBe(500);
    expect(mocks.loggerError).toHaveBeenCalledWith(
      'UMS_METRIC_SAMPLE_CORRUPT',
      expect.any(Error),
      expect.objectContaining({ source: 'api-gateway', metric_name: 'latency_ms' }),
    );
  });
});
