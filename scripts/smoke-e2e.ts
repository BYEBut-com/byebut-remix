// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env npx tsx
/**
 * smoke-e2e.ts — Ticket 2.2
 *
 * Flujo completo E2E sin mocks:
 *   1. POST /api/v1/devices/register  → recibe device_id, device_token
 *   2. POST /api/v1/auth/device-token → genera Device JWT
 *   3. POST /api/v1/devices/heartbeat × 3  (Device JWT)
 *   4. Verifica en Supabase que last_heartbeat se actualizó
 *   5. Imprime tabla  step | result | PASS/FAIL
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

  // ── 2. Register device (using devices_unified endpoint) ─────────────────
  const registerPayload = {
    device_id: `smoke-e2e-${Date.now()}`,
    device_type: 'laptop',
    device_name: `Smoke E2E Test ${Date.now()}`,
    storage_mode: 'cloud',
    metadata: { test: true, os: 'Windows 11' },
    agent_version: '1.0.0',
  };

  let deviceId   = '';
  let userId     = '';
  let userToken   = '';
  let deviceToken = '';

  try {
    // First, we need to get a user JWT token for the parent user
    // For now, we'll use the Supabase admin client to create a session
    const supa = createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: false } });
    
    // Create a test user if needed, or use existing parent
    const { data: { user }, error: userError } = await supa.auth.admin.createUser({
      email: `smoke-test-${Date.now()}@example.com`,
      password: 'TestPassword123!',
      email_confirm: true,
      user_metadata: { parent_id: PARENT_ID },
    });

    if (userError) {
      console.error('Failed to create test user:', userError);
      process.exit(1);
    }

    userId = user!.id;

    // Get session token
    const { data: sessionData, error: sessionError } = await supa.auth.signInWithPassword({
      email: user!.email!,
      password: 'TestPassword123!',
    });

    if (sessionError || !sessionData.session) {
      console.error('Failed to get session:', sessionError);
      process.exit(1);
    }

    userToken = sessionData.session.access_token;

    // Register device with user JWT
    const r = await fetch(`${BASE_URL}/api/v1/devices/register`, {
      method:  'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${userToken}`,
      },
      body: JSON.stringify(registerPayload),
    });
    const body = await r.json() as Record<string, any>;

    deviceId = body['device']?.['device_id'] ?? body['device_id'] ?? '';

    const ok = (r.status === 200 || r.status === 201) && !!deviceId;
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

  // ── 3. Generate Device JWT token ────────────────────────────────────────────
  try {
    const r = await fetch(`${BASE_URL}/api/v1/auth/device-token`, {
      method:  'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${userToken}`,
      },
      body: JSON.stringify({ device_id: deviceId }),
    });
    const body = await r.json() as Record<string, any>;

    deviceToken = body['device_token'] ?? '';

    const ok = r.status === 200 && !!deviceToken;
    row('3. device-token', `HTTP ${r.status} token=${deviceToken.slice(0, 16)}...`, ok);

    if (!ok) {
      console.error('   Response:', JSON.stringify(body, null, 2));
      printTable();
      process.exit(1);
    }
  } catch (e) {
    row('3. device-token', `Error: ${(e as Error).message}`, false);
    printTable();
    process.exit(1);
  }

  // ── 4. Heartbeats × HB_COUNT ────────────────────────────────────────────
  for (let i = 1; i <= HB_COUNT; i++) {
    const hbPayload = {
      status: 'online',
      battery_level: 85,
      metadata: { test: true, heartbeat_index: i },
    };

    try {
      const h = await fetch(`${BASE_URL}/api/v1/devices/heartbeat`, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${deviceToken}`,
        },
        body: JSON.stringify(hbPayload),
      });
      const hbody = await h.json() as Record<string, any>;
      const ok    = h.status === 200 && hbody['message'] === 'Heartbeat received';
      row(`4.${i}. heartbeat`, `HTTP ${h.status} cached=${hbody['cached']}`, ok);

      if (!ok) {
        console.error(`   Heartbeat ${i} error:`, JSON.stringify(hbody, null, 2));
      }
    } catch (e) {
      row(`4.${i}. heartbeat`, `Error: ${(e as Error).message}`, false);
    }

    // Small delay between heartbeats
    if (i < HB_COUNT) await new Promise(r => setTimeout(r, 200));
  }

  // ── 5. Verify last_heartbeat in Supabase ────────────────────────────────
  try {
    const supa = createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: false } });
    const { data, error } = await supa
      .from('devices_unified')
      .select('device_id, last_heartbeat, status, owner_id')
      .eq('device_id', deviceId)
      .single();

    if (error || !data) {
      row('5. supabase verify', `Not found: ${error?.message}`, false);
    } else {
      const hasHeartbeat = !!data['last_heartbeat'];
      const isOnline     = data['status'] === 'online';
      const ownerOk      = data['owner_id'] === userId;
      const ok = hasHeartbeat && isOnline && ownerOk;
      row(
        '5. supabase verify',
        `last_heartbeat=${data['last_heartbeat']} status=${data['status']} owner_ok=${ownerOk}`,
        ok,
      );
    }
  } catch (e) {
    row('5. supabase verify', `Error: ${(e as Error).message}`, false);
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
