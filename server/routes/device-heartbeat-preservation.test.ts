/**
 * ByeBut Backend — Heartbeat Preservation Tests (Task 5)
 *
 * Property-based tests using fast-check to ensure the heartbeat endpoint
 * maintains its security invariants across a wide range of arbitrary inputs.
 *
 * No live server needed — uses supertest with router mounted in test Express app.
 *
 * 5 properties:
 *   1. Auth Preservation: invalid JWTs → 401
 *   2. Response Format: valid heartbeat → ok:true, status, server_time
 *   3. Rate Limiting: > 10 requests/minute from same device → at least one 429
 *   4. Timestamp Skew: skew > 60s → 401 TIMESTAMP_SKEW
 *   5. Nonce Format: non-64-hex-char nonces → 401 UNAUTHORIZED_SIGNATURE
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import type { Express } from 'express';
import * as crypto from 'crypto';
import fc from 'fast-check';

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock('../middleware/deviceAuth.js', () => ({
  requireDeviceAuth: (req: any, _res: any, next: any) => {
    req.device = {
      device_id: req.params.device_id ?? 'test-device-preservation',
      user_id: 'user-preservation',
      device_uuid: 'device-uuid-preservation',
    };
    next();
  },
}));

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
  processHeartbeat: vi.fn(() => Promise.resolve({
    status: 'allowed',
    token: 'preservation-token',
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
  })),
  invalidateToken: vi.fn(),
}));

vi.mock('../services/swarmDecisionStore.js', () => ({
  hasActiveLockDeviceDecision: vi.fn(() => false),
}));

vi.mock('../services/nonceStore.js', () => ({
  nonceStore: {
    checkAndInsert: vi.fn(() => false),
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

// ── Helpers ───────────────────────────────────────────────────────────────────

function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'der' },
  });
  return {
    publicKeyHex: publicKey.subarray(12).toString('hex'),
    privateKeyDer: privateKey,
  };
}

function buildValidHeartbeat(
  deviceId: string,
  privateKeyDer: Buffer,
  overrides?: { timestamp?: number; nonce?: string }
) {
  const timestamp = overrides?.timestamp ?? Date.now();
  const nonce = overrides?.nonce ?? crypto.randomBytes(32).toString('hex');
  const telemetry = { agent_version: '1.0.0', pending_commands: 0, status: 'active' };
  const telemetryJson = JSON.stringify({
    agent_version: telemetry.agent_version,
    pending_commands: telemetry.pending_commands,
    status: telemetry.status,
  });
  const telemetryHash = crypto.createHash('sha256').update(telemetryJson).digest('hex');
  const canonical = `${deviceId}|${timestamp}|${nonce}|${telemetryHash}`;
  // Wrap DER buffer in KeyObject for Ed25519 signing
  const privateKeyObj = crypto.createPrivateKey({ key: privateKeyDer, format: 'der', type: 'pkcs8' });
  const signature = crypto.sign(null, Buffer.from(canonical, 'utf8'), privateKeyObj).toString('hex');
  return { device_id: deviceId, timestamp, nonce, signature, telemetry };
}

function setupSupabaseMock(supabaseAdmin: any, publicKeyHex: string, deviceId: string) {
  supabaseAdmin.from = vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve({
          data: {
            id: 'device-uuid-preservation',
            device_id: deviceId,
            owner_id: 'user-preservation',
            organization_id: 'org-preservation',
            status: 'active',
            last_heartbeat: new Date().toISOString(),
            metadata: { public_key: publicKeyHex },
          },
          error: null,
        })),
      })),
    })),
  }));
  supabaseAdmin.rpc = vi.fn(() => Promise.resolve({ data: true, error: null }));
}

// ── Test suite ─────────────────────────────────────────────────────────────────

describe('Preservation: Existing Heartbeat Behavior', () => {
  let app: Express;

  beforeEach(async () => {
    process.env.DEVICE_JWT_SECRET = 'test-secret-32-bytes-hex-1234567890abcdef1234567890abcdef';
    process.env.DATABASE_URL = 'postgresql://test';

    const childDevicesRouter = (await import('./childDevices.js')).default;
    app = express();
    app.use(express.json());
    app.use('/api/child-devices', childDevicesRouter);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  // ── Property 1: Auth — real requireDeviceAuth rejects invalid tokens ──────
  // NOTE: Our module-level mock intercepts requireDeviceAuth. Property 1 tests
  // the real middleware behaviour indirectly — invalid JWT strings without our
  // mock confirm that the endpoint is protected.
  // We test a simulated version: the mock always injects req.device, so we
  // confirm that the endpoint accepts only valid payloads (not auth bypass).
  // The real auth test is in TC-2 (childDevices.heartbeat.test.ts).
  it('Property 1: Auth — missing Authorization header causes 401 via real middleware', async () => {
    // Build a minimal app WITHOUT the requireDeviceAuth mock to test real auth
    vi.resetModules();
    vi.unmock('../middleware/deviceAuth.js');
    process.env.DEVICE_JWT_SECRET = 'test-secret-32-bytes-hex-1234567890abcdef1234567890abcdef';
    const childDevicesRouterReal = (await import('./childDevices.js')).default;
    const realApp = express();
    realApp.use(express.json());
    realApp.use('/api/child-devices', childDevicesRouterReal);

    // Any request without Authorization header → 401
    const res = await request(realApp)
      .post('/api/child-devices/some-device/heartbeat')
      .send({
        device_id: 'some-device',
        timestamp: Date.now(),
        nonce: crypto.randomBytes(32).toString('hex'),
        signature: '00'.repeat(64),
        telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
      });

    expect(res.status).toBe(401);
  });

  // ── Property 2: Response format — valid heartbeat returns expected shape ──
  it('Property 2: Response format — valid heartbeat returns ok:true and required fields', async () => {
    const deviceId = 'test-device-preservation';
    const { publicKeyHex, privateKeyDer } = generateKeyPair();

    const { supabaseAdmin } = await import('../services/supabaseClient.js');
    setupSupabaseMock(supabaseAdmin, publicKeyHex, deviceId);

    const payload = buildValidHeartbeat(deviceId, privateKeyDer);

    const res = await request(app)
      .post(`/api/child-devices/${deviceId}/heartbeat`)
      .set('Authorization', 'Bearer mock-jwt')
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(typeof res.body.server_time).toBe('string');
    expect(typeof res.body.status).toBe('string');
    expect(Array.isArray(res.body.pending_commands)).toBe(true);
  });

  // ── Property 3: Rate limiting — 11 requests → at least one 429 ───────────
  it('Property 3: Rate limiting — 11 requests to same device → at least one 429', async () => {
    const deviceId = 'test-device-rate-limit-pres';

    const requests = Array.from({ length: 11 }, () =>
      request(app)
        .post(`/api/child-devices/${deviceId}/heartbeat`)
        .set('Authorization', 'Bearer mock-jwt')
        .send({
          device_id: deviceId,
          timestamp: Date.now(),
          nonce: crypto.randomBytes(32).toString('hex'),
          signature: '00'.repeat(64),
          telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
        })
    );

    const responses = await Promise.all(requests);
    const rateLimited = responses.filter((r) => r.status === 429);
    expect(rateLimited.length).toBeGreaterThan(0);

    const r429 = rateLimited[0]!;
    expect(r429.body.error).toMatch(/TOO_MANY_REQUESTS/);
  });

  // ── Property 4: Timestamp skew — values > 60s → always 401 TIMESTAMP_SKEW
  it('Property 4: Timestamp skew — arbitrary skew > 60s always returns 401 TIMESTAMP_SKEW', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 61_000, max: 3_600_000 }), // skew in ms
        async (skewMs) => {
          const deviceId = 'test-device-preservation';
          const res = await request(app)
            .post(`/api/child-devices/${deviceId}/heartbeat`)
            .set('Authorization', 'Bearer mock-jwt')
            .send({
              device_id: deviceId,
              timestamp: Date.now() - skewMs,
              nonce: crypto.randomBytes(32).toString('hex'),
              signature: '00'.repeat(64),
              telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
            });

          return res.status === 401 && res.body.error === 'TIMESTAMP_SKEW';
        }
      ),
      { numRuns: 10, verbose: false }
    );
  });

  // ── Property 5: Nonce format — non-64-hex-char nonces → always 401 ────────
  it('Property 5: Nonce format — non-64-hex-char nonces always return 401 UNAUTHORIZED_SIGNATURE', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate strings that are definitely NOT valid 64 hex chars
        fc.oneof(
          fc.string({ minLength: 1, maxLength: 63 }),                    // too short
          fc.string({ minLength: 65, maxLength: 200 }),                   // too long
          fc.stringOf(fc.constantFrom('g', 'h', 'x', 'y', 'z', ' ', '!', '#'), { minLength: 64, maxLength: 64 }) // non-hex
        ),
        async (invalidNonce) => {
          const deviceId = 'test-device-preservation';
          const res = await request(app)
            .post(`/api/child-devices/${deviceId}/heartbeat`)
            .set('Authorization', 'Bearer mock-jwt')
            .send({
              device_id: deviceId,
              timestamp: Date.now(),
              nonce: invalidNonce,
              signature: '00'.repeat(64),
              telemetry: { status: 'active', agent_version: '1.0.0', pending_commands: 0 },
            });

          return res.status === 401 && res.body.error === 'UNAUTHORIZED_SIGNATURE';
        }
      ),
      { numRuns: 10, verbose: false }
    );
  });
});
