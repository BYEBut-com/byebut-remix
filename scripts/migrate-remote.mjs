#!/usr/bin/env node
/**
 * migrate-remote.mjs — Runner idempotente de migraciones Supabase→remoto.
 *
 * Reemplaza los "parches manuales" (apply-migrations-remote.mjs por archivo,
 * applies a mano por pooler que no quedaban registrados) por UN solo camino:
 * toda migración nueva en supabase/migrations/ se aplica por acá y queda
 * registrada en supabase_migrations.schema_migrations — igual que lo que
 * esperaría `supabase db push`, pero sin pelear con versiones duplicadas
 * ni historia aplicada a mano.
 *
 * Uso:
 *   node scripts/migrate-remote.mjs --dry          # audita: aplicadas vs pendientes (no escribe)
 *   node scripts/migrate-remote.mjs --apply        # aplica pendientes en orden, una tx por versión
 *   node scripts/migrate-remote.mjs --mark 20261214 # registra versión como aplicada SIN correrla
 *                                                  # (para migraciones aplicadas a mano)
 *   node scripts/migrate-remote.mjs --baseline     # marca TODAS las versiones locales como
 *                                                  # aplicadas — solo para la primera adopción,
 *                                                  # cuando la DB ya está en sync por parches
 *                                                  # manuales. Revisar --dry antes.
 *
 * Credenciales: SUPABASE_DB_PASSWORD en .env.local (pooler aws-0-sa-east-1).
 * Nunca usar .env (Supabase local) ni credenciales de Railway.
 *
 * Semántica:
 * - Versión = prefijo numérico del filename (`20261214000001_x.sql` → `20261214000001`).
 * - Archivos con la MISMA versión se aplican juntos en una sola transacción
 *   y se registran una vez (hay versiones duplicadas históricas).
 * - Si una versión falla → rollback de ESA versión y se detiene (el orden
 *   importa; no se siguen aplicando las siguientes).
 * - Versiones ya registradas se saltean; archivos locales cuya versión ya
 *   está registrada se reportan como `skipped_recorded` en --dry.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');
const PROJECT_REF = 'bcnlkieshcjseyyqnrwx';
const POOLER = 'aws-0-sa-east-1.pooler.supabase.com';

const args = process.argv.slice(2);
// Default seguro: sin --apply/--mark/--baseline solo audita.
const apply = args.includes('--apply');
const dryRun = !apply && !args.includes('--baseline') && !args.includes('--mark');
const baseline = args.includes('--baseline');
const markIdx = args.indexOf('--mark');
const markVersions = markIdx >= 0 ? args.slice(markIdx + 1).filter((a) => /^\d+$/.test(a)) : [];

function loadEnvFile(path) {
  const env = {};
  if (!existsSync(path)) return env;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i === -1) continue;
    env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

// ── Inventario local ────────────────────────────────────────────────────
function localMigrations() {
  const byVersion = new Map(); // version -> [filename]
  for (const f of readdirSync(MIGRATIONS_DIR)) {
    const m = f.match(/^(\d+)_.*\.sql$/);
    if (!m) continue;
    const v = m[1];
    if (!byVersion.has(v)) byVersion.set(v, []);
    byVersion.get(v).push(f);
  }
  for (const files of byVersion.values()) files.sort();
  return [...byVersion.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([version, files]) => ({ version, files }));
}

// ── DB ──────────────────────────────────────────────────────────────────
const env = loadEnvFile(join(ROOT, '.env.local'));
const dbPassword = env.SUPABASE_DB_PASSWORD;
if (!dbPassword) {
  console.error('SUPABASE_DB_PASSWORD no encontrada en .env.local');
  process.exit(1);
}
const dbUrl = `postgresql://postgres.${PROJECT_REF}:${encodeURIComponent(dbPassword)}@${POOLER}:5432/postgres`;

const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
await client.connect();

// Asegurar tabla de tracking (la misma que usa Supabase CLI).
await client.query('CREATE SCHEMA IF NOT EXISTS supabase_migrations');
await client.query(`CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (
  version text NOT NULL PRIMARY KEY,
  name text,
  inserted_at timestamptz NOT NULL DEFAULT now()
)`);

async function appliedVersions() {
  const r = await client.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version');
  return new Set(r.rows.map((row) => String(row.version)));
}

async function recordVersion(version, name) {
  await client.query(
    'INSERT INTO supabase_migrations.schema_migrations (version, name) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING',
    [version, name]
  );
}

const local = localMigrations();
const applied = await appliedVersions();

// ── --dry / auditoría ───────────────────────────────────────────────────
if (dryRun && !baseline && markVersions.length === 0) {
  const pending = local.filter((m) => !applied.has(m.version));
  const skipped = local.filter((m) => applied.has(m.version));
  console.log(`DB: pooler ${POOLER} / ${PROJECT_REF}`);
  console.log(`Tracking: supabase_migrations.schema_migrations (${applied.size} versiones registradas)`);
  console.log(`Local: ${local.length} versiones en supabase/migrations/`);
  console.log(`\nPendientes (${pending.length}):`);
  for (const m of pending) {
    console.log(`  + ${m.version}  (${m.files.length} archivo${m.files.length > 1 ? 's' : ''}) ${m.files.join(', ')}`);
  }
  const multi = skipped.filter((m) => m.files.length > 1);
  if (multi.length) {
    console.log(`\nVersiones duplicadas ya registradas (${multi.length}) — se asumen aplicadas juntas:`);
    for (const m of multi) console.log(`  = ${m.version}  ${m.files.join(', ')}`);
  }
  console.log('\nPara aplicar: node scripts/migrate-remote.mjs');
  console.log('Para registrar a mano una ya aplicada: --mark <version>');
  await client.end();
  process.exit(0);
}

// ── --mark <version...> ─────────────────────────────────────────────────
if (markVersions.length > 0) {
  const byVersion = new Map(local.map((m) => [m.version, m]));
  for (const v of markVersions) {
    const m = byVersion.get(v);
    if (!m) {
      console.log(`⚠ ${v}: no existe archivo local con esa versión — se registra igual`);
      await recordVersion(v, null);
      console.log(`  ✓ registrada ${v}`);
      continue;
    }
    if (applied.has(v)) {
      console.log(`= ${v} ya estaba registrada`);
      continue;
    }
    await recordVersion(v, m.files[0]);
    console.log(`✓ ${v} registrada como aplicada (${m.files.join(', ')})`);
  }
  await client.end();
  process.exit(0);
}

// ── --baseline ──────────────────────────────────────────────────────────
if (baseline) {
  console.log('⚠ BASELINE: marcando TODAS las versiones locales como aplicadas SIN correr SQL.');
  console.log('  Solo correcto si la DB ya está en sync (p.ej. tras parches manuales).');
  console.log('  Verificá antes con --dry y las tools de auditoría que uses.\n');
  let n = 0;
  for (const m of local) {
    if (applied.has(m.version)) continue;
    await recordVersion(m.version, m.files[0]);
    n++;
  }
  console.log(`✓ ${n} versiones registradas como aplicadas (${local.length - n} ya lo estaban)`);
  await client.end();
  process.exit(0);
}

// ── Apply mode ──────────────────────────────────────────────────────────
if (!apply) {
  console.log('Dry-run — para aplicar de verdad: node scripts/migrate-remote.mjs --apply');
  await client.end();
  process.exit(0);
}
const pending = local.filter((m) => !applied.has(m.version));
if (pending.length === 0) {
  console.log('✓ Base remota sincronizada — nada que aplicar.');
  await client.end();
  process.exit(0);
}

console.log(`Aplicando ${pending.length} versión(es) pendiente(s) a ${PROJECT_REF}...\n`);
let okCount = 0;
for (const m of pending) {
  const sql = m.files.map((f) => readFileSync(join(MIGRATIONS_DIR, f), 'utf8')).join('\n');
  const t0 = Date.now();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await recordVersion(m.version, m.files[0]);
    await client.query('COMMIT');
    okCount++;
    console.log(`✅ ${m.version} (${m.files.join(', ')}) — ${Date.now() - t0}ms`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error(`❌ ${m.version} (${m.files.join(', ')}): ${err.message}`);
    console.error('   Se detuvo acá — las versiones siguientes NO se aplicaron.');
    console.error('   Fix la migración y reintentá (las ya aplicadas se saltean solas).');
    await client.end();
    process.exit(1);
  }
}

console.log(`\n=== Listo: ${okCount}/${pending.length} aplicadas ===`);
await client.end();
