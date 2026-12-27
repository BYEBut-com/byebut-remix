/**
 * checkOrgMembers.mjs — Inspecciona columnas de organization_members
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
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1');
  }
  return env;
}
const ENV = readEnv();
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const { default: pg } = await import('pg');
const { Client } = pg;
const client = new Client({ connectionString: ENV.DATABASE_URL.replace(/\s+/g, ''), ssl: false });
await client.connect();

for (const tbl of ['organization_members', 'esg_reports', 'esg_certificates']) {
  const { rows } = await client.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [tbl]
  );
  if (rows.length === 0) console.log(`❌ ${tbl}: NO EXISTE`);
  else console.log(`📋 ${tbl}: ${rows.map(r => r.column_name).join(', ')}`);
}

await client.end();
