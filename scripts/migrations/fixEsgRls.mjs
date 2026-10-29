/**
 * fixEsgRls.mjs — Corrige la política RLS de esg_reports usando org_id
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
    name: 'FIX esg_reports RLS (usa org_id)',
    sql: `
      ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Org members can view esg reports" ON esg_reports;
      CREATE POLICY "Org members can view esg reports" ON esg_reports
          USING (org_id IN (
              SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
          ));
    `
  },
  {
    name: 'FIX device_enrollments policy idempotencia',
    sql: `
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies
          WHERE tablename = 'device_enrollments'
          AND policyname = 'device_enrollments_owner_select'
        ) THEN
          ALTER TABLE device_enrollments ENABLE ROW LEVEL SECURITY;
          CREATE POLICY device_enrollments_owner_select ON device_enrollments
            FOR SELECT USING (user_id = auth.uid());
        END IF;
      END $$;
    `
  },
  {
    name: 'FIX user_referrals policy idempotencia',
    sql: `
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies
          WHERE tablename = 'user_referrals'
          AND policyname = 'Users can view their own referral records'
        ) THEN
          ALTER TABLE user_referrals ENABLE ROW LEVEL SECURITY;
          CREATE POLICY "Users can view their own referral records" ON user_referrals
            FOR SELECT USING (user_id = auth.uid());
        END IF;
      END $$;
    `
  },
  {
    name: 'FIX subscriptions add trial-7 plan (si constraint existe)',
    sql: `
      DO $$
      BEGIN
        -- Reemplazar el constraint para incluir trial-7
        IF EXISTS (
          SELECT 1 FROM information_schema.table_constraints
          WHERE table_name = 'subscriptions' AND constraint_name = 'plan_type_valid'
        ) THEN
          ALTER TABLE subscriptions DROP CONSTRAINT plan_type_valid;
        END IF;
        ALTER TABLE subscriptions ADD CONSTRAINT plan_type_valid
          CHECK (plan_type IN ('free', 'family', 'family-monthly', 'enterprise', 'trial-7'));
      END $$;
    `
  },
  {
    name: 'FIX profiles add birth_date para compliance',
    sql: `
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS birth_date DATE;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone_number TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'UY';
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
await client.end();
