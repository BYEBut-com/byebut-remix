/**
 * createCarbonLogs.mjs — Crea la tabla carbon_logs faltante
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

const sql = `
  CREATE TABLE IF NOT EXISTS carbon_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      device_id UUID REFERENCES devices_unified(id) ON DELETE CASCADE,
      org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
      user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL DEFAULT 'usage',
      co2_grams NUMERIC(10, 3) DEFAULT 0,
      energy_kwh NUMERIC(10, 6) DEFAULT 0,
      duration_seconds INTEGER DEFAULT 0,
      app_identifier TEXT,
      carbon_intensity_factor NUMERIC(8, 4),
      country_code TEXT DEFAULT 'UY',
      processing_mode TEXT DEFAULT 'local' CHECK (processing_mode IN ('local', 'cloud', 'hybrid')),
      merkle_leaf TEXT,
      metadata JSONB DEFAULT '{}',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_carbon_logs_device ON carbon_logs(device_id);
  CREATE INDEX IF NOT EXISTS idx_carbon_logs_org ON carbon_logs(org_id);
  CREATE INDEX IF NOT EXISTS idx_carbon_logs_user ON carbon_logs(user_id);
  CREATE INDEX IF NOT EXISTS idx_carbon_logs_created ON carbon_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_carbon_logs_event_type ON carbon_logs(event_type);

  ALTER TABLE carbon_logs ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Users can view own carbon logs" ON carbon_logs;
  CREATE POLICY "Users can view own carbon logs" ON carbon_logs
      USING (user_id = auth.uid());
  DROP POLICY IF EXISTS "Service role full access carbon_logs" ON carbon_logs;
  CREATE POLICY "Service role full access carbon_logs" ON carbon_logs
      USING (auth.role() = 'service_role');
`;

try {
  await client.query('BEGIN');
  await client.query(sql);
  await client.query('COMMIT');
  console.log('✅ carbon_logs creada con éxito');
} catch (e) {
  await client.query('ROLLBACK').catch(() => {});
  console.log('❌ Error:', e.message);
}

// Verificación final
const { rows } = await client.query(
  `SELECT COUNT(*) as n FROM information_schema.tables WHERE table_schema='public' AND table_name='carbon_logs'`
);
console.log(`\n📊 carbon_logs existe: ${parseInt(rows[0].n) === 1 ? '✅ SÍ' : '❌ NO'}`);

// Conteo total de tablas en public
const { rows: total } = await client.query(
  `SELECT COUNT(*) as n FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`
);
console.log(`📊 Total tablas en public: ${total[0].n}`);

await client.end();
