/**
 * applyMasterFixByParts.mjs — Aplica el master fix SQL parte por parte
 * para localizar exactamente qué sección falla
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

// Secciones del master fix — cada una es idempotente
const sections = [
  {
    name: 'FIX 1: Columnas faltantes en profiles',
    sql: `
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS timezone VARCHAR(50) DEFAULT 'UTC';
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS language VARCHAR(10) DEFAULT 'es';
      CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
      CREATE INDEX IF NOT EXISTS idx_profiles_user_type ON profiles(user_type);
      CREATE INDEX IF NOT EXISTS idx_profiles_active ON profiles(is_active) WHERE is_active = TRUE;
    `
  },
  {
    name: 'FIX 2: Tabla children',
    sql: `
      CREATE TABLE IF NOT EXISTS children (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          parent_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
          name TEXT NOT NULL,
          age INTEGER,
          device_type TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_children_parent_id ON children(parent_id);
      ALTER TABLE children ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Parents can manage their children" ON children;
      CREATE POLICY "Parents can manage their children" ON children
          USING (parent_id = auth.uid())
          WITH CHECK (parent_id = auth.uid());
    `
  },
  {
    name: 'FIX 3: Tabla subscriptions',
    sql: `
      CREATE TABLE IF NOT EXISTS subscriptions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
          plan_type VARCHAR(50) NOT NULL DEFAULT 'free',
          status VARCHAR(50) NOT NULL DEFAULT 'trial',
          started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          trial_ends_at TIMESTAMP WITH TIME ZONE,
          current_period_ends_at TIMESTAMP WITH TIME ZONE,
          cancelled_at TIMESTAMP WITH TIME ZONE,
          payment_provider VARCHAR(50),
          external_subscription_id TEXT,
          external_customer_id TEXT,
          external_reference TEXT,
          max_devices INTEGER DEFAULT 5,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          CONSTRAINT plan_type_valid CHECK (plan_type IN ('free', 'family', 'family-monthly', 'enterprise', 'trial-7')),
          CONSTRAINT status_valid CHECK (status IN ('trial', 'active', 'cancelled', 'expired', 'pending', 'paused'))
      );
      CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);
      CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
      CREATE INDEX IF NOT EXISTS idx_subscriptions_external_ref ON subscriptions(external_reference);
      ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can view their own subscription" ON subscriptions;
      CREATE POLICY "Users can view their own subscription" ON subscriptions USING (user_id = auth.uid());
    `
  },
  {
    name: 'FIX 4: Tabla curfew_configs',
    sql: `
      CREATE TABLE IF NOT EXISTS curfew_configs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
          device_id UUID REFERENCES devices_unified(id) ON DELETE SET NULL,
          timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
          weekday_start TIME NOT NULL DEFAULT '22:00',
          weekday_end TIME NOT NULL DEFAULT '07:00',
          weekend_start TIME NOT NULL DEFAULT '23:00',
          weekend_end TIME NOT NULL DEFAULT '09:00',
          is_active BOOLEAN DEFAULT TRUE,
          strict_mode BOOLEAN DEFAULT FALSE,
          grace_period_minutes INTEGER DEFAULT 5,
          allowed_apps JSONB DEFAULT '[]'::jsonb,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_curfew_user ON curfew_configs(user_id);
      CREATE INDEX IF NOT EXISTS idx_curfew_device ON curfew_configs(device_id);
      CREATE INDEX IF NOT EXISTS idx_curfew_active ON curfew_configs(is_active) WHERE is_active = TRUE;
      ALTER TABLE curfew_configs ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can manage their own curfew configs" ON curfew_configs;
      CREATE POLICY "Users can manage their own curfew configs" ON curfew_configs
          USING (user_id = auth.uid())
          WITH CHECK (user_id = auth.uid());
    `
  },
  {
    name: 'FIX 5: Tabla xp_transactions',
    sql: `
      CREATE TABLE IF NOT EXISTS xp_transactions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
          amount INTEGER NOT NULL,
          balance_after INTEGER NOT NULL,
          reason VARCHAR(100) NOT NULL,
          category VARCHAR(50) DEFAULT 'general',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          metadata JSONB DEFAULT '{}'
      );
      CREATE INDEX IF NOT EXISTS idx_xp_user ON xp_transactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_xp_created ON xp_transactions(created_at DESC);
      ALTER TABLE xp_transactions ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can view own xp" ON xp_transactions;
      CREATE POLICY "Users can view own xp" ON xp_transactions USING (user_id = auth.uid());
    `
  },
  {
    name: 'FIX 6: Tabla rules',
    sql: `
      CREATE TABLE IF NOT EXISTS rules (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
          organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          config JSONB,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_rules_owner_id ON rules(owner_id);
      CREATE INDEX IF NOT EXISTS idx_rules_organization_id ON rules(organization_id);
      ALTER TABLE rules ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can manage own rules" ON rules;
      CREATE POLICY "Users can manage own rules" ON rules USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
    `
  },
  {
    name: 'FIX 7: Tabla relay_sessions',
    sql: `
      CREATE TABLE IF NOT EXISTS relay_sessions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          session_id VARCHAR(255) NOT NULL UNIQUE,
          owner_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
          device_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          messages_relayed BIGINT DEFAULT 0,
          bytes_transferred BIGINT DEFAULT 0,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          expires_at TIMESTAMP WITH TIME ZONE,
          closed_at TIMESTAMP WITH TIME ZONE
      );
      CREATE INDEX IF NOT EXISTS idx_relay_sessions_owner ON relay_sessions(owner_user_id);
      CREATE INDEX IF NOT EXISTS idx_relay_sessions_active ON relay_sessions(is_active) WHERE is_active = TRUE;
      ALTER TABLE relay_sessions ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can manage own relay sessions" ON relay_sessions;
      CREATE POLICY "Users can manage own relay sessions" ON relay_sessions USING (owner_user_id = auth.uid());
    `
  },
  {
    name: 'FIX 8: Tabla activity_logs',
    sql: `
      CREATE TABLE IF NOT EXISTS activity_logs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          device_id UUID REFERENCES devices_unified(id) ON DELETE CASCADE,
          organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
          parent_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
          event_type TEXT,
          description TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_activity_logs_device_id ON activity_logs(device_id);
      CREATE INDEX IF NOT EXISTS idx_activity_logs_parent_id ON activity_logs(parent_id);
      CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);
      ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Service role full access activity_logs" ON activity_logs;
      CREATE POLICY "Service role full access activity_logs" ON activity_logs USING (auth.role() = 'service_role');
    `
  },
  {
    name: 'FIX 9: Tabla notifications',
    sql: `
      CREATE TABLE IF NOT EXISTS notifications (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('email', 'push', 'sms', 'in_app')),
          channel TEXT NOT NULL,
          subject TEXT,
          body TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'delivered')),
          sent_at TIMESTAMP WITH TIME ZONE,
          delivered_at TIMESTAMP WITH TIME ZONE,
          error_message TEXT,
          metadata JSONB DEFAULT '{}',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
      CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications(status);
      ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can view own notifications" ON notifications;
      CREATE POLICY "Users can view own notifications" ON notifications USING (user_id = auth.uid());
    `
  },
  {
    name: 'FIX 10: Tabla notification_preferences',
    sql: `
      CREATE TABLE IF NOT EXISTS notification_preferences (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID UNIQUE REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
          email_enabled BOOLEAN DEFAULT TRUE,
          push_enabled BOOLEAN DEFAULT TRUE,
          sms_enabled BOOLEAN DEFAULT FALSE,
          frequency TEXT DEFAULT 'realtime' CHECK (frequency IN ('realtime', 'daily_digest', 'weekly_digest', 'never')),
          quiet_hours_start TIME,
          quiet_hours_end TIME,
          categories JSONB DEFAULT '{}',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_notification_preferences_user_id ON notification_preferences(user_id);
      ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can manage own notification preferences" ON notification_preferences;
      CREATE POLICY "Users can manage own notification preferences" ON notification_preferences
          USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
    `
  },
  {
    name: 'FIX 11: Tabla consents',
    sql: `
      CREATE TABLE IF NOT EXISTS consents (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
          consent_type TEXT NOT NULL CHECK (consent_type IN ('terms', 'privacy', 'parental', 'marketing', 'data_processing')),
          consent_version TEXT NOT NULL,
          granted BOOLEAN NOT NULL,
          granted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
          ip_address INET,
          user_agent TEXT,
          metadata JSONB DEFAULT '{}',
          revoked_at TIMESTAMP WITH TIME ZONE,
          parental_verification_method TEXT,
          parental_verification_status TEXT CHECK (parental_verification_status IN ('pending', 'verified', 'failed')),
          parental_verification_at TIMESTAMP WITH TIME ZONE
      );
      CREATE INDEX IF NOT EXISTS idx_consents_user_id ON consents(user_id);
      CREATE INDEX IF NOT EXISTS idx_consents_type_version ON consents(consent_type, consent_version);
      ALTER TABLE consents ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can view own consents" ON consents;
      CREATE POLICY "Users can view own consents" ON consents USING (user_id = auth.uid());
    `
  },
  {
    name: 'FIX 12: Tabla data_retention_jobs',
    sql: `
      CREATE TABLE IF NOT EXISTS data_retention_jobs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          job_type TEXT NOT NULL,
          target_table TEXT NOT NULL,
          records_affected INTEGER DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
          started_at TIMESTAMP WITH TIME ZONE,
          completed_at TIMESTAMP WITH TIME ZONE,
          error_message TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_data_retention_jobs_status ON data_retention_jobs(status);
      ALTER TABLE data_retention_jobs ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Service role full access data_retention_jobs" ON data_retention_jobs;
      CREATE POLICY "Service role full access data_retention_jobs" ON data_retention_jobs USING (auth.role() = 'service_role');
    `
  },
  {
    name: 'FIX 13: Tabla school_systems y schools',
    sql: `
      CREATE TABLE IF NOT EXISTS school_systems (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          district TEXT,
          region TEXT,
          country TEXT DEFAULT 'UY',
          contact_email TEXT,
          contact_phone TEXT,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_school_systems_region ON school_systems(region);
      CREATE TABLE IF NOT EXISTS schools (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          school_system_id UUID REFERENCES school_systems(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          address TEXT,
          city TEXT,
          country TEXT DEFAULT 'UY',
          principal_name TEXT,
          contact_email TEXT,
          student_count INTEGER DEFAULT 0,
          grade_levels TEXT[],
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_schools_system ON schools(school_system_id);
    `
  },
  {
    name: 'FIX 14: Tabla carbon_credentials',
    sql: `
      CREATE TABLE IF NOT EXISTS carbon_credentials (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
          user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
          provider TEXT NOT NULL,
          api_key_encrypted TEXT NOT NULL,
          api_secret_encrypted TEXT,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          last_used_at TIMESTAMP WITH TIME ZONE
      );
      CREATE INDEX IF NOT EXISTS idx_carbon_credentials_org ON carbon_credentials(organization_id);
      CREATE INDEX IF NOT EXISTS idx_carbon_credentials_user ON carbon_credentials(user_id);
    `
  },
  {
    name: 'FIX 15: Tabla app_categorization_schedules',
    sql: `
      CREATE TABLE IF NOT EXISTS app_categorization_schedules (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          app_identifier TEXT NOT NULL UNIQUE,
          category TEXT NOT NULL,
          subcategory TEXT,
          is_educational BOOLEAN DEFAULT FALSE,
          is_blocked_default BOOLEAN DEFAULT FALSE,
          age_rating INTEGER,
          metadata JSONB DEFAULT '{}',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_app_categorization_category ON app_categorization_schedules(category);
    `
  },
  {
    name: 'FIX 16: RLS profiles',
    sql: `
      ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
      CREATE POLICY "Users can view own profile" ON profiles USING (id = auth.uid());
      DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
      CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (id = auth.uid());
    `
  },
  {
    name: 'FIX 17: RLS organization_members',
    sql: `
      ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Members can view org memberships" ON organization_members;
      CREATE POLICY "Members can view org memberships" ON organization_members
          USING (user_id = auth.uid());
    `
  },
  {
    name: 'FIX 18: RLS esg_reports',
    sql: `
      ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS "Org members can view esg reports" ON esg_reports;
      CREATE POLICY "Org members can view esg reports" ON esg_reports
          USING (organization_id IN (
              SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
          ));
    `
  },
  {
    name: 'FIX 19: Trigger auto-create profile',
    sql: `
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
          NEW.updated_at = NOW();
          RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      CREATE OR REPLACE FUNCTION handle_new_user_profiles()
      RETURNS TRIGGER AS $$
      BEGIN
          INSERT INTO public.profiles (id, email, display_name, created_at, updated_at)
          VALUES (
              NEW.id,
              NEW.email,
              COALESCE(
                  NEW.raw_user_meta_data->>'displayName',
                  NEW.raw_user_meta_data->>'display_name',
                  split_part(NEW.email, '@', 1)
              ),
              NOW(),
              NOW()
          )
          ON CONFLICT (id) DO UPDATE
          SET email = EXCLUDED.email,
              display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
              updated_at = NOW();

          INSERT INTO public.subscriptions (user_id, plan_type, status, trial_ends_at)
          VALUES (NEW.id, 'free', 'trial', NOW() + INTERVAL '7 days')
          ON CONFLICT (user_id) DO NOTHING;

          RETURN NEW;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;

      DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
      CREATE TRIGGER on_auth_user_created
          AFTER INSERT OR UPDATE ON auth.users
          FOR EACH ROW
          EXECUTE FUNCTION handle_new_user_profiles();
    `
  }
];

let successCount = 0;
let errorCount = 0;

for (const section of sections) {
  process.stdout.write(`🔧 ${section.name} ... `);
  try {
    await client.query('BEGIN');
    await client.query(section.sql);
    await client.query('COMMIT');
    console.log('✅ OK');
    successCount++;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.log(`❌ ERROR: ${err.message}`);
    errorCount++;
  }
}

console.log(`\n═══════════════════════════════════`);
console.log(`✅ Exitosos: ${successCount}`);
console.log(`❌ Errores:  ${errorCount}`);

await client.end();
