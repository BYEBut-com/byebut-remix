#!/usr/bin/env npx tsx
/**
 * smoke-e2e.ts — Ticket 2.2
 *
 * Flujo completo E2E sin mocks:
 *   1. POST /api/v1/child-devices/register  → recibe device_id, device_token
 *   2. POST /api/v1/child-devices/:id/heartbeat × 3  (Ed25519 firmado)
 *   3. Verifica en Supabase que last_heartbeat se actualizó
 *   4. Imprime tabla  step | result | PASS/FAIL
 *
 * Prerequisitos:
 *   - npm run dev:server  (o dev:all) corriendo en :3002
 *   - BYEBUT_PARENT_USER_ID en .env  (UUID de un usuario real en Supabase)
 *   - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY en .env
 *
 * Uso:
 *   npx tsx scripts/smoke-e2e.ts
 *   # o bien:
 *   npm run smoke:e2e
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// ── Cargar .env desde la raíz del proyecto ────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(rootDir, '.env.local'), override: false });

// ── Config ────────────────────────────────────────────────────────────────
const BASE_URL    = process.env['BYEBUT_BACKEND_URL']  || 'http://localhost:3002';
const PARENT_ID   = process.env['BYEBUT_PARENT_USER_ID'] || '';
const SUPA_URL    = process.env['SUPABASE_URL']         || '';
const SUPA_KEY    = process.env['SUPABASE_SERVICE_ROLE_KEY'] || '';
const HB_COUNT    = 3;

// ── Result table ──────────────────────────────────────────────────────────
type Result = { step: string; result: string; status: 'PASS' | 'FAIL' };
const results: Result[] = [];
let allPass = true;

function row(step: string, result: string, pass: boolean) {
  const status = pass ? 'PASS' : 'FAIL';
  results.push({ step, result, status });
  if (!pass) allPass = false;
}

// ── Ed25519 helpers (Node built-in crypto — no PyNaCl needed) ─────────────
function genKeyPair() {
  return crypto.generateKeyPairSync('ed25519');
}

function pubKeyHex(pub: crypto.KeyObject): string {
  // Extract raw 32-byte key from SubjectPublicKeyInfo DER
  const der = pub.export({ type: 'spki', format: 'der' }) as Buffer;
  return der.slice(-32).toString('hex');
}

function signCanonical(priv: crypto.KeyObject, canonical: string): string {
  return crypto.sign(null, Buffer.from(canonical, 'utf8'), priv).toString('hex');
}

function sha256hex(s: string): string {
  return crypto.createHash('sha256').update(s, 'utf8').digest('hex');
}

// ── Main ──────────────────────────────────────────────────────────────────
async function main() {
  console.log('\n🔬  ByeBut Smoke E2E  —  Ticket 2.2\n');
  console.log(`   Backend : ${BASE_URL}`);
  console.log(`   Parent  : ${PARENT_ID || '(missing)'}\n`);

  // ── Pre-flight checks ───────────────────────────────────────────────────
  if (!PARENT_ID) {
    console.error('❌  BYEBUT_PARENT_USER_ID not set. Add it to .env or .env.local');
    process.exit(1);
  }
  if (!SUPA_URL || !SUPA_KEY) {
    console.error('❌  SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set.');
    process.exit(1);
  }

  // ── 0. Server health check ──────────────────────────────────────────────
  try {
    const h = await fetch(`${BASE_URL}/api/health`);
    // Accept 200 (healthy) or 503 (degraded but running — Redis/Sidecar down is expected in dev)
    const ok = h.status === 200 || h.status === 503;
    row('0. health', `HTTP ${h.status}`, ok);
    if (!ok) {
      printTable();
      process.exit(1);
    }
  } catch (e) {
    row('0. health', `Connection refused — is dev:server running?`, false);
    printTable();
    process.exit(1);
  }

  // ── 1. Generate Ed25519 key pair ────────────────────────────────────────
  const { privateKey, publicKey } = genKeyPair();
  const pubHex = pubKeyHex(publicKey);
  row('1. ed25519 keygen', `pub=${pubHex.slice(0, 16)}...`, pubHex.length === 64);

  // ── 2. Register device ──────────────────────────────────────────────────
  const registerPayload = {
    device_name: `smoke-e2e-${Date.now()}`,
    platform:    'windows',
    parent_user_id: PARENT_ID,
    public_key:  pubHex,
  };

  let deviceId   = '';
  let deviceToken = '';
  let regCode    = '';

  try {
    const r = await fetch(`${BASE_URL}/api/v1/child-devices/register`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(registerPayload),
    });
    const body = await r.json() as Record<string, any>;

    deviceId    = body['device_id']    ?? '';
    deviceToken = body['device_token'] ?? '';
    regCode     = body['registration_code'] ?? '';

    const ok = r.status === 201 && !!deviceId && !!deviceToken;
    row('2. register', `HTTP ${r.status} device_id=${deviceId.slice(0, 8)}...`, ok);

    if (!ok) {
      console.error('   Response:', JSON.stringify(body, null, 2));
      printTable();
      process.exit(1);
    }
  } catch (e) {
    row('2. register', `Error: ${(e as Error).message}`, false);
    printTable();
    process.exit(1);
  }

  // ── 3. Heartbeats × HB_COUNT ────────────────────────────────────────────
  for (let i = 1; i <= HB_COUNT; i++) {
    const nonce     = crypto.randomBytes(32).toString('hex');
    const timestamp = Date.now();
    const telemetry = { agent_version: '1.0.0', pending_commands: [] as string[], status: 'online' };
    // telemetry_json must use sorted keys — matches server's verifyHeartbeatSignature
    const telemetryJson = JSON.stringify(telemetry, Object.keys(telemetry).sort());
    const telemetryHash = sha256hex(telemetryJson);
    const canonical     = `${deviceId}|${timestamp}|${nonce}|${telemetryHash}`;
    const signature     = signCanonical(privateKey, canonical);

    const hbPayload = {
      device_id:          deviceId,
      timestamp,
      nonce,
      signature,
      telemetry,
      current_token_hash: '',
    };

    try {
      const h = await fetch(`${BASE_URL}/api/v1/child-devices/${deviceId}/heartbeat`, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${deviceToken}`,
        },
        body: JSON.stringify(hbPayload),
      });
      const hbody = await h.json() as Record<string, any>;
      const ok    = h.status === 200 && hbody['ok'] === true && hbody['status'] === 'allowed';
      row(`3.${i}. heartbeat`, `HTTP ${h.status} status=${hbody['status']}`, ok);

      if (!ok) {
        console.error(`   Heartbeat ${i} error:`, JSON.stringify(hbody, null, 2));
      }
    } catch (e) {
      row(`3.${i}. heartbeat`, `Error: ${(e as Error).message}`, false);
    }

    // Small delay between heartbeats to avoid nonce collision in the same ms
    if (i < HB_COUNT) await new Promise(r => setTimeout(r, 200));
  }

  // ── 4. Verify last_heartbeat in Supabase ────────────────────────────────
  try {
    const supa = createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: false } });
    const { data, error } = await supa
      .from('devices_unified')
      .select('device_id, last_heartbeat, status, owner_id')
      .eq('device_id', deviceId)
      .single();

    if (error || !data) {
      row('4. supabase verify', `Not found: ${error?.message}`, false);
    } else {
      const hasHeartbeat = !!data['last_heartbeat'];
      const isOnline     = data['status'] === 'online';
      const ownerOk      = data['owner_id'] === PARENT_ID;
      const ok = hasHeartbeat && isOnline && ownerOk;
      row(
        '4. supabase verify',
        `last_heartbeat=${data['last_heartbeat']} status=${data['status']} owner_ok=${ownerOk}`,
        ok,
      );
    }
  } catch (e) {
    row('4. supabase verify', `Error: ${(e as Error).message}`, false);
  }

  // ── 5. Print table and exit ──────────────────────────────────────────────
  printTable();

  console.log(`\n${allPass ? '✅  ALL PASS' : '❌  SOME FAILURES'}\n`);
  process.exit(allPass ? 0 : 1);
}

function printTable() {
  const w = [30, 65, 6];
  const line = '+' + w.map(n => '-'.repeat(n + 2)).join('+') + '+';
  const cell = (s: string, n: number) => ` ${s.slice(0, n).padEnd(n)} `;

  console.log('\n' + line);
  console.log('|' + cell('step', w[0]) + '|' + cell('result', w[1]) + '|' + cell('status', w[2]) + '|');
  console.log(line);
  for (const r of results) {
    console.log('|' + cell(r.step, w[0]) + '|' + cell(r.result, w[1]) + '|' + cell(r.status, w[2]) + '|');
  }
  console.log(line);
}

main().catch(err => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
