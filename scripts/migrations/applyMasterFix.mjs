/**
 * applyMasterFix.mjs — Aplica el master fix SQL directamente
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../');

function readEnv() {
  const raw = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^"(.*)"$/, '$1');
    env[key] = value;
  }
  return env;
}

const ENV = readEnv();
const DATABASE_URL = (ENV.DATABASE_URL || '').replace(/\s+/g, '');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const { default: pg } = await import('pg');
const { Client } = pg;
const client = new Client({ connectionString: DATABASE_URL, ssl: false });
await client.connect();
console.log('✅ Conectado\n');

const sqlFile = path.join(ROOT, 'supabase/migrations/20260919000001_master_fix.sql');
const sql = fs.readFileSync(sqlFile, 'utf8');

// Ejecutar en una sola transacción para ver el error exacto
try {
  await client.query('BEGIN');
  await client.query(sql);
  await client.query('COMMIT');
  console.log('✅ Master fix aplicado exitosamente!');
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('❌ Error en master fix:');
  console.error('  Mensaje:', err.message);
  console.error('  Posición:', err.position);
  console.error('  Detalle:', err.detail);
  console.error('  Hint:', err.hint);
  // Mostrar contexto del error
  if (err.position) {
    const pos = parseInt(err.position);
    const start = Math.max(0, pos - 200);
    const end = Math.min(sql.length, pos + 200);
    console.error('\n  Contexto SQL alrededor del error:');
    console.error('  ...', sql.slice(start, pos), '<<<ERROR>>>', sql.slice(pos, end), '...');
  }
}

await client.end();
