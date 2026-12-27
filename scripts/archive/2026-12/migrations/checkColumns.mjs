/**
 * checkColumns.mjs — Verifica columnas de tablas específicas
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

const tables = ['organizations', 'devices_unified', 'profiles', 'subscriptions'];
for (const t of tables) {
  const { rows } = await client.query(
    `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`,
    [t]
  );
  if (rows.length === 0) {
    console.log(`\n❌ ${t}: NO EXISTE`);
  } else {
    console.log(`\n📋 ${t}: ${rows.map(r => r.column_name).join(', ')}`);
  }
}

await client.end();
