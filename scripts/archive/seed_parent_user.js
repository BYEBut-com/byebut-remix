#!/usr/bin/env node
// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Seed: crea un parent de prueba en auth.users via SERVICE_ROLE_KEY.
 *
 * Uso:
 *   node scripts/seed_parent_user.js
 *
 * Requiere en .env (raíz del repo):
 *   SUPABASE_URL=https://xxxx.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=eyJ...
 *
 * Imprime el UUID del parent creado (o existente).
 * Ese UUID va en BYEBUT_PARENT_USER_ID= en device-agent/.env
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ─── Load .env manually (no dotenv dep required) ────────────────────────────
function loadEnv(envPath) {
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, 'utf8').split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv(resolve(ROOT, '.env'));
loadEnv(resolve(ROOT, '.env.local'));

// ─── Config ──────────────────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const TEST_EMAIL = 'dev-parent-seed@byebut.test';
const TEST_PASSWORD = 'ByeButDemo2026!'; // only used for dev/test

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  console.log(`Seeding parent user: ${TEST_EMAIL}`);

  // Try to create; if email already exists, fetch by email via admin API
  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
    email_confirm: true, // skip confirmation email
    user_metadata: { role: 'parent', seed: true },
  });

  if (!createError && created?.user) {
    const uid = created.user.id;
    console.log(`✅ Created parent user`);
    console.log(`   UUID : ${uid}`);
    console.log(`   Email: ${TEST_EMAIL}`);
    console.log(`\nAdd to device-agent/.env:`);
    console.log(`BYEBUT_PARENT_USER_ID=${uid}`);
    return uid;
  }

  // If user already exists (422), fetch it
  if (createError?.message?.includes('already been registered') || createError?.status === 422) {
    console.log('User already exists — fetching by email...');
    const { data: list, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 });
    if (listError) {
      console.error('ERROR fetching users:', listError.message);
      process.exit(1);
    }
    const existing = list.users.find((u) => u.email === TEST_EMAIL);
    if (!existing) {
      console.error('ERROR: could not find existing user with that email');
      process.exit(1);
    }
    const uid = existing.id;
    console.log(`ℹ️  User already exists`);
    console.log(`   UUID : ${uid}`);
    console.log(`   Email: ${TEST_EMAIL}`);
    console.log(`\nAdd to device-agent/.env:`);
    console.log(`BYEBUT_PARENT_USER_ID=${uid}`);
    return uid;
  }

  console.error('ERROR creating user:', createError?.message);
  process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
