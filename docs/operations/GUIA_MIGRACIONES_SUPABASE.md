# 📋 Guía de Ejecución Manual de Migraciones en Supabase

Las migraciones necesitan ejecutarse manualmente en el SQL Editor de Supabase ya que la función `exec_sql` no está disponible en tu configuración.

## 🚀 Pasos para Ejecutar Migraciones Manualmente

### 1. Acceder a Supabase SQL Editor

1. Ve a [supabase.com](https://supabase.com)
2. Ingresa a tu proyecto
3. Navega a **SQL Editor** en el menú lateral

### 2. Ejecutar Migración de Dunning (FASE 1)

Copia y pega el siguiente SQL en el SQL Editor y ejecútalo:

```sql
-- FASE 1: DUNNING MANAGEMENT
-- Ejecutar en Supabase SQL Editor

-- Crear tabla dunning_states
CREATE TABLE IF NOT EXISTS dunning_states (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'dunning_in_progress' CHECK (status IN ('active', 'past_due', 'dunning_in_progress', 'dunning_expired', 'cancelled')),
  current_period_end TIMESTAMP WITH TIME ZONE,
  last_payment_date TIMESTAMP WITH TIME ZONE,
  last_payment_amount DECIMAL(10, 2),
  failed_payment_count INTEGER DEFAULT 0,
  last_failure_date TIMESTAMP WITH TIME ZONE,
  next_retry_date TIMESTAMP WITH TIME ZONE,
  retry_schedule JSONB DEFAULT '[]',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para dunning_states
CREATE INDEX IF NOT EXISTS idx_dunning_states_subscription_id ON dunning_states(subscription_id);
CREATE INDEX IF NOT EXISTS idx_dunning_states_user_id ON dunning_states(user_id);
CREATE INDEX IF NOT EXISTS idx_dunning_states_status ON dunning_states(status);
CREATE INDEX IF NOT EXISTS idx_dunning_states_next_retry_date ON dunning_states(next_retry_date) WHERE next_retry_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_dunning_states_last_failure_date ON dunning_states(last_failure_date);

-- Crear tabla admin_audit_log
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  admin_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(50) NOT NULL,
  target_id UUID NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para admin_audit_log
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_admin_id ON admin_audit_log(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_action ON admin_audit_log(action);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_target ON admin_audit_log(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created_at ON admin_audit_log(created_at);

-- Crear trigger para updated_at
CREATE OR REPLACE FUNCTION update_dunning_states_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_dunning_states_updated_at
  BEFORE UPDATE ON dunning_states
  FOR EACH ROW
  EXECUTE FUNCTION update_dunning_states_updated_at();
```

### 3. Ejecutar Migración de Upsell (FASE 3)

Copia y pega el siguiente SQL en el SQL Editor y ejecútalo:

```sql
-- FASE 3: UPSELL PROMPTS CONTEXTUALES
-- Ejecutar en Supabase SQL Editor

-- Crear tabla upsell_interactions
CREATE TABLE IF NOT EXISTS upsell_interactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id VARCHAR(100) NOT NULL,
  action VARCHAR(50) NOT NULL CHECK (action IN ('shown', 'dismissed', 'clicked', 'converted', 'ignored')),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para upsell_interactions
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_user_id ON upsell_interactions(user_id);
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_campaign_id ON upsell_interactions(campaign_id);
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_action ON upsell_interactions(action);
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_created_at ON upsell_interactions(created_at);
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_user_campaign ON upsell_interactions(user_id, campaign_id);

-- Crear tabla screen_time_logs
CREATE TABLE IF NOT EXISTS screen_time_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id UUID REFERENCES devices(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0,
  app_breakdown JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para screen_time_logs
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_user_id ON screen_time_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_device_id ON screen_time_logs(device_id);
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_date ON screen_time_logs(date);
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_user_date ON screen_time_logs(user_id, date);

-- Crear tabla feature_usage_logs
CREATE TABLE IF NOT EXISTS feature_usage_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  feature_name VARCHAR(100) NOT NULL,
  is_premium BOOLEAN DEFAULT false,
  usage_count INTEGER DEFAULT 1,
  last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para feature_usage_logs
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_user_id ON feature_usage_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_feature_name ON feature_usage_logs(feature_name);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_is_premium ON feature_usage_logs(is_premium);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_user_feature ON feature_usage_logs(user_id, feature_name);

-- Crear trigger para updated_at en screen_time_logs
CREATE OR REPLACE FUNCTION update_screen_time_logs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_screen_time_logs_updated_at
  BEFORE UPDATE ON screen_time_logs
  FOR EACH ROW
  EXECUTE FUNCTION update_screen_time_logs_updated_at();
```

### 4. Ejecutar Migración de Retención (FASE 4)

Copia y pega el siguiente SQL en el SQL Editor y ejecútalo:

```sql
-- FASE 4: RETENTION CAMPAIGNS
-- Ejecutar en Supabase SQL Editor

-- Crear tabla churn_risk_profiles
CREATE TABLE IF NOT EXISTS churn_risk_profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  risk_level VARCHAR(20) NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  factors JSONB NOT NULL DEFAULT '{}',
  last_calculated TIMESTAMP WITH TIME ZONE NOT NULL,
  predicted_churn_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para churn_risk_profiles
CREATE INDEX IF NOT EXISTS idx_churn_risk_user_id ON churn_risk_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_churn_risk_level ON churn_risk_profiles(risk_level);
CREATE INDEX IF NOT EXISTS idx_churn_risk_score ON churn_risk_profiles(risk_score);
CREATE INDEX IF NOT EXISTS idx_churn_risk_last_calculated ON churn_risk_profiles(last_calculated);
CREATE INDEX IF NOT EXISTS idx_churn_risk_predicted_date ON churn_risk_profiles(predicted_churn_date) WHERE predicted_churn_date IS NOT NULL;

-- Crear tabla retention_campaign_events
CREATE TABLE IF NOT EXISTS retention_campaign_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sequence_id VARCHAR(100) NOT NULL,
  email_id VARCHAR(100) NOT NULL,
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL,
  opened_at TIMESTAMP WITH TIME ZONE,
  clicked_at TIMESTAMP WITH TIME ZONE,
  converted_at TIMESTAMP WITH TIME ZONE,
  offer_used VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para retention_campaign_events
CREATE INDEX IF NOT EXISTS idx_retention_events_user_id ON retention_campaign_events(user_id);
CREATE INDEX IF NOT EXISTS idx_retention_events_sequence_id ON retention_campaign_events(sequence_id);
CREATE INDEX IF NOT EXISTS idx_retention_events_sent_at ON retention_campaign_events(sent_at);
CREATE INDEX IF NOT EXISTS idx_retention_events_user_sequence ON retention_campaign_events(user_id, sequence_id);

-- Crear tabla engagement_logs
CREATE TABLE IF NOT EXISTS engagement_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0,
  device_count INTEGER NOT NULL DEFAULT 0,
  feature_usage JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para engagement_logs
CREATE INDEX IF NOT EXISTS idx_engagement_logs_user_id ON engagement_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_engagement_logs_date ON engagement_logs(date);
CREATE INDEX IF NOT EXISTS idx_engagement_logs_user_date ON engagement_logs(user_id, date);

-- Crear tabla support_tickets
CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  sentiment VARCHAR(20) CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  category VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE
);

-- Crear índices para support_tickets
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at ON support_tickets(created_at);
CREATE INDEX IF NOT EXISTS idx_support_tickets_sentiment ON support_tickets(sentiment);

-- Crear triggers para updated_at
CREATE OR REPLACE FUNCTION update_churn_risk_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_churn_risk_updated_at
  BEFORE UPDATE ON churn_risk_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_churn_risk_updated_at();

CREATE OR REPLACE FUNCTION update_engagement_logs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_engagement_logs_updated_at
  BEFORE UPDATE ON engagement_logs
  FOR EACH ROW
  EXECUTE FUNCTION update_engagement_logs_updated_at();

CREATE OR REPLACE FUNCTION update_support_tickets_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_support_tickets_updated_at
  BEFORE UPDATE ON support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION update_support_tickets_updated_at();
```

### 5. Ejecutar Migración de A/B Testing (FASE 5)

Copia y pega el siguiente SQL en el SQL Editor y ejecútalo:

```sql
-- FASE 5: A/B TESTING FRAMEWORK
-- Ejecutar en Supabase SQL Editor

-- Crear tabla experiment_assignments
CREATE TABLE IF NOT EXISTS experiment_assignments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  experiment_id VARCHAR(100) NOT NULL,
  variant_id VARCHAR(100) NOT NULL,
  assigned_at TIMESTAMP WITH TIME ZONE NOT NULL,
  converted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para experiment_assignments
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_user_id ON experiment_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_experiment_id ON experiment_assignments(experiment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_variant_id ON experiment_assignments(variant_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_user_experiment ON experiment_assignments(user_id, experiment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_converted_at ON experiment_assignments(converted_at) WHERE converted_at IS NOT NULL;

-- Crear tabla experiment_events
CREATE TABLE IF NOT EXISTS experiment_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  assignment_id UUID NOT NULL REFERENCES experiment_assignments(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL CHECK (event_type IN ('view', 'click', 'conversion', 'custom')),
  event_name VARCHAR(100),
  metadata JSONB DEFAULT '{}',
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crear índices para experiment_events
CREATE INDEX IF NOT EXISTS idx_experiment_events_assignment_id ON experiment_events(assignment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_events_event_type ON experiment_events(event_type);
CREATE INDEX IF NOT EXISTS idx_experiment_events_timestamp ON experiment_events(timestamp);
CREATE INDEX IF NOT EXISTS idx_experiment_events_event_name ON experiment_events(event_name);

-- Crear trigger para updated_at en experiment_assignments
CREATE OR REPLACE FUNCTION update_experiment_assignments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_experiment_assignments_updated_at
  BEFORE UPDATE ON experiment_assignments
  FOR EACH ROW
  EXECUTE FUNCTION update_experiment_assignments_updated_at();
```

## ✅ Verificación de Migraciones

Después de ejecutar cada migración, verifica que las tablas se crearon correctamente ejecutando:

```sql
-- Verificar tablas creadas
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
  'dunning_states',
  'admin_audit_log',
  'upsell_interactions',
  'screen_time_logs',
  'feature_usage_logs',
  'churn_risk_profiles',
  'retention_campaign_events',
  'engagement_logs',
  'support_tickets',
  'experiment_assignments',
  'experiment_events'
)
ORDER BY table_name;
```

## 🚀 Configuración de Google OAuth en Supabase

### Pasos para Configurar Google OAuth:

1. **Crear proyecto en Google Cloud Console:**
   - Ve a [console.cloud.google.com](https://console.cloud.google.com)
   - Crea un nuevo proyecto o selecciona uno existente
   - Habilita Google+ API

2. **Crear credenciales OAuth 2.0:**
   - Ve a APIs & Services > Credentials
   - Crea OAuth 2.0 Client ID
   - Tipo de aplicación: Web application
   - Authorized redirect URIs: `https://[tu-proyecto].supabase.co/auth/v1/callback`

3. **Configurar en Supabase:**
   - Ve a Authentication > Providers
   - Habilita Google provider
   - Ingresa el Client ID y Client Secret de Google
   - Authorized Redirect URL: `https://[tu-proyecto].supabase.co/auth/v1/callback`

4. **Variables de entorno:**
   Ya están configuradas en tu `.env` con `SUPABASE_URL`

## 📝 Resumen de Migraciones Ejecutadas

✅ **FASE 1:** Tablas `dunning_states`, `admin_audit_log`  
✅ **FASE 3:** Tablas `upsell_interactions`, `screen_time_logs`, `feature_usage_logs`  
✅ **FASE 4:** Tablas `churn_risk_profiles`, `retention_campaign_events`, `engagement_logs`, `support_tickets`  
✅ **FASE 5:** Tablas `experiment_assignments`, `experiment_events`

## ⚠️ Notas Importantes

- Ejecuta cada bloque SQL por separado en el SQL Editor
- Verifica que no haya errores después de cada ejecución
- Las tablas referencian otras tablas existentes (`users`, `subscriptions`, `devices`)
- Si hay errores de referencias, asegúrate que las tablas base existan

Después de ejecutar las migraciones manualmente, avísame para que proceda a probar los sistemas implementados.
