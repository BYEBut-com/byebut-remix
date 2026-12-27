/**
 * fixEsgRlsFinal.mjs — Corrige RLS de esg_reports usando org_id real
 * y crea esg_certificates si no existe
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

const fixes = [
  {
    name: 'FIX esg_reports RLS — columna correcta org_id',
    sql: `
      ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Org members can view esg reports" ON esg_reports;
      CREATE POLICY "Org members can view esg reports" ON esg_reports
          USING (org_id IN (
              SELECT org_id FROM organization_members WHERE user_id = auth.uid()
          ));
    `
  },
  {
    name: 'FIX esg_certificates — crear tabla si no existe',
    sql: `
      CREATE TABLE IF NOT EXISTS esg_certificates (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
          user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
          certificate_type TEXT NOT NULL DEFAULT 'carbon_neutral',
          merkle_root TEXT,
          merkle_proof JSONB DEFAULT '[]'::jsonb,
          co2_offset_kg NUMERIC(12,3) DEFAULT 0,
          issued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          valid_until TIMESTAMP WITH TIME ZONE,
          is_revoked BOOLEAN DEFAULT FALSE,
          metadata JSONB DEFAULT '{}',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_esg_certificates_org ON esg_certificates(org_id);
      CREATE INDEX IF NOT EXISTS idx_esg_certificates_user ON esg_certificates(user_id);
      ALTER TABLE esg_certificates ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Org members can view esg certificates" ON esg_certificates;
      CREATE POLICY "Org members can view esg certificates" ON esg_certificates
          USING (org_id IN (
              SELECT org_id FROM organization_members WHERE user_id = auth.uid()
          ));
    `
  },
  {
    name: 'FIX organization_members RLS usando org_id',
    sql: `
      ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Members can view org memberships" ON organization_members;
      CREATE POLICY "Members can view org memberships" ON organization_members
          USING (user_id = auth.uid());
    `
  }
];

let ok = 0, err = 0;
for (const fix of fixes) {
  process.stdout.write(`🔧 ${fix.name} ... `);
  try {
    await client.query('BEGIN');
    await client.query(fix.sql);
    await client.query('COMMIT');
    console.log('✅ OK');
    ok++;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    console.log(`❌ ${e.message}`);
    err++;
  }
}

console.log(`\n═══════════════════`);
console.log(`✅ Exitosos: ${ok} / ❌ Errores: ${err}`);

// Verificación final de todas las tablas
console.log('\n📊 VERIFICACIÓN FINAL:');
const critical = [
  'profiles','subscriptions','children','devices_unified','organizations',
  'curfew_configs','xp_transactions','rules','relay_sessions','activity_logs',
  'notifications','notification_preferences','consents','data_retention_jobs',
  'school_systems','schools','carbon_credentials','app_categorization_schedules',
  'esg_reports','esg_certificates','organization_members','device_enrollments',
  'user_referrals','verification_codes','dpa_providers','carbon_logs',
  'audit_log','device_commands','device_unlock_tokens','deletion_requests',
  'payment_events'
];
for (const t of critical) {
  const { rows } = await client.query(
    `SELECT COUNT(*) as n FROM information_schema.tables WHERE table_schema='public' AND table_name=$1`, [t]
  );
  const exists = parseInt(rows[0].n) === 1;
  console.log(`  ${exists ? '✅' : '❌'} ${t}`);
}

await client.end();
