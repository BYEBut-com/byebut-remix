/**
 * checkEsgReports.mjs — Inspeciona columnas de esg_reports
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

// Columnas de esg_reports
const { rows } = await client.query(
  `SELECT column_name, data_type FROM information_schema.columns 
   WHERE table_schema='public' AND table_name='esg_reports' ORDER BY ordinal_position`
);

if (rows.length === 0) {
  console.log('❌ esg_reports: tabla NO EXISTE');
} else {
  console.log('📋 esg_reports columnas:', rows.map(r => r.column_name).join(', '));
}

// Verificar todas las tablas que deberían existir ahora
const expected = [
  'profiles','subscriptions','children','devices_unified','organizations',
  'curfew_configs','xp_transactions','rules','relay_sessions','activity_logs',
  'notifications','notification_preferences','consents','data_retention_jobs',
  'school_systems','schools','carbon_credentials','app_categorization_schedules'
];

console.log('\n📊 Estado de tablas críticas:');
for (const t of expected) {
  const { rows: r } = await client.query(
    `SELECT COUNT(*) as n FROM information_schema.tables WHERE table_schema='public' AND table_name=$1`, [t]
  );
  const exists = r[0].n === '1' || r[0].n === 1;
  console.log(`  ${exists ? '✅' : '❌'} ${t}`);
}

await client.end();
