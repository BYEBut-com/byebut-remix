// Purge único de usuarios efímeros de test en Supabase auth prod.
// Mismo contrato que e2e/global-teardown.ts: borra por patrón de email,
// preserva el seeded e2e-test-user@byebut-test.com.
// Uso: node scripts/purge-test-users.mjs [--dry-run]
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env');
const env = Object.fromEntries(
  fs
    .readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')];
    })
);

const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  console.error('Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en .env');
  process.exit(1);
}

const SEEDED_USER_EMAIL = 'e2e-test-user@byebut-test.com';
const EPHEMERAL_EMAIL =
  /^(e2e-(?!test-user@)[a-z0-9-]+|dbg-[a-z0-9-]+|probe-[a-z0-9-]+|test-user-[a-z0-9-]+)@(byebut-test\.com|byebut-test\.local)$/i;

const dryRun = process.argv.includes('--dry-run');
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const targets = [];
let scanned = 0;
for (let page = 1; page <= 50; page++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
  if (error) {
    console.error('listUsers failed:', error.message);
    process.exit(1);
  }
  const users = data?.users ?? [];
  if (users.length === 0) break;
  scanned += users.length;
  for (const u of users) {
    const email = u.email ?? '';
    if (email === SEEDED_USER_EMAIL) continue;
    if (EPHEMERAL_EMAIL.test(email)) targets.push({ id: u.id, email });
  }
  if (users.length < 200) break;
}

console.log(`Escaneados: ${scanned} usuarios | Matchean patrón efímero: ${targets.length}`);
const byPrefix = {};
for (const t of targets) {
  const p = t.email.split('@')[0].split('-')[0];
  byPrefix[p] = (byPrefix[p] || 0) + 1;
}
console.log('Por prefijo:', byPrefix);
console.log('Muestra:', targets.slice(0, 10).map((t) => t.email).join(', '));

if (dryRun) {
  console.log('[dry-run] No se borró nada.');
  process.exit(0);
}

let deleted = 0;
let failed = 0;
for (const t of targets) {
  const { error } = await supabase.auth.admin.deleteUser(t.id);
  if (error) {
    failed++;
    console.warn(`FAIL ${t.email}: ${error.message}`);
  } else {
    deleted++;
  }
}
console.log(`Purge completo: ${deleted} borrados, ${failed} fallidos.`);
