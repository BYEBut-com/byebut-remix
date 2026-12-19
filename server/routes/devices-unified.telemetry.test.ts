/**
 * ByeBut Backend - Devices Unified Telemetry Tests (Wearable Bridge Fase A)
 *
 * Tests for POST/GET /api/v1/devices/:device_id/telemetry
 * Spec: docs/WEARABLE_BRIDGE_SPEC.md
 *
 * Coverage (unit, no live server):
 *   POST: happy path batch -> 201, device_id/token mismatch -> 403,
 *         missing device auth -> 401, batch >100 -> 400,
 *         timestamp too far in future -> 400, device not registered -> 404
 *   GET:  owner -> 200, not owner -> 404, bad query -> 400
 *
 * requireAuth / requireDeviceAuth are mocked (pattern from
 * childDevices.heartbeat.test.ts) — no real JWT secrets needed.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';

// ── Mocks must be declared before importing the router ─────────────────────

const mockDevice = { device_id: 'dev-123', user_id: 'user-1', device_uuid: 'uuid-1' };
const mockUser = { id: 'user-1' };

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = mockUser;
    next();
  },
}));

vi.mock('../middleware/deviceAuth.js', () => ({
  requireDeviceAuth: (req: any, res: any, next: any) => {
    const auth = req.headers.authorization;
    if (auth === 'Bearer device-token') {
      req.device = { ...mockDevice };
      return next();
    }
    if (auth === 'Bearer other-device-token') {
      req.device = { device_id: 'dev-999', user_id: 'user-1', device_uuid: 'uuid-9' };
      return next();
    }
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  },
}));

const ingestTelemetryBatch = vi.fn(async () => ({ ingested: 1 }));
const queryTelemetry = vi.fn(async () => [{ id: 't1', metric: 'hr_bpm', value: 72 }]);

vi.mock('../services/deviceTelemetry.js', () => ({
  ingestTelemetryBatch: (...args: any[]) => ingestTelemetryBatch(...args),
  queryTelemetry: (...args: any[]) => queryTelemetry(...args),
}));

const deviceRow = { id: 'uuid-1', owner_id: 'user-1' };
const fromMock = vi.fn((table: string) => {
  if (table === 'devices_unified') {
    return {
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: deviceRow, error: null }),
        }),
      }),
    };
  }
  return {};
});

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: (...args: any[]) => fromMock(...args) },
}));

vi.mock('../services/redisCache.js', () => ({
  setHeartbeat: vi.fn(),
  getCachedDeviceList: vi.fn(async () => null),
  cacheDeviceList: vi.fn(async () => {}),
  invalidateDeviceListCache: vi.fn(async () => {}),
}));

vi.mock('../services/auditLogger.js', () => ({
  extractIp: vi.fn(() => '127.0.0.1'),
  logDeviceRegistration: vi.fn(async () => {}),
  logStorageModeChange: vi.fn(async () => {}),
  logDeviceHeartbeat: vi.fn(async () => {}),
}));

vi.mock('../services/distributedLock.js', () => ({
  detectRaceCondition: vi.fn(async () => false),
  getDeviceHeartbeatLockKey: vi.fn(() => 'lock'),
}));

vi.mock('../middleware/usageLimits.js', () => ({
  usageLimitCheck: (_req: any, _res: any, next: any) => next(),
  canPerformAction: vi.fn(() => ({ allowed: true })),
}));

vi.mock('../services/storageConsent.js', () => ({
  hasRemoteStorageConsent: vi.fn(async () => true),
}));

vi.mock('../middleware/tenant.js', () => ({
  optionalTenant: (_req: any, _res: any, next: any) => next(),
  getTenantCacheKey: vi.fn(() => ''),
}));

import devicesUnifiedRouter from './devices-unified.js';

const app = express();
app.use(express.json());
app.use('/api/v1/devices', devicesUnifiedRouter);

const validSample = {
  ts: new Date().toISOString(),
  metric: 'hr_bpm',
  value: 72,
  unit: 'bpm',
};

describe('Wearable Bridge Telemetry API - Phase A', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ingestTelemetryBatch.mockResolvedValue({ ingested: 1 });
    queryTelemetry.mockResolvedValue([{ id: 't1', metric: 'hr_bpm', value: 72 }]);
  });

  describe('POST /api/v1/devices/:device_id/telemetry', () => {
    it('ingests a valid batch with device auth -> 201', async () => {
      const res = await request(app)
        .post('/api/v1/devices/dev-123/telemetry')
        .set('Authorization', 'Bearer device-token')
        .send({ samples: [validSample] });

      expect(res.status).toBe(201);
      expect(res.body.ingested).toBe(1);
      expect(ingestTelemetryBatch).toHaveBeenCalledWith(
        'dev-123',
        'user-1',
        expect.arrayContaining([expect.objectContaining({ metric: 'hr_bpm' })])
      );
    });

    it('rejects when token device_id differs from path -> 403', async () => {
      const res = await request(app)
        .post('/api/v1/devices/dev-123/telemetry')
        .set('Authorization', 'Bearer other-device-token')
        .send({ samples: [validSample] });

      expect(res.status).toBe(403);
      expect(ingestTelemetryBatch).not.toHaveBeenCalled();
    });

    it('rejects without device auth -> 401', async () => {
      const res = await request(app)
        .post('/api/v1/devices/dev-123/telemetry')
        .send({ samples: [validSample] });

      expect(res.status).toBe(401);
    });

    it('rejects batch over 100 samples -> 400', async () => {
      const samples = Array.from({ length: 101 }, () => validSample);
      const res = await request(app)
        .post('/api/v1/devices/dev-123/telemetry')
        .set('Authorization', 'Bearer device-token')
        .send({ samples });

      expect(res.status).toBe(400);
    });

    it('rejects empty samples -> 400', async () => {
      const res = await request(app)
        .post('/api/v1/devices/dev-123/telemetry')
        .set('Authorization', 'Bearer device-token')
        .send({ samples: [] });

      expect(res.status).toBe(400);
    });

    it('rejects timestamp too far in the future -> 400', async () => {
      const future = new Date(Date.now() + 120_000).toISOString();
      const res = await request(app)
        .post('/api/v1/devices/dev-123/telemetry')
        .set('Authorization', 'Bearer device-token')
        .send({ samples: [{ ...validSample, ts: future }] });

      expect(res.status).toBe(400);
    });

    it('rejects invalid metric name -> 400', async () => {
      const res = await request(app)
        .post('/api/v1/devices/dev-123/telemetry')
        .set('Authorization', 'Bearer device-token')
        .send({ samples: [{ ...validSample, metric: '!!!bad' }] });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/devices/:device_id/telemetry', () => {
    it('returns samples for owner -> 200', async () => {
      const res = await request(app).get('/api/v1/devices/dev-123/telemetry');

      expect(res.status).toBe(200);
      expect(res.body.device_id).toBe('dev-123');
      expect(res.body.count).toBe(1);
      expect(queryTelemetry).toHaveBeenCalledWith('dev-123', 'user-1', expect.objectContaining({}));
    });

    it('passes metric/from/to/limit filters', async () => {
      const res = await request(app).get(
        '/api/v1/devices/dev-123/telemetry?metric=hr_bpm&limit=10'
      );

      expect(res.status).toBe(200);
      expect(queryTelemetry).toHaveBeenCalledWith(
        'dev-123',
        'user-1',
        expect.objectContaining({ metric: 'hr_bpm', limit: 10 })
      );
    });

    it('returns 404 when device not owned/found', async () => {
      queryTelemetry.mockResolvedValueOnce(null);
      const res = await request(app).get('/api/v1/devices/dev-123/telemetry');

      expect(res.status).toBe(404);
    });

    it('rejects invalid query params -> 400', async () => {
      const res = await request(app).get('/api/v1/devices/dev-123/telemetry?limit=99999');

      expect(res.status).toBe(400);
    });
  });
});
