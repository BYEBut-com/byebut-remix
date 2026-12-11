import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';

// getRedisClient es mockeable por test: null = sin Redis (fail-open),
// objeto = Redis vivo con get() controlado.
const redisGet = vi.fn();
vi.mock('../lib/redis.js', () => ({
  getRedisClient: () => ({ get: redisGet }),
}));
vi.mock('../services/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { threatBanMiddleware } from './threatBan.js';

function mockReq(path: string, ip = '203.0.113.10'): Request {
  return {
    path,
    ip,
    socket: { remoteAddress: ip },
  } as unknown as Request;
}

function mockRes() {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      return res;
    },
  };
  return res as unknown as Response & { statusCode: number; body: any };
}

describe('threatBanMiddleware', () => {
  beforeEach(() => {
    redisGet.mockReset();
    redisGet.mockResolvedValue(null);
  });

  it('deja pasar cuando la IP no está baneada', async () => {
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await threatBanMiddleware(mockReq('/api/v1/glyphs/verify'), res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.statusCode).toBe(0);
    expect(redisGet).toHaveBeenCalledWith('byebut:threat:ban:203.0.113.10');
  });

  it('normaliza IPv4-mapped IPv6 (::ffff:)', async () => {
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await threatBanMiddleware(mockReq('/x', '::ffff:198.51.100.7'), res, next);
    expect(redisGet).toHaveBeenCalledWith('byebut:threat:ban:198.51.100.7');
    expect(next).toHaveBeenCalledOnce();
  });

  it('responde 403 THREAT_BAN_ACTIVE cuando la IP está baneada', async () => {
    redisGet.mockResolvedValue(JSON.stringify({ reason: 'scan detectado' }));
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await threatBanMiddleware(mockReq('/api/v1/market-reports'), res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.body.error).toBe('THREAT_BAN_ACTIVE');
  });

  it('tolera ban con payload no-JSON (reason default)', async () => {
    redisGet.mockResolvedValue('1');
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await threatBanMiddleware(mockReq('/x'), res, next);
    expect(res.statusCode).toBe(403);
  });

  it('nunca bloquea health checks ni la propia malla de amenazas', async () => {
    redisGet.mockResolvedValue('{"reason":"x"}'); // aunque esté baneada
    for (const path of ['/health', '/healthz', '/api/v1/threats', '/api/v1/threats/gossip']) {
      const next = vi.fn() as NextFunction;
      const res = mockRes();
      await threatBanMiddleware(mockReq(path), res, next);
      expect(next, `path ${path} debió pasar`).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(0);
    }
    expect(redisGet).not.toHaveBeenCalled(); // ni siquiera consulta Redis
  });

  it('fail-open: si Redis tira error, deja pasar', async () => {
    redisGet.mockRejectedValue(new Error('redis down'));
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await threatBanMiddleware(mockReq('/api/v1/anything'), res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.statusCode).toBe(0);
  });
});
