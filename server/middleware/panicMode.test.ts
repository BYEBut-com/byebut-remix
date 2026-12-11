import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';

// Sin Redis → panicMode usa memoryState de proceso.
vi.mock('../lib/redis.js', () => ({
  getRedisClient: () => null,
}));
vi.mock('../services/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { panicModeMiddleware, setPanicMode, getPanicModeState } from './panicMode.js';

function mockReq(path: string): Request {
  return { path } as unknown as Request;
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

describe('panicModeMiddleware', () => {
  beforeEach(async () => {
    await setPanicMode(false, 'test');
  });

  it('deja pasar requests cuando está desactivado', async () => {
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await panicModeMiddleware(mockReq('/api/v1/glyphs/verify'), res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.statusCode).toBe(0);
  });

  it('responde 503 PANIC_MODE_ACTIVE a rutas de negocio cuando está activo', async () => {
    await setPanicMode(true, 'test-actor', 'incidente X');
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await panicModeMiddleware(mockReq('/api/v1/subagents/execute'), res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
    expect(res.body.error).toBe('PANIC_MODE_ACTIVE');
    expect(res.body.reason).toBe('incidente X');
  });

  it('nunca bloquea health checks ni el propio control de panic', async () => {
    await setPanicMode(true, 'test');
    for (const path of [
      '/health',
      '/api/health',
      '/health/readiness',
      '/api/admin/panic/status',
      '/api/admin/panic/enable',
    ]) {
      const next = vi.fn() as NextFunction;
      const res = mockRes();
      await panicModeMiddleware(mockReq(path), res, next);
      expect(next, `path ${path} debió pasar`).toHaveBeenCalledOnce();
      expect(res.statusCode).toBe(0);
    }
  });

  it('setPanicMode persiste actor, reason y timestamps', async () => {
    const on = await setPanicMode(true, 'ops@x.com', 'DDoS');
    expect(on.enabled).toBe(true);
    expect(on.activatedBy).toBe('ops@x.com');
    expect(on.reason).toBe('DDoS');
    expect(on.activatedAt).toBeTruthy();

    const off = await setPanicMode(false, 'ops@x.com');
    expect(off.enabled).toBe(false);
    expect(off.deactivatedBy).toBe('ops@x.com');
    // Conserva el historial de activación.
    expect(off.activatedAt).toBe(on.activatedAt);
    expect(off.reason).toBe('DDoS');
  });

  it('getPanicModeState refleja el último set', async () => {
    await setPanicMode(true, 'a', 'r1');
    const s = await getPanicModeState();
    expect(s.enabled).toBe(true);
    await setPanicMode(false);
    const s2 = await getPanicModeState();
    expect(s2.enabled).toBe(false);
  });
});
