#!/usr/bin/env node
/**
 * apply-migrations-remote.mjs — Aplica migraciones puntuales a Supabase remoto
 * vía pg (pooler), una por una en transacción.
 *
 * Uso: node scripts/apply-migrations-remote.mjs <archivo.sql> [más.sql ...]
 *
 * Fuente de credenciales: SUPABASE_DB_PASSWORD en .env.local
 * (pooler aws-0-sa-east-1, proyecto bcnlkieshcjseyyqnrwx).
 * Preferir esto a `supabase db push` cuando hay versiones duplicadas
 * (ej. dos archivos con 20261208000001) o migraciones ya aplicadas a mano
 * que romperían el push.
 */
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Uso: node scripts/apply-migrations-remote.mjs <archivo.sql> [...]');
  process.exit(1);
}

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

const paths = files.map((f) => resolve(ROOT, f));
const client = new pg.Client({
  connectionString: dbUrl,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
console.log('✓ Conectado a Supabase remoto\n');

const results = [];
for (const p of paths) {
  const sql = readFileSync(p, 'utf8');
  const label = p.split(/[\\/]/).pop();
  const t0 = Date.now();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    results.push({ f: label, ok: true });
    console.log(`✅ ${label} (${Date.now() - t0}ms)`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    results.push({ f: label, ok: false, err: err.message });
    console.log(`❌ ${label}: ${err.message}`);
  }
}

await client.end();
const failed = results.filter((r) => !r.ok);
console.log(`\n=== Resumen: ${results.length - failed.length}/${results.length} OK ===`);
if (failed.length) process.exit(1);
