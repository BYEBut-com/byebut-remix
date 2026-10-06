/**
 * E2E Test Fixtures — Device Heartbeat Verification
 * Task 2: Test infrastructure setup
 */

import * as crypto from 'crypto';
import jwt from 'jsonwebtoken';

export const TEST_DEVICE_JWT_SECRET =
  process.env.DEVICE_JWT_SECRET || 'test-secret-for-testing-only-32bytes!!';

// ── ID generators ──────────────────────────────────────────────────────────

export function createTestUserId(): string {
  return `test-user-${crypto.randomUUID()}`;
}

export function createTestDeviceId(): string {
  return `test-dev-${crypto.randomBytes(8).toString('hex')}`;
}

// ── Ed25519 key utilities ──────────────────────────────────────────────────

export interface Ed25519KeyPair {
  publicKeyHex: string; // raw 32-byte key as hex (stored in DB metadata.public_key)
  publicKeyDer: Buffer; // full DER/SPKI encoded public key
  privateKeyDer: Buffer; // full DER/PKCS8 encoded private key
}

export function generateEd25519KeyPair(): Ed25519KeyPair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'der' },
  });
  // Strip 12-byte DER prefix to get raw 32-byte key
  const publicKeyHex = publicKey.subarray(12).toString('hex');
  return { publicKeyHex, publicKeyDer: publicKey, privateKeyDer: privateKey };
}

// ── Nonce & signature ──────────────────────────────────────────────────────

export function generateNonce(): string {
  return crypto.randomBytes(32).toString('hex'); // 64 valid hex chars
}

export function signHeartbeat(
  deviceId: string,
  timestamp: number,
  nonce: string,
  telemetry: { agent_version: string; pending_commands: number; status: string },
  privateKeyDer: Buffer
): string {
  // Canonical format must match verifyHeartbeatSignature in childDevices.ts:
  //   device_id|timestamp_ms|nonce|sha256(telemetry_json)
  // telemetry_json uses keys in lexicographic order: agent_version, pending_commands, status
  const telemetryJson = JSON.stringify({
    agent_version: telemetry.agent_version,
    pending_commands: telemetry.pending_commands,
    status: telemetry.status,
  });
  const telemetryHash = crypto.createHash('sha256').update(telemetryJson).digest('hex');
  const canonical = `${deviceId}|${timestamp}|${nonce}|${telemetryHash}`;
  // Wrap DER buffer in KeyObject before signing
  const privateKeyObj = crypto.createPrivateKey({
    key: privateKeyDer,
    format: 'der',
    type: 'pkcs8',
  });
  return crypto.sign(null, Buffer.from(canonical, 'utf8'), privateKeyObj).toString('hex');
}

// ── Payload builders ───────────────────────────────────────────────────────

export function createValidHeartbeatPayload(
  deviceId: string,
  keyPair: Ed25519KeyPair,
  overrides?: Partial<{
    timestamp: number;
    nonce: string;
    telemetry: { agent_version: string; pending_commands: number; status: string };
  }>
) {
  const timestamp = overrides?.timestamp ?? Date.now();
  const nonce = overrides?.nonce ?? generateNonce();
  const telemetry = overrides?.telemetry ?? {
    agent_version: '1.0.0',
    pending_commands: 0,
    status: 'active',
  };
  const signature = signHeartbeat(deviceId, timestamp, nonce, telemetry, keyPair.privateKeyDer);
  return { device_id: deviceId, timestamp, nonce, signature, telemetry };
}

export function createInvalidJWT(): string {
  // Return a syntactically malformed JWT
  return 'eyJhbGciOiJIUzI1NiJ9.invalid.payload';
}

// ── Device JWT generation ──────────────────────────────────────────────────

export function generateDeviceJWT(
  deviceId: string,
  userId: string,
  deviceUuid?: string,
  secret?: string
): string {
  const s = secret || TEST_DEVICE_JWT_SECRET;
  return jwt.sign(
    {
      device_id: deviceId,
      user_id: userId,
      device_uuid: deviceUuid || crypto.randomUUID(),
    },
    s,
    {
      algorithm: 'HS256',
      expiresIn: '24h',
      issuer: 'byebut-api',
      audience: 'device-agent',
    }
  );
}
