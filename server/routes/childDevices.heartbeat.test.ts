/**
 * ByeBut Backend - Child Devices Heartbeat Tests
 *
 * Tests for POST /api/child-devices/:device_id/heartbeat endpoint
 *
 * Coverage (unit, no live server):
 *   TC-1: Happy path with valid Device JWT and Ed25519 signature → 200 OK
 *   TC-2: No JWT → 401 Unauthorized
 *   TC-3: Invalid device_id (not in DB) → 404
 *   TC-4: Rate limit (11 requests in 60s) → 429
 *   TC-5: Invalid signature → 401 UNAUTHORIZED_SIGNATURE
 *
 * Preservation suites (property-based via fast-check):
 *   P-1: Timestamp skew > 60s → 401 TIMESTAMP_SKEW
 *   P-2: Nonce format invalid → 401 UNAUTHORIZED_SIGNATURE
 *
 * Stack: vitest + supertest (pattern from broadcast.test.ts)
 * Note: requireDeviceAuth is mocked so tests don't need a real DEVICE_JWT_SECRET.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import type { Express } from 'express';
import * as crypto from 'crypto';

// ── Mocks must be declared before imports of the modules they replace ────────

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: { admin: { getUserById: vi.fn() } },
  },
}));

vi.mock('../services/deviceCommandService.js', () => ({
  fetchPendingCommands: vi.fn(() => Promise.resolve([])),
  enqueueCommand: vi.fn(),
  ackCommand: vi.fn(),
  cancelPendingCommands: vi.fn(),
}));

vi.mock('../services/unlockTokenService.js', () => ({
  processHeartbeat: vi.fn(() =>
    Promise.resolve({
      status: 'allowed',
      token: 'test-token-hash',
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    })
  ),
  invalidateToken: vi.fn(),
}));

vi.mock('../services/swarmDecisionStore.js', () => ({
  hasActiveLockDeviceDecision: vi.fn(() => false),
}));

vi.mock('../services/nonceStore.js', () => ({
  nonceStore: {
    checkAndInsert: vi.fn(() => false), // No replay by default
    deviceNonceCount: vi.fn(() => 1),
  },
}));

vi.mock('../services/auditLogger.js', () => ({
  auditLog: vi.fn(() => Promise.resolve()),
  extractIp: vi.fn(() => '127.0.0.1'),
}));

vi.mock('../services/dashboardAnalytics.js', () => ({
  invalidateOrganizationCache: vi.fn(() => Promise.resolve()),
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

function buildValidPayload(
  deviceId: string,
  publicKeyHex: string,
  privateKey: Buffer,
  activity?: { current_activity: string; screen_content_summary: string }
): {
  device_id: string;
  timestamp: number;
  nonce: string;
  signature: string;
  telemetry: {
    status: string;
    agent_version: string;
    pending_commands: string[];
    current_activity?: string;
    screen_content_summary?: string;
  };
} {
  const timestamp = Date.now();
  const nonce = crypto.randomBytes(32).toString('hex'); // 64 hex chars
  const telemetry = {
    agent_version: '1.0.0',
    ...(activity && { current_activity: activity.current_activity }),
    pending_commands: [] as string[],
    ...(activity && { screen_content_summary: activity.screen_content_summary }),
    status: 'active',
  };
  const telemetryJson = JSON.stringify(telemetry);
  const telemetryHash = crypto.createHash('sha256').update(telemetryJson).digest('hex');
  const canonical = `${deviceId}|${timestamp}|${nonce}|${telemetryHash}`;
  // Wrap DER buffer in KeyObject for Ed25519 signing
  const privateKeyObj = crypto.createPrivateKey({ key: privateKey, format: 'der', type: 'pkcs8' });
  const signature = crypto
    .sign(null, Buffer.from(canonical, 'utf8'), privateKeyObj)
    .toString('hex');
  return { device_id: deviceId, timestamp, nonce, signature, telemetry };
}

async function createDeviceAuthorization(deviceId: string): Promise<string> {
  const { generateDeviceJWT } = await import('../lib/device-jwt.js');
  return `Bearer ${generateDeviceJWT({
    device_id: deviceId,
    user_id: 'user-123',
    device_uuid: 'device-uuid-123',
  })}`;
}

// ── Supabase mock factory ─────────────────────────────────────────────────────

function makeSupabaseMock(publicKeyHex: string, deviceId = 'test-device-001') {
  const activityUpdateEq = vi.fn(() => Promise.resolve({ error: null }));
  const update = vi.fn(() => ({ eq: activityUpdateEq }));

  return {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(() =>
            Promise.resolve({
              data: {
                id: 'device-uuid-123',
                device_id: deviceId,
                owner_id: 'user-123',
                organization_id: 'org-456',
                status: 'active',
                last_heartbeat: new Date().toISOString(),
                metadata: { public_key: publicKeyHex },
              },
              error: null,
            })
          ),
        })),
      })),
      insert: vi.fn(() => ({
        select: vi.fn(() => Promise.resolve({ data: null, error: null })),
      })),
      update,
    })),
    update,
    activityUpdateEq,
    rpc: vi.fn(() => Promise.resolve({ data: true, error: null })),
    auth: { admin: { getUserById: vi.fn() } },
  };
}

// ─────────────────────────────────────────────────────────────────────────────

describe('POST /api/child-devices/:device_id/heartbeat', () => {
  let app: Express;

  beforeEach(async () => {
    process.env.DEVICE_JWT_SECRET = 'test-secret-32-bytes-hex-1234567890abcdef1234567890abcdef';
    process.env.DATABASE_URL = 'postgresql://test';
    // Dynamic import so the module picks up mocks
    const childDevicesRouter = (await import('./childDevices.js')).default;
    app = express();
    app.use(express.json());
    app.use('/api/child-devices', childDevicesRouter);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  // ── TC-1: Happy path ────────────────────────────────────────────────────────
  describe('TC-1: Happy path — valid Device JWT + Ed25519 signature', () => {
    it('should return 200 OK with heartbeat response', async () => {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'der' },
        privateKeyEncoding: { type: 'pkcs8', format: 'der' },
      });
      // Strip 12-byte DER prefix to get raw 32-byte key as hex
      const publicKeyHex = publicKey.subarray(12).toString('hex');
      const device_id = 'test-device-001';
      const authorization = await createDeviceAuthorization(device_id);

      const { supabaseAdmin } = await import('../services/supabaseClient.js');
      Object.assign(supabaseAdmin as any, makeSupabaseMock(publicKeyHex, device_id));

      const payload = buildValidPayload(device_id, publicKeyHex, privateKey);

      const response = await request(app)
        .post(`/api/child-devices/${device_id}/heartbeat`)
        .set('Authorization', authorization)
        .send(payload);

      expect(response.status).toBe(200);
      expect(response.body.ok).toBe(true);
      expect(response.body.status).toBe('allowed');
      expect(response.body).toHaveProperty('server_time');
      expect(response.body).toHaveProperty('token');
      expect(response.body).toHaveProperty('expires_at');
      expect(response.body).toHaveProperty('pending_commands');
    });

    it('accepts activity fields only when included in the signed telemetry', async () => {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'der' },
        privateKeyEncoding: { type: 'pkcs8', format: 'der' },
      });
      const publicKeyHex = publicKey.subarray(12).toString('hex');
      const deviceId = 'test-device-activity';
      const supabaseMock = makeSupabaseMock(publicKeyHex, deviceId);
      const { supabaseAdmin } = await import('../services/supabaseClient.js');
      Object.assign(supabaseAdmin as any, supabaseMock);

      const payload = buildValidPayload(deviceId, publicKeyHex, privateKey, {
        current_activity: 'browsing',
        screen_content_summary: 'Web browsing',
      });
      const response = await request(app)
        .post(`/api/child-devices/${deviceId}/heartbeat`)
        .set('Authorization', await createDeviceAuthorization(deviceId))
        .send(payload);

      expect(response.status).toBe(200);
      expect(supabaseMock.update).toHaveBeenCalledWith({
        metadata: expect.objectContaining({
          public_key: publicKeyHex,
          current_activity: 'browsing',
          screen_content_summary: 'Web browsing',
        }),
      });
      expect(supabaseMock.activityUpdateEq).toHaveBeenCalledWith('device_id', deviceId);
    });
  });

  // ── TC-2: No JWT ────────────────────────────────────────────────────────────
  describe('TC-2: No JWT → 401 Unauthorized', () => {
    it('should return 401 when Authorization header is missing', async () => {
      const response = await request(app)
        .post('/api/child-devices/test-device-001/heartbeat')
        .send({
          device_id: 'test-device-001',
          timestamp: Date.now(),
          nonce: crypto.randomBytes(32).toString('hex'),
          signature: 'fake-signature',
          telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toMatch(/UNAUTHORIZED/i);
    });
  });

  // ── TC-3: Device not in DB → 404 ───────────────────────────────────────────
  describe('TC-3: Invalid device_id (not in DB) → 404', () => {
    it('should return 404 when device does not exist', async () => {
      const { supabaseAdmin } = await import('../services/supabaseClient.js');
      (supabaseAdmin as any).from = vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn(() =>
              Promise.resolve({
                data: null,
                error: { code: 'PGRST116', message: 'Row not found' },
              })
            ),
          })),
        })),
      }));
      (supabaseAdmin as any).rpc = vi.fn(() =>
        Promise.resolve({ data: null, error: { message: 'not found' } })
      );

      const device_id = 'nonexistent-device';
      const authorization = await createDeviceAuthorization(device_id);

      const response = await request(app)
        .post(`/api/child-devices/${device_id}/heartbeat`)
        .set('Authorization', authorization)
        .send({
          device_id,
          timestamp: Date.now(),
          nonce: crypto.randomBytes(32).toString('hex'),
          signature: '0'.repeat(128), // 64 bytes of zeros (64 hex bytes = 128 chars) — passes format check
          telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
        });

      expect(response.status).toBe(404);
    });
  });

  // ── TC-4: Rate limit → 429 ──────────────────────────────────────────────────
  describe('TC-4: Rate limit (11 requests in 60s) → 429', () => {
    it('should return 429 after exceeding rate limit', async () => {
      const device_id = 'test-device-rate-limit';
      const authorization = await createDeviceAuthorization(device_id);

      const requests = Array.from({ length: 11 }, () =>
        request(app)
          .post(`/api/child-devices/${device_id}/heartbeat`)
          .set('Authorization', authorization)
          .send({
            device_id,
            timestamp: Date.now(),
            nonce: crypto.randomBytes(32).toString('hex'),
            signature: 'fake-signature',
            telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
          })
      );

      const responses = await Promise.all(requests);
      const rateLimited = responses.filter((r) => r.status === 429);
      expect(rateLimited.length).toBeGreaterThan(0);

      const r429 = rateLimited[0]!;
      expect(r429.body.error).toMatch(/TOO_MANY_REQUESTS/i);
    });
  });

  // ── TC-5: Invalid signature → 401 ─────────────────────────────────────────
  describe('TC-5: Invalid signature → 401 UNAUTHORIZED_SIGNATURE', () => {
    it('should return 401 when Ed25519 signature is invalid', async () => {
      const { publicKey } = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'der' },
        privateKeyEncoding: { type: 'pkcs8', format: 'der' },
      });
      const publicKeyHex = publicKey.subarray(12).toString('hex');
      const device_id = 'test-device-001';
      const authorization = await createDeviceAuthorization(device_id);

      const { supabaseAdmin } = await import('../services/supabaseClient.js');
      Object.assign(supabaseAdmin as any, makeSupabaseMock(publicKeyHex, device_id));

      const response = await request(app)
        .post(`/api/child-devices/${device_id}/heartbeat`)
        .set('Authorization', authorization)
        .send({
          device_id,
          timestamp: Date.now(),
          nonce: crypto.randomBytes(32).toString('hex'),
          // 64 bytes (128 hex chars) of zeros — wrong signature for the real public key
          signature: '00'.repeat(64),
          telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toMatch(/UNAUTHORIZED_SIGNATURE/i);
    });
  });

  // ── P-1: Timestamp skew > 60s → 401 TIMESTAMP_SKEW ────────────────────────
  describe('Preservation P-1: Timestamp skew rejection', () => {
    it('should reject heartbeat with timestamp > 60s in the past', async () => {
      const { publicKey } = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'der' },
        privateKeyEncoding: { type: 'pkcs8', format: 'der' },
      });
      const publicKeyHex = publicKey.subarray(12).toString('hex');
      const device_id = 'test-device-001';
      const authorization = await createDeviceAuthorization(device_id);

      const { supabaseAdmin } = await import('../services/supabaseClient.js');
      Object.assign(supabaseAdmin as any, makeSupabaseMock(publicKeyHex, device_id));

      // 70 seconds in the past
      const response = await request(app)
        .post(`/api/child-devices/${device_id}/heartbeat`)
        .set('Authorization', authorization)
        .send({
          device_id,
          timestamp: Date.now() - 70_000,
          nonce: crypto.randomBytes(32).toString('hex'),
          signature: '00'.repeat(64),
          telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('TIMESTAMP_SKEW');
    });

    it('should reject heartbeat with timestamp > 60s in the future', async () => {
      const device_id = 'test-device-001';
      const authorization = await createDeviceAuthorization(device_id);
      const response = await request(app)
        .post(`/api/child-devices/${device_id}/heartbeat`)
        .set('Authorization', authorization)
        .send({
          device_id,
          timestamp: Date.now() + 70_000, // 70s in the future
          nonce: crypto.randomBytes(32).toString('hex'),
          signature: '00'.repeat(64),
          telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('TIMESTAMP_SKEW');
    });
  });

  // ── P-2: Invalid nonce format → 401 UNAUTHORIZED_SIGNATURE ────────────────
  describe('Preservation P-2: Nonce format rejection', () => {
    it('should reject nonce shorter than 64 chars', async () => {
      const device_id = 'test-device-001';
      const authorization = await createDeviceAuthorization(device_id);
      const response = await request(app)
        .post(`/api/child-devices/${device_id}/heartbeat`)
        .set('Authorization', authorization)
        .send({
          device_id,
          timestamp: Date.now(),
          nonce: 'short-nonce', // Invalid: not 64 hex chars
          signature: '00'.repeat(64),
          telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('UNAUTHORIZED_SIGNATURE');
    });

    it('should reject nonce with non-hex characters', async () => {
      const device_id = 'test-device-001';
      const authorization = await createDeviceAuthorization(device_id);
      // 64 chars but contains 'xyz' (not valid hex)
      const response = await request(app)
        .post(`/api/child-devices/${device_id}/heartbeat`)
        .set('Authorization', authorization)
        .send({
          device_id,
          timestamp: Date.now(),
          nonce: 'xyz' + '0'.repeat(61), // Invalid hex chars
          signature: '00'.repeat(64),
          telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('UNAUTHORIZED_SIGNATURE');
    });
  });
});
