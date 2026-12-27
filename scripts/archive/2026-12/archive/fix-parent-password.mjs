#!/usr/bin/env node
/**
 * Fix script: Setea la password correcta al parent seed user
 * + Asegura email_confirmed = true
 * 
 * Uso:
 *   node scripts/fix-parent-password.mjs
 * 
 * Requiere:
 *   SUPABASE_SERVICE_ROLE_KEY en .env
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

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

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const TEST_EMAIL = 'dev-parent-seed@byebut.test';
const TEST_PASSWORD = 'ByeButDemo2026!';
const PARENT_UUID = 'b7bdb392-1487-4d4a-86f3-f89a37fec8d6';

async function main() {
  console.log(`Fixing parent user: ${TEST_EMAIL}`);

  // Update user password + email_confirm + metadata
  const { data, error } = await supabase.auth.admin.updateUserById(PARENT_UUID, {
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { role: 'parent', seed: true },
  });

  if (error) {
    console.error('ERROR updating user:', error.message);
    process.exit(1);
  }

  console.log(`✅ Updated parent user`);
  console.log(`   UUID : ${PARENT_UUID}`);
  console.log(`   Email: ${TEST_EMAIL}`);
  console.log(`   Password set to: ByeButDemo2026!`);
  console.log(`   Email confirmed: true`);
}

main().catch(e => { console.error(e); process.exit(1); });
