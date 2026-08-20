-- =============================================================================
-- FASE 9: PREPARACIÓN PARA PRODUCCIÓN
-- =============================================================================
-- Tablas, RLS policies, indexes, backups y email configuration
-- =============================================================================

BEGIN;

\echo '=== FASE 9: PREPARACIÓN PRODUCCIÓN ==='

-- =============================================================================
-- 1. TABLA: subscriptions (ya debe existir de signup API)
-- =============================================================================

\echo '--- Verificar tabla subscriptions ---'

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_type TEXT CHECK (plan_type IN ('trial-30', 'family-9.99', 'family-14.99', 'schools-pilot', 'schools-individual', 'schools-enterprise', 'enterprise-startup', 'enterprise-scaleup', 'enterprise-custom')),
  status TEXT CHECK (status IN ('trial', 'active', 'pending', 'canceled', 'completed')),
  device_count INT DEFAULT 2,
  trial_start_date TIMESTAMP,
  trial_end_date TIMESTAMP,
  payment_method TEXT,
  mercado_pago_id TEXT,
  auto_renew BOOLEAN DEFAULT true,
  country TEXT DEFAULT 'AR',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  -- Tracking de emails
  welcome_email_sent_at TIMESTAMP,
  expiring_soon_email_sent_at TIMESTAMP,
  expired_email_sent_at TIMESTAMP,
  payment_confirmation_email_sent_at TIMESTAMP
);

\echo '✅ Tabla subscriptions ready'

-- =============================================================================
-- 2. INDEXES PARA performance
-- =============================================================================

\echo '--- Verificar indexes ---'

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_mercado_pago_id ON subscriptions(mercado_pago_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_trial_end_date ON subscriptions(trial_end_date) WHERE status = 'trial';
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_type ON subscriptions(plan_type);

\echo '✅ Indexes created'

-- =============================================================================
-- 3. ROW LEVEL SECURITY (RLS) - HABILITAR Y VERIFICAR
-- =============================================================================

\echo '--- Habilitar RLS en subscriptions ---'

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view own subscription
CREATE POLICY IF NOT EXISTS "Users can view own subscription"
  ON subscriptions
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Service role can manage all subscriptions (para webhooks y cron jobs)
CREATE POLICY IF NOT EXISTS "Service role can manage subscriptions"
  ON subscriptions
  FOR ALL
  USING (auth.role() = 'service_role');

-- Policy: Users can update own subscription (para cancelar, etc)
CREATE POLICY IF NOT EXISTS "Users can update own subscription"
  ON subscriptions
  FOR UPDATE
  USING (auth.uid() = user_id);

\echo '✅ RLS policies created'

-- =============================================================================
-- 4. TRIGGER: Auto-update updated_at
-- =============================================================================

\echo '--- Trigger para updated_at ---'

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS set_updated_at ON subscriptions;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

\echo '✅ Trigger set_updated_at created'

-- =============================================================================
-- 5. TABLA: audit_log (para logging de acciones)
-- =============================================================================

\echo '--- Verificar tabla audit_log ---'

CREATE TABLE IF NOT EXISTS audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name TEXT NOT NULL,
  record_id UUID,
  action TEXT NOT NULL CHECK (action IN ('create', 'read', 'update', 'delete')),
  user_id UUID REFERENCES auth.users(id),
  ip_address INET,
  user_agent TEXT,
  details JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_log_user_id ON audit_log(user_id);
CREATE INDEX idx_audit_log_created_at ON audit_log(created_at);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS "Service role can view audit log"
  ON audit_log
  FOR SELECT
  USING (auth.role() = 'service_role');

\echo '✅ Audit log table ready'

-- =============================================================================
-- 6. EMAIL TEMPLATE ENCRYPTION (si se usa SendGrid)
-- =============================================================================

\echo '--- Verificar tablas de templates de email ---'

-- Tabla para guardar plantillas de email (opcional)
CREATE TABLE IF NOT EXISTS email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  subject TEXT NOT NULL,
  html_content TEXT NOT NULL,
  text_content TEXT,
  variables JSONB DEFAULT '[]'::JSONB,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

\echo '✅ Email templates table ready'

-- =============================================================================
-- 7. CONFIGURACIÓN DE BACKUPS (documentación)
-- =============================================================================

\echo '=== INSTRUCCIONES DE BACKUP ==='
\echo ''
\echo '1. En Supabase Dashboard → Settings → Backups'
\echo '   - Frequency: Daily'
\echo '   - Retention: 30 days'
\echo '   - Enable Point-in-Time Recovery: ON'
\echo ''
\echo '2. Backup manual (si necesitas ahora):'
\echo '   Supabase Dashboard → Settings → Database → "Create backup"'
\echo ''
\echo '3. Verificar backups:'
\echo '   Supabase Dashboard → Settings → Backups'
\echo ''

-- =============================================================================
-- 8. SMTP CONFIGURATION (documentación)
-- =============================================================================

\echo '=== INSTRUCCIONES DE SMTP ==='
\echo ''
\echo '1. Crear API Key en SendGrid:'
\echo '   https://app.sendgrid.com/settings/api_keys'
\echo '   - Name: "ByeBut Supabase"'
\echo '   - Full Access'
\echo '   - Copiar API Key: SG.xxxxxxxxxxxxxxxx'
\echo ''
\echo '2. Configurar en Supabase Dashboard → Email Templates:'
\echo '   - Provider: SendGrid'
\echo '   - API Key: (pegar aquí)'
\echo '   - Sender Email: noreply@byebut.com'
\echo '   - Sender Name: ByeBut'
\echo ''
\echo '3. Verificar SMTP:'
\echo '   Supabase Dashboard → Authentication → Email Templates'
\echo '   - Confirm signup template: YES'
\echo '   - Reset password template: YES'
\echo '   - Magic link template: YES'
\echo ''

-- =============================================================================
-- 9. VERIFICACIÓN FINAL
-- =============================================================================

\echo '=== VERIFICACIÓN FINAL ==='
\echo ''
\echo 'Tablas creadas:'
SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('subscriptions', 'audit_log', 'email_templates');
\echo ''
\echo 'RLS habilitado:'
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('subscriptions', 'audit_log', 'profiles', 'devices', 'organizations');
\echo ''
\echo 'Indexes en subscriptions:'
SELECT indexname FROM pg_indexes WHERE tablename = 'subscriptions';
\echo ''
\echo 'Policies en subscriptions:'
SELECT policyname FROM pg_policies WHERE tablename = 'subscriptions';
\echo ''

COMMIT;

\echo '=== FASE 9 CHECKLIST ==='
\echo '[✓] Tabla subscriptions con tracking de emails'
\echo '[✓] Indexes en user_id, mercado_pago_id, trial_end_date'
\echo '[✓] RLS policies configuradas'
\echo '[✓] Trigger updated_at activo'
\echo '[✓] Tabla audit_log para logging'
\echo '[✓] Tabla email_templates (opcional)'
\echo ''
\echo 'ACCIÓN REQUERIDA: Configurar SMTP en Supabase Dashboard'
\echo 'ACCIÓN REQUERIDA: Configurar backups automáticos'
\echo ''
\echo 'FASE 9 COMPLETE'
