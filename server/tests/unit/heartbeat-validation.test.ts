/**
 * ByeBut Backend — Heartbeat Validation Unit Tests (Task 6)
 *
 * Tests heartbeat payload validation logic via the router (supertest, no live server).
 * Functions like verifyHeartbeatSignature are module-scoped in childDevices.ts,
 * so we test their effects by exercising the endpoint.
 *
 * 6 validation cases:
 *   1. Nonce invalid (not 64 hex chars) → 401 UNAUTHORIZED_SIGNATURE
 *   2. Timestamp skew > 60s → 401 TIMESTAMP_SKEW
 *   3. Timestamp skew < 60s → passes timestamp check
 *   4. Signature invalid (correct format, wrong key) → 401 UNAUTHORIZED_SIGNATURE
 *   5. Nonce replay (same nonce twice) → 401 NONCE_REPLAY on second attempt
 *   6. Device not in DB → 404
 *
 * Note: battery_level is not validated by the current endpoint — omitted.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import type { Express } from 'express';
import * as crypto from 'crypto';

// ── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../../services/supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: { admin: { getUserById: vi.fn() } },
  },
}));

vi.mock('../../services/deviceCommandService.js', () => ({
  fetchPendingCommands: vi.fn(() => Promise.resolve([])),
  enqueueCommand: vi.fn(),
  ackCommand: vi.fn(),
  cancelPendingCommands: vi.fn(),
}));

vi.mock('../../services/unlockTokenService.js', () => ({
  processHeartbeat: vi.fn(() =>
    Promise.resolve({
      status: 'allowed',
      token: 'test-token-hash',
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    })
  ),
  invalidateToken: vi.fn(),
}));

vi.mock('../../services/swarmDecisionStore.js', () => ({
  hasActiveLockDeviceDecision: vi.fn(() => false),
}));

vi.mock('../../services/nonceStore.js', () => ({
  nonceStore: {
    checkAndInsert: vi.fn(() => false),
    deviceNonceCount: vi.fn(() => 1),
  },
}));

vi.mock('../../services/auditLogger.js', () => ({
  auditLog: vi.fn(() => Promise.resolve()),
  extractIp: vi.fn(() => '127.0.0.1'),
}));

vi.mock('../../services/dashboardAnalytics.js', () => ({
  invalidateOrganizationCache: vi.fn(() => Promise.resolve()),
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeDeviceRecord(publicKeyHex: string, deviceId = 'test-device-val') {
  return {
    id: 'device-uuid-val',
    device_id: deviceId,
    owner_id: 'user-123',
    organization_id: 'org-456',
    status: 'active',
    last_heartbeat: new Date().toISOString(),
    metadata: { public_key: publicKeyHex },
  };
}

function makeSupabaseMock(publicKeyHex: string, deviceId = 'test-device-val') {
  return {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(() =>
            Promise.resolve({
              data: makeDeviceRecord(publicKeyHex, deviceId),
              error: null,
            })
          ),
        })),
      })),
    })),
    rpc: vi.fn(() => Promise.resolve({ data: true, error: null })),
    auth: { admin: { getUserById: vi.fn() } },
  };
}

function makeNonce() {
  return crypto.randomBytes(32).toString('hex'); // 64 valid hex chars
}

function makeSignedPayload(
  deviceId: string,
  privateKey: Buffer,
  overrides?: Partial<{
    timestamp: number;
    nonce: string;
  }>
) {
  const timestamp = overrides?.timestamp ?? Date.now();
  const nonce = overrides?.nonce ?? makeNonce();
  const telemetry = { status: 'active', agent_version: '1.0.0', pending_commands: 0 };
  const telemetryJson = JSON.stringify({
    agent_version: telemetry.agent_version,
    pending_commands: telemetry.pending_commands,
    status: telemetry.status,
  });
  const telemetryHash = crypto.createHash('sha256').update(telemetryJson).digest('hex');
  const canonical = `${deviceId}|${timestamp}|${nonce}|${telemetryHash}`;
  // Wrap DER buffer in a KeyObject before signing
  const privateKeyObj = crypto.createPrivateKey({ key: privateKey, format: 'der', type: 'pkcs8' });
  const signature = crypto
    .sign(null, Buffer.from(canonical, 'utf8'), privateKeyObj)
    .toString('hex');
  return { device_id: deviceId, timestamp, nonce, signature, telemetry };
}

async function createDeviceAuthorization(deviceId: string): Promise<string> {
  const { generateDeviceJWT } = await import('../../lib/device-jwt.js');
  return `Bearer ${generateDeviceJWT({
    device_id: deviceId,
    user_id: 'user-123',
    device_uuid: 'device-uuid-val',
  })}`;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Heartbeat Validation Unit Tests', () => {
  let app: Express;

  beforeEach(async () => {
    process.env.DEVICE_JWT_SECRET = 'test-secret-32-bytes-hex-1234567890abcdef1234567890abcdef';
    process.env.DATABASE_URL = 'postgresql://test';
    vi.resetModules();

    const childDevicesRouter = (await import('../../routes/childDevices.js')).default;
    app = express();
    app.use(express.json());
    app.use('/api/child-devices', childDevicesRouter);
  });

  afterEach(async () => {
    vi.clearAllMocks();
    const { nonceStore } = await import('../../services/nonceStore.js');
    vi.mocked(nonceStore.checkAndInsert).mockReset().mockReturnValue(false);
    vi.resetModules();
  });

  // Case 1: Nonce invalid (not 64 hex chars)
  it('Case 1 — nonce invalid (not 64 hex chars) → 401 UNAUTHORIZED_SIGNATURE', async () => {
    const device_id = 'test-device-val';
    const authorization = await createDeviceAuthorization(device_id);
    const { supabaseAdmin } = await import('../../services/supabaseClient.js');
    const { publicKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    Object.assign(
      supabaseAdmin as any,
      makeSupabaseMock(publicKey.subarray(12).toString('hex'), device_id)
    );

    const res = await request(app)
      .post(`/api/child-devices/${device_id}/heartbeat`)
      .set('Authorization', authorization)
      .send({
        device_id,
        timestamp: Date.now(),
        nonce: 'xyz', // Invalid — not 64 hex chars
        signature: '00'.repeat(64),
        telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
      });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED_SIGNATURE');
  });

  // Case 2: Timestamp skew > 60s → 401 TIMESTAMP_SKEW
  it('Case 2 — timestamp skew > 60s → 401 TIMESTAMP_SKEW', async () => {
    const device_id = 'test-device-val';
    const authorization = await createDeviceAuthorization(device_id);

    const res = await request(app)
      .post(`/api/child-devices/${device_id}/heartbeat`)
      .set('Authorization', authorization)
      .send({
        device_id,
        timestamp: Date.now() - 70_000, // 70s in the past
        nonce: makeNonce(),
        signature: '00'.repeat(64),
        telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
      });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('TIMESTAMP_SKEW');
  });

  // Case 3: Timestamp skew < 60s → passes timestamp check (may fail at signature)
  it('Case 3 — timestamp skew < 60s → does not fail on TIMESTAMP_SKEW', async () => {
    const device_id = 'test-device-val';
    const authorization = await createDeviceAuthorization(device_id);
    const { supabaseAdmin } = await import('../../services/supabaseClient.js');
    const { publicKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    Object.assign(
      supabaseAdmin as any,
      makeSupabaseMock(publicKey.subarray(12).toString('hex'), device_id)
    );

    const res = await request(app)
      .post(`/api/child-devices/${device_id}/heartbeat`)
      .set('Authorization', authorization)
      .send({
        device_id,
        timestamp: Date.now() - 30_000, // 30s skew — within allowed 60s
        nonce: makeNonce(),
        signature: '00'.repeat(64), // Wrong sig — but we'll hit UNAUTHORIZED_SIGNATURE, not TIMESTAMP_SKEW
        telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
      });

    // Should NOT be TIMESTAMP_SKEW — timestamp is acceptable
    expect(res.body.error).not.toBe('TIMESTAMP_SKEW');
    // Will be UNAUTHORIZED_SIGNATURE since signature is wrong
    expect([401, 404]).toContain(res.status);
  });

  // Case 4: Signature invalid (correct format 128 hex chars, wrong key) → 401 UNAUTHORIZED_SIGNATURE
  it('Case 4 — correct signature format but wrong key → 401 UNAUTHORIZED_SIGNATURE', async () => {
    const device_id = 'test-device-val';
    const authorization = await createDeviceAuthorization(device_id);
    const { supabaseAdmin } = await import('../../services/supabaseClient.js');
    // Generate one keypair for the DB record
    const { publicKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    Object.assign(
      supabaseAdmin as any,
      makeSupabaseMock(publicKey.subarray(12).toString('hex'), device_id)
    );

    // Sign with a DIFFERENT private key → signature won't verify
    const { privateKey: wrongPrivKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });

    const timestamp = Date.now();
    const nonce = makeNonce();
    const telemetry = { status: 'active', agent_version: '1.0.0', pending_commands: 0 };
    const telemetryJson = JSON.stringify({
      agent_version: telemetry.agent_version,
      pending_commands: telemetry.pending_commands,
      status: telemetry.status,
    });
    const telemetryHash = crypto.createHash('sha256').update(telemetryJson).digest('hex');
    const canonical = `${device_id}|${timestamp}|${nonce}|${telemetryHash}`;
    const wrongPrivKeyObj = crypto.createPrivateKey({
      key: wrongPrivKey,
      format: 'der',
      type: 'pkcs8',
    });
    const wrongSignature = crypto
      .sign(null, Buffer.from(canonical, 'utf8'), wrongPrivKeyObj)
      .toString('hex');

    const res = await request(app)
      .post(`/api/child-devices/${device_id}/heartbeat`)
      .set('Authorization', authorization)
      .send({ device_id, timestamp, nonce, signature: wrongSignature, telemetry });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED_SIGNATURE');
  });

  // Case 5: Nonce replay (same nonce twice) → 401 NONCE_REPLAY on second attempt
  it('Case 5 — nonce replay → 401 NONCE_REPLAY on second request', async () => {
    const device_id = 'test-device-val';
    const authorization = await createDeviceAuthorization(device_id);
    const { supabaseAdmin } = await import('../../services/supabaseClient.js');
    const { nonceStore } = await import('../../services/nonceStore.js');
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    const publicKeyHex = publicKey.subarray(12).toString('hex');
    Object.assign(supabaseAdmin as any, makeSupabaseMock(publicKeyHex, device_id));

    const sharedNonce = makeNonce();
    let callCount = 0;
    // First call: nonce is fresh. Second call: replay detected.
    (nonceStore.checkAndInsert as any).mockImplementation(() => {
      callCount++;
      return callCount > 1; // returns true (replay) on second call
    });

    // First request — should pass nonce check
    const payload1 = makeSignedPayload(device_id, privateKey, { nonce: sharedNonce });
    const res1 = await request(app)
      .post(`/api/child-devices/${device_id}/heartbeat`)
      .set('Authorization', authorization)
      .send(payload1);
    // First request may succeed (200) or fail for other reasons, but NOT NONCE_REPLAY
    expect(res1.body.error).not.toBe('NONCE_REPLAY');

    // Reset supabase mock for second request
    Object.assign(supabaseAdmin as any, makeSupabaseMock(publicKeyHex, device_id));

    // Second request with same nonce — should get NONCE_REPLAY
    const payload2 = makeSignedPayload(device_id, privateKey, { nonce: sharedNonce });
    const res2 = await request(app)
      .post(`/api/child-devices/${device_id}/heartbeat`)
      .set('Authorization', authorization)
      .send(payload2);

    expect(res2.status).toBe(401);
    expect(res2.body.error).toBe('NONCE_REPLAY');
  });

  // Case 6: Device not in DB → 404
  it('Case 6 — device not found in DB → 404', async () => {
    const device_id = 'nonexistent-device-val';
    const authorization = await createDeviceAuthorization(device_id);
    const { supabaseAdmin } = await import('../../services/supabaseClient.js');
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

    const res = await request(app)
      .post(`/api/child-devices/${device_id}/heartbeat`)
      .set('Authorization', authorization)
      .send({
        device_id,
        timestamp: Date.now(),
        nonce: makeNonce(),
        signature: '00'.repeat(64),
        telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
      });

    expect(res.status).toBe(404);
  });
});
