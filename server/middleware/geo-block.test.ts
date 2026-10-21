/**
 * Test del middleware Geo-Blocking
 *
 * Verifica que el middleware bloquee IPs de países sancionados
 * y permita IPs de países permitidos
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { geoBlockMiddleware } from './geo-block.js';

// Mock del logger
vi.mock('../services/logger.js', () => ({
  logger: {
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

// Mock de fetch global
global.fetch = vi.fn();

describe('Geo-Blocking Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockReq = {
      path: '/api/test',
      headers: {},
      socket: { remoteAddress: null },
    };
    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };
    mockNext = vi.fn();
    vi.clearAllMocks();
  });

  it('debería permitir health checks', async () => {
    mockReq.path = '/health';
    await geoBlockMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.status).not.toHaveBeenCalled();
  });

  it('debería permitir IPs privadas', async () => {
    mockReq.headers = { 'x-forwarded-for': '192.168.1.1' };
    await geoBlockMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.status).not.toHaveBeenCalled();
  });

  it('debería bloquear IPs de países sancionados', async () => {
    mockReq.headers = { 'x-forwarded-for': '1.2.3.4' };

    (global.fetch as any).mockResolvedValueOnce({
      json: async () => ({
        status: 'success',
        country: 'IR',
        countryName: 'Iran',
        query: '1.2.3.4',
      }),
    });

    await geoBlockMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(403);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'ACCESO DENEGADO',
      })
    );
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('debería permitir IPs de países no sancionados', async () => {
    mockReq.headers = { 'x-forwarded-for': '5.6.7.8' };

    (global.fetch as any).mockResolvedValueOnce({
      json: async () => ({
        status: 'success',
        country: 'AR',
        countryName: 'Argentina',
        query: '5.6.7.8',
      }),
    });

    await geoBlockMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.status).not.toHaveBeenCalled();
  });

  it('debería bloquear regiones específicas de Ucrania', async () => {
    mockReq.headers = { 'x-forwarded-for': '9.10.11.12' };

    (global.fetch as any).mockResolvedValueOnce({
      json: async () => ({
        status: 'success',
        country: 'UA',
        countryName: 'Ukraine',
        regionName: 'Crimea',
        query: '9.10.11.12',
      }),
    });

    await geoBlockMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(403);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('debería permitir regiones no bloqueadas de Ucrania', async () => {
    mockReq.headers = { 'x-forwarded-for': '13.14.15.16' };

    (global.fetch as any).mockResolvedValueOnce({
      json: async () => ({
        status: 'success',
        country: 'UA',
        countryName: 'Ukraine',
        regionName: 'Kyiv',
        query: '13.14.15.16',
      }),
    });

    await geoBlockMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.status).not.toHaveBeenCalled();
  });

  it('debería usar fail-open cuando falla el geo-lookup', async () => {
    mockReq.headers = { 'x-forwarded-for': '17.18.19.20' };

    (global.fetch as any).mockRejectedValueOnce(new Error('Network error'));

    await geoBlockMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.status).not.toHaveBeenCalled();
  });
});
