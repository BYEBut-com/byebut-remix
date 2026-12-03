#!/usr/bin/env node
/**
 * apply-verticals-migrations.mjs — Aplica las 13 migraciones de verticales
 * a Supabase remoto vía pg (pooler), una por una en transacción.
 *
 * Uso: node scripts/apply-verticals-migrations.mjs [--dry]
 *
 * Fuente de credenciales: SUPABASE_DB_PASSWORD en .env.local
 * (pooler aws-0-sa-east-1, proyecto bcnlkieshcjseyyqnrwx).
 * NO usa .env (apunta a Supabase local) ni .env.railway.production
 * (password rotado — verificado 2026-12-01).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const dryRun = process.argv.includes('--dry');

function loadEnvFile(path) {
  const env = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i === -1) continue;
    env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

const env = loadEnvFile(join(ROOT, '.env.local'));
const dbPassword = env.SUPABASE_DB_PASSWORD;
const projectRef = 'bcnlkieshcjseyyqnrwx';
if (!dbPassword) {
  console.error('SUPABASE_DB_PASSWORD no encontrada en .env.local');
  process.exit(1);
}
const dbUrl = `postgresql://postgres.${projectRef}:${encodeURIComponent(dbPassword)}@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`;
console.log('DB: pooler aws-0-sa-east-1 /', projectRef);

const files = readdirSync(join(ROOT, 'supabase/migrations'))
  .filter((f) => /^2026120123\d{4}_.*_items\.sql$/.test(f))
  .sort();

console.log(`Migraciones a aplicar: ${files.length}\n`);
if (dryRun) {
  files.forEach((f) => console.log('  -', f));
  process.exit(0);
}

const cleanUrl = dbUrl.replace(/[?&]sslmode=[^&]*/g, '').replace(/[?&]uselibpqcompat=[^&]*/g, '');
const client = new pg.Client({
  connectionString: cleanUrl,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
console.log('✓ Conectado a Supabase remoto\n');

const results = [];
for (const f of files) {
  const sql = readFileSync(join(ROOT, 'supabase/migrations', f), 'utf8');
  const label = f.replace('.sql', '');
  const t0 = Date.now();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    results.push({ f, ok: true, ms: Date.now() - t0 });
    console.log(`✅ ${label} (${Date.now() - t0}ms)`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    results.push({ f, ok: false, err: err.message });
    console.log(`❌ ${label}: ${err.message}`);
  }
}

// Verificación: listar tablas creadas
console.log('\n→ Verificando tablas...');
const { rows } = await client.query(
  `SELECT table_name FROM information_schema.tables
   WHERE table_schema = 'public' AND table_name LIKE '%_items'
   ORDER BY table_name`
);
console.log('Tablas *_items en public:', rows.map((r) => r.table_name).join(', ') || '(ninguna)');

await client.end();

const failed = results.filter((r) => !r.ok);
console.log(`\n=== Resumen: ${results.length - failed.length}/${results.length} OK ===`);
if (failed.length) process.exit(1);
