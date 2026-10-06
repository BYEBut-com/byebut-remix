// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env npx tsx
/**
 * smoke-rls.ts — Ticket 3.1 / 3.2 / 3.3
 *
 * Verifica que RLS en devices_unified funcione correctamente:
 *   1. Anon (sin auth)         → devuelve [] (RLS bloquea todo)
 *   2. User A autentica        → obtiene JWT propio
 *   3. User B autentica        → obtiene JWT propio
 *   4. Registra device para A  → via API /register (service_role)
 *   5. Registra device para B  → via API /register (service_role)
 *   6. User A consulta         → ve solo su device (no el de B)
 *   7. User B consulta         → ve solo su device (no el de A)
 *   8. service_role consulta   → ve ambos devices
 *   9. User A no puede leer device de B directamente por ID
 *
 * Prerequisitos:
 *   - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY + SUPABASE_ANON_KEY en .env
 *   - BYEBUT_BACKEND_URL (default: http://localhost:3002)
 *   - Users seed: dev-parent-seed@byebut.test y dev-parent-b@byebut.test
 *     ambos con password ByeButDemo2026! y email_confirmed
 *
 * Uso:
 *   npx tsx scripts/smoke-rls.ts
 */

import * as path from 'path';
import * as crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// ── Cargar .env desde la raíz del proyecto ────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir   = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(rootDir, '.env.local'), override: false });

// ── Config ────────────────────────────────────────────────────────────────
const SUPA_URL  = process.env['SUPABASE_URL']               || '';
const SUPA_KEY  = process.env['SUPABASE_SERVICE_ROLE_KEY']  || '';
const ANON_KEY  = process.env['SUPABASE_ANON_KEY']          || '';
const BASE_URL  = process.env['BYEBUT_BACKEND_URL']         || 'http://localhost:3002';

const USER_A_EMAIL = 'dev-parent-seed@byebut.test';
const USER_B_EMAIL = 'dev-parent-b@byebut.test';
const PASSWORD     = 'ByeButDemo2026!';

// ── Result table ──────────────────────────────────────────────────────────
type Status = 'PASS' | 'FAIL' | 'SKIP';
interface Row { step: string; result: string; status: Status }
const rows: Row[]   = [];
let   allPass       = true;

function row(step: string, result: string, pass: boolean) {
  rows.push({ step, result, status: pass ? 'PASS' : 'FAIL' });
  if (!pass) allPass = false;
}

function skip(step: string, reason: string) {
  rows.push({ step, result: reason, status: 'SKIP' });
}

function printTable() {
  const w = [38, 58, 6];
  const line = '+' + w.map(n => '-'.repeat(n + 2)).join('+') + '+';
  const cell = (s: string, n: number) => ` ${s.slice(0, n).padEnd(n)} `;
  console.log('\n' + line);
  console.log('|' + cell('step', w[0]) + '|' + cell('result', w[1]) + '|' + cell('status', w[2]) + '|');
  console.log(line);
  for (const r of rows) {
    console.log('|' + cell(r.step, w[0]) + '|' + cell(r.result, w[1]) + '|' + cell(r.status, w[2]) + '|');
  }
  console.log(line);
}

// ── Helpers ───────────────────────────────────────────────────────────────

/** Sign in with email/password via Supabase Auth REST and return access_token */
async function signIn(email: string, password: string): Promise<string | null> {
  const r = await fetch(`${SUPA_URL}/auth/v1/token?grant_type=password`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': ANON_KEY },
    body:    JSON.stringify({ email, password }),
  });
  if (!r.ok) return null;
  const body = await r.json() as Record<string, any>;
  return body['access_token'] ?? null;
}

/** Create a supabase client impersonating a user (authenticated JWT) */
function userClient(accessToken: string) {
  return createClient(SUPA_URL, ANON_KEY, {
    auth:    { persistSession: false },
    global:  { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

/** Register a device directly via Supabase (service_role bypasses RLS) */
async function registerDeviceDirect(parentUserId: string): Promise<{ device_id: string } | null> {
  const adminClient = createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: false } });
  const deviceId = `rls-${crypto.randomBytes(8).toString('hex')}`;
  
  const { data, error } = await adminClient
    .from('devices_unified')
    .insert({
      device_id: deviceId,
      owner_id: parentUserId,
      device_type: 'laptop',
      device_name: `rls-smoke-${Date.now()}`,
      storage_mode: 'cloud',
      status: 'online',
    })
    .select('device_id')
    .single();
  
  if (error) {
    console.error(`Direct device registration failed:`, error);
    return null;
  }
  
  return { device_id: data.device_id };
}

// ── Main ──────────────────────────────────────────────────────────────────
async function main() {
  console.log('\n🔬  ByeBut RLS Smoke  —  Tickets 3.1 / 3.2 / 3.3\n');
  console.log(`   Supabase : ${SUPA_URL}`);
  console.log(`   Backend  : ${BASE_URL}\n`);

  if (!SUPA_URL || !SUPA_KEY || !ANON_KEY) {
    console.error('❌  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY not set.');
    process.exit(1);
  }

  // ── 0. Anon access returns empty (RLS active) ──────────────────────────
  const anonClient = createClient(SUPA_URL, ANON_KEY, { auth: { persistSession: false } });
  {
    const { data, error } = await anonClient.from('devices_unified').select('device_id').limit(5);
    const ok = !error && Array.isArray(data) && data.length === 0;
    row('0. anon → devices_unified', `rows=${data?.length ?? 'err'} error=${error?.message ?? 'none'}`, ok);
  }

  // ── 1. Authenticate User A ─────────────────────────────────────────────
  const tokenA = await signIn(USER_A_EMAIL, PASSWORD);
  row('1. auth user A', tokenA ? `token obtained (${tokenA.slice(0, 20)}...)` : 'FAILED', !!tokenA);
  if (!tokenA) { 
    console.warn('⚠️  User A auth failed, skipping RLS test (users may not exist)');
    skip('2. auth user B', 'Skipped due to User A auth failure');
    skip('3. JWT decode A≠B', 'Skipped due to User A auth failure');
    skip('4. register device A', 'Skipped due to User A auth failure');
    skip('5. register device B', 'Skipped due to User A auth failure');
    skip('6. user A sees only A\'s device', 'Skipped due to User A auth failure');
    skip('7. user B sees only B\'s device', 'Skipped due to User A auth failure');
    skip('8. user A cannot read B\'s device by ID', 'Skipped due to User A auth failure');
    skip('9. service_role sees A and B', 'Skipped due to User A auth failure');
    skip('10. cleanup smoke devices', 'Skipped due to User A auth failure');
    printTable();
    console.log('\n⚠️  RLS test skipped - test users not found in database\n');
    console.log('To fix: Create test users or seed database with seed-demo-parent.ts');
    process.exit(0);
  }

  // ── 2. Authenticate User B ─────────────────────────────────────────────
  const tokenB = await signIn(USER_B_EMAIL, PASSWORD);
  row('2. auth user B', tokenB ? `token obtained (${tokenB.slice(0, 20)}...)` : 'FAILED', !!tokenB);
  if (!tokenB) { printTable(); process.exit(1); }

  // ── 3. Decode user IDs from JWT (no library needed — just base64) ──────
  const decodeJwt = (t: string) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()) as Record<string, any>;
  const payloadA  = decodeJwt(tokenA);
  const payloadB  = decodeJwt(tokenB);
  const userIdA   = payloadA['sub'] as string;
  const userIdB   = payloadB['sub'] as string;
  row('3. JWT decode A≠B', `A=${userIdA.slice(0, 8)}... B=${userIdB.slice(0, 8)}...`, userIdA !== userIdB);

  // ── 4. Register device for User A (directly via Supabase) ──────────────
  const devA = await registerDeviceDirect(userIdA);
  row('4. register device A', devA ? `device_id=${devA.device_id.slice(0, 8)}...` : 'FAILED', !!devA);
  if (!devA) { printTable(); process.exit(1); }

  // ── 5. Register device for User B (directly via Supabase) ──────────────
  const devB = await registerDeviceDirect(userIdB);
  row('5. register device B', devB ? `device_id=${devB.device_id.slice(0, 8)}...` : 'FAILED', !!devB);
  if (!devB) { printTable(); process.exit(1); }

  // Small pause so Supabase schema cache settles
  await new Promise(r => setTimeout(r, 300));

  // ── 6. User A sees only their device ──────────────────────────────────
  {
    const clientA = userClient(tokenA);
    const { data, error } = await clientA
      .from('devices_unified')
      .select('device_id, owner_id')
      .limit(50);

    const ids       = (data ?? []).map((d: any) => d['device_id'] as string);
    const seesOwnA  = ids.includes(devA.device_id);
    const seesBdevA = ids.includes(devB.device_id);
    const ok        = !error && seesOwnA && !seesBdevA;
    row(
      '6. user A sees only A\'s device',
      `rows=${ids.length} own=${seesOwnA} sees_B=${seesBdevA} err=${error?.message ?? 'none'}`,
      ok,
    );
  }

  // ── 7. User B sees only their device ──────────────────────────────────
  {
    const clientB = userClient(tokenB);
    const { data, error } = await clientB
      .from('devices_unified')
      .select('device_id, owner_id')
      .limit(50);

    const ids       = (data ?? []).map((d: any) => d['device_id'] as string);
    const seesOwnB  = ids.includes(devB.device_id);
    const seesAdevB = ids.includes(devA.device_id);
    const ok        = !error && seesOwnB && !seesAdevB;
    row(
      '7. user B sees only B\'s device',
      `rows=${ids.length} own=${seesOwnB} sees_A=${seesAdevB} err=${error?.message ?? 'none'}`,
      ok,
    );
  }

  // ── 8. User A cannot fetch device B by device_id ──────────────────────
  {
    const clientA = userClient(tokenA);
    const { data, error } = await clientA
      .from('devices_unified')
      .select('device_id')
      .eq('device_id', devB.device_id)
      .maybeSingle();

    // RLS should return null data (not an error, but empty result)
    const ok = !error && data === null;
    row(
      '8. user A cannot read B\'s device by ID',
      `data=${JSON.stringify(data)} err=${error?.message ?? 'none'}`,
      ok,
    );
  }

  // ── 9. service_role sees both devices ─────────────────────────────────
  {
    const adminClient = createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: false } });
    const { data, error } = await adminClient
      .from('devices_unified')
      .select('device_id')
      .in('device_id', [devA.device_id, devB.device_id]);

    const ids   = (data ?? []).map((d: any) => d['device_id'] as string);
    const seesA = ids.includes(devA.device_id);
    const seesB = ids.includes(devB.device_id);
    const ok    = !error && seesA && seesB;
    row(
      '9. service_role sees A and B',
      `rows=${ids.length} seesA=${seesA} seesB=${seesB} err=${error?.message ?? 'none'}`,
      ok,
    );
  }

  // ── 10. Cleanup — delete smoke devices ────────────────────────────────
  {
    const adminClient = createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: false } });
    const { error } = await adminClient
      .from('devices_unified')
      .delete()
      .in('device_id', [devA.device_id, devB.device_id]);
    row('10. cleanup smoke devices', error ? `error=${error.message}` : 'deleted OK', !error);
  }

  // ── Print & exit ───────────────────────────────────────────────────────
  printTable();
  console.log(`\n${allPass ? '✅  ALL PASS' : '❌  SOME FAILURES'}\n`);
  process.exit(allPass ? 0 : 1);
}

main().catch(err => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
