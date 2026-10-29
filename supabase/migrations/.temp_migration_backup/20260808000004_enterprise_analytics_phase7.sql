-- ============================================================================
-- FASE 7: ENTERPRISE Y ANALYTICS AVANZADOS - SCHEMA DE BASE DE DATOS
-- ============================================================================
-- Multi-tenancia avanzada para escuelas/empresas
-- Reporting y analytics comprehensivos
-- Integración con sistemas SIS (Student Information Systems)
-- API pública para terceros
-- Sistema white-label completo
-- Advanced security y compliance
-- ============================================================================

-- ============================================================================
-- ORGANIZATIONS: Organizaciones enterprise (escuelas, empresas)
-- ============================================================================
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Información básica
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  organization_type VARCHAR(50) NOT NULL CHECK (organization_type IN (
    'school',
    'school_district',
    'corporate',
    'non_profit',
    'government',
    'family_center'
  )),
  
  -- Contacto
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  website TEXT,
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  country VARCHAR(100),
  postal_code VARCHAR(20),
  
  -- Configuración white-label
  branding_config JSONB DEFAULT '{
    "logo_url": null,
    "primary_color": "#6366f1",
    "secondary_color": "#ec4899",
    "custom_domain": null,
    "custom_css": null,
    "favicon_url": null
  }',
  
  -- Configuración enterprise
  enterprise_config JSONB DEFAULT '{
    "max_users": 100,
    "max_devices": 500,
    "max_children": 200,
    "api_access": false,
    "sso_enabled": false,
    "custom_integrations": false,
    "priority_support": false
  }',
  
  -- Plan y facturación
  plan_type VARCHAR(50) DEFAULT 'free' CHECK (plan_type IN (
    'free',
    'basic',
    'pro',
    'enterprise',
    'custom'
  )),
  billing_email VARCHAR(255),
  billing_cycle VARCHAR(20) DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  is_verified BOOLEAN DEFAULT false,
  subscription_status VARCHAR(20) DEFAULT 'active' CHECK (subscription_status IN (
    'active',
    'trial',
    'past_due',
    'cancelled',
    'expired'
  )),
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  trial_ends_at TIMESTAMPTZ,
  subscription_renews_at TIMESTAMPTZ
);

-- The base organizations table is created by the consolidated schema migration.
-- Add enterprise fields here because CREATE TABLE IF NOT EXISTS does not alter it.
ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS organization_type VARCHAR(50),
  ADD COLUMN IF NOT EXISTS email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS phone VARCHAR(50),
  ADD COLUMN IF NOT EXISTS website TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS city VARCHAR(100),
  ADD COLUMN IF NOT EXISTS state VARCHAR(100),
  ADD COLUMN IF NOT EXISTS postal_code VARCHAR(20),
  ADD COLUMN IF NOT EXISTS branding_config JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS enterprise_config JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS plan_type VARCHAR(50) DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS billing_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(20) DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(20) DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS subscription_renews_at TIMESTAMPTZ;

COMMENT ON TABLE organizations IS 'Organizaciones enterprise con configuración white-label';
COMMENT ON COLUMN organizations.slug IS 'Slug único para subdominio white-label';
COMMENT ON COLUMN organizations.branding_config IS 'Configuración de branding personalizado';

-- Índices
CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_organizations_organization_type ON organizations(organization_type);
CREATE INDEX IF NOT EXISTS idx_organizations_plan_type ON organizations(plan_type);
CREATE INDEX IF NOT EXISTS idx_organizations_subscription_status ON organizations(subscription_status);

-- Trigger para updated_at
DROP TRIGGER IF EXISTS update_organizations_updated_at ON organizations;
CREATE TRIGGER update_organizations_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ORGANIZATION_MEMBERS: Miembros de organizaciones
-- ============================================================================
CREATE TABLE IF NOT EXISTS organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Rol en la organización
  role VARCHAR(50) NOT NULL CHECK (role IN (
    'owner',
    'admin',
    'manager',
    'teacher',
    'parent',
    'viewer'
  )),
  
  -- Permisos específicos
  permissions JSONB DEFAULT '{}',
  
  -- Departamento/área
  department VARCHAR(100),
  team VARCHAR(100),
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  invited_by UUID REFERENCES auth.users(id),
  invited_at TIMESTAMPTZ,
  joined_at TIMESTAMPTZ,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT unique_user_org UNIQUE (organization_id, user_id)
);

ALTER TABLE organization_members
  ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS department VARCHAR(100),
  ADD COLUMN IF NOT EXISTS team VARCHAR(100),
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS invited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ;

COMMENT ON TABLE organization_members IS 'Miembros de organizaciones enterprise con roles y permisos';

-- Índices
CREATE INDEX IF NOT EXISTS idx_organization_members_organization_id ON organization_members(organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_members_user_id ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_organization_members_role ON organization_members(role);

-- Trigger para updated_at
DROP TRIGGER IF EXISTS update_organization_members_updated_at ON organization_members;
CREATE TRIGGER update_organization_members_updated_at
  BEFORE UPDATE ON organization_members
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ANALYTICS_EVENTS: Eventos de analytics
-- ============================================================================
CREATE TABLE IF NOT EXISTS analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  child_id UUID REFERENCES children(id) ON DELETE SET NULL,
  device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
  
  -- Tipo de evento
  event_type VARCHAR(100) NOT NULL,
  event_category VARCHAR(50),
  
  -- Datos del evento
  event_data JSONB DEFAULT '{}',
  
  -- Contexto
  session_id UUID,
  page_url TEXT,
  referrer_url TEXT,
  user_agent TEXT,
  ip_address INET,
  
  -- Timing
  event_time TIMESTAMPTZ DEFAULT NOW(),
  duration_ms INTEGER,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE analytics_events IS 'Eventos de analytics para reporting avanzado';

-- Índices
CREATE INDEX IF NOT EXISTS idx_analytics_events_organization_id ON analytics_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_id ON analytics_events(user_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_event_type ON analytics_events(event_type);
CREATE INDEX IF NOT EXISTS idx_analytics_events_event_time ON analytics_events(event_time DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_session_id ON analytics_events(session_id);

-- Particionamiento por fecha para mejor performance
-- CREATE TABLE analytics_events_y2024m01 PARTITION OF analytics_events
-- FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');

-- ============================================================================
-- ANALYTICS_REPORTS: Reportes y dashboards personalizados
-- ============================================================================
CREATE TABLE IF NOT EXISTS analytics_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  -- Información del reporte
  name VARCHAR(200) NOT NULL,
  description TEXT,
  report_type VARCHAR(50) NOT NULL CHECK (report_type IN (
    'usage_summary',
    'screen_time_analysis',
    'compliance_report',
    'performance_report',
    'esg_report',
    'custom_report'
  )),
  
  -- Configuración del reporte
  report_config JSONB NOT NULL DEFAULT '{
    "metrics": [],
    "filters": {},
    "group_by": [],
    "time_range": "7d",
    "visualization": "table"
  }',
  
  -- Programación
  schedule_config JSONB DEFAULT '{
    "enabled": false,
    "frequency": "weekly",
    "day_of_week": "monday",
    "time": "09:00",
    "timezone": "UTC"
  }',
  
  -- Distribución
  distribution_config JSONB DEFAULT '{
    "email_recipients": [],
    "slack_webhook": null,
    "export_formats": ["pdf", "csv"]
  }',
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  is_public BOOLEAN DEFAULT false,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  last_generated_at TIMESTAMPTZ,
  last_sent_at TIMESTAMPTZ
);

COMMENT ON TABLE analytics_reports IS 'Reportes y dashboards personalizados por organización';

-- Índices
CREATE INDEX IF NOT EXISTS idx_analytics_reports_organization_id ON analytics_reports(organization_id);
CREATE INDEX IF NOT EXISTS idx_analytics_reports_report_type ON analytics_reports(report_type);
CREATE INDEX IF NOT EXISTS idx_analytics_reports_is_active ON analytics_reports(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_analytics_reports_updated_at
  BEFORE UPDATE ON analytics_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- API_KEYS: API Keys para integraciones de terceros
-- ============================================================================
CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  -- Información de la API key
  name VARCHAR(200) NOT NULL,
  key_hash VARCHAR(255) NOT NULL UNIQUE,
  key_prefix VARCHAR(10) NOT NULL,
  
  -- Permisos
  scopes JSONB DEFAULT '[]',
  
  -- Restricciones
  rate_limit_per_minute INTEGER DEFAULT 60,
  allowed_ips INET[],
  allowed_referers TEXT[],
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  expires_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  usage_count INTEGER DEFAULT 0,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users(id),
  revoke_reason TEXT
);

COMMENT ON TABLE api_keys IS 'API Keys para integraciones de terceros con control de acceso';

-- Índices
CREATE INDEX IF NOT EXISTS idx_api_keys_organization_id ON api_keys(organization_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_key_hash ON api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_is_active ON api_keys(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_api_keys_updated_at
  BEFORE UPDATE ON api_keys
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- API_LOGS: Logs de llamadas a la API
-- ============================================================================
CREATE TABLE IF NOT EXISTS api_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key_id UUID REFERENCES api_keys(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  
  -- Información de la llamada
  endpoint VARCHAR(255) NOT NULL,
  method VARCHAR(10) NOT NULL,
  status_code INTEGER,
  
  -- Request
  request_headers JSONB,
  request_body JSONB,
  
  -- Response
  response_headers JSONB,
  response_body TEXT,
  
  -- Timing
  request_time TIMESTAMPTZ DEFAULT NOW(),
  response_time TIMESTAMPTZ,
  duration_ms INTEGER,
  
  -- Contexto
  ip_address INET,
  user_agent TEXT,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE api_logs IS 'Logs de llamadas a la API para monitoreo y debugging';

-- Índices
CREATE INDEX IF NOT EXISTS idx_api_logs_api_key_id ON api_logs(api_key_id);
CREATE INDEX IF NOT EXISTS idx_api_logs_organization_id ON api_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_api_logs_request_time ON api_logs(request_time DESC);
CREATE INDEX IF NOT EXISTS idx_api_logs_status_code ON api_logs(status_code);

-- ============================================================================
-- SIS_INTEGRATIONS: Integraciones con SIS (Student Information Systems)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sis_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  -- Tipo de SIS
  sis_type VARCHAR(50) NOT NULL CHECK (sis_type IN (
    'powerschool',
    'infinite_campus',
    'skyward',
    'aeries',
    'focus_sis',
    'campusuite',
    'jumpstart',
    'other'
  )),
  sis_version VARCHAR(50),
  
  -- Credenciales (encriptadas)
  api_url TEXT NOT NULL,
  api_key_encrypted TEXT,
  api_secret_encrypted TEXT,
  username_encrypted TEXT,
  password_encrypted TEXT,
  
  -- Configuración de sincronización
  sync_config JSONB DEFAULT '{
    "auto_sync": true,
    "sync_frequency_hours": 24,
    "sync_students": true,
    "sync_classes": true,
    "sync_enrollments": true,
    "sync_grades": true,
    "sync_attendance": true,
    "sync_schedule": true
  }',
  
  -- Mapeo de campos
  field_mapping JSONB DEFAULT '{}',
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  sync_status VARCHAR(20) DEFAULT 'pending' CHECK (sync_status IN ('pending', 'active', 'error', 'disabled', 'reauth_required')),
  last_error TEXT,
  
  -- Estadísticas
  total_records_synced INTEGER DEFAULT 0,
  last_sync_record_count INTEGER,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE sis_integrations IS 'Integraciones con sistemas SIS escolares';

-- Índices
CREATE INDEX IF NOT EXISTS idx_sis_integrations_organization_id ON sis_integrations(organization_id);
CREATE INDEX IF NOT EXISTS idx_sis_integrations_sis_type ON sis_integrations(sis_type);
CREATE INDEX IF NOT EXISTS idx_sis_integrations_is_active ON sis_integrations(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_sis_integrations_updated_at
  BEFORE UPDATE ON sis_integrations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- SIS_DATA: Datos sincronizados desde SIS
-- ============================================================================
CREATE TABLE IF NOT EXISTS sis_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sis_integration_id UUID NOT NULL REFERENCES sis_integrations(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Tipo de dato
  data_type VARCHAR(50) NOT NULL CHECK (data_type IN (
    'student',
    'teacher',
    'class',
    'enrollment',
    'grade',
    'attendance',
    'schedule',
    'course'
  )),
  
  -- ID externo
  external_id VARCHAR(255) NOT NULL,
  
  -- Datos
  data JSONB NOT NULL DEFAULT '{}',
  
  -- Relaciones
  parent_external_id VARCHAR(255),
  
  -- Estado de sincronización
  sync_status VARCHAR(20) DEFAULT 'synced' CHECK (sync_status IN ('synced', 'modified', 'conflict', 'deleted')),
  last_synced_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE sis_data IS 'Datos sincronizados desde sistemas SIS';

-- Índices
CREATE INDEX IF NOT EXISTS idx_sis_data_sis_integration_id ON sis_data(sis_integration_id);
CREATE INDEX IF NOT EXISTS idx_sis_data_organization_id ON sis_data(organization_id);
CREATE INDEX IF NOT EXISTS idx_sis_data_data_type ON sis_data(data_type);
CREATE INDEX IF NOT EXISTS idx_sis_data_external_id ON sis_data(external_id);
CREATE INDEX IF NOT EXISTS idx_sis_data_parent_external_id ON sis_data(parent_external_id);

-- Trigger para updated_at
CREATE TRIGGER update_sis_data_updated_at
  BEFORE UPDATE ON sis_data
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- AUDIT_LOGS_ENTERPRISE: Logs de auditoría enterprise
-- ============================================================================
CREATE TABLE IF NOT EXISTS audit_logs_enterprise (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  -- Evento
  event_type VARCHAR(100) NOT NULL,
  event_category VARCHAR(50),
  
  -- Detalles
  resource_type VARCHAR(50),
  resource_id UUID,
  action VARCHAR(20) CHECK (action IN ('create', 'read', 'update', 'delete', 'export', 'import')),
  
  -- Datos
  old_values JSONB,
  new_values JSONB,
  changes JSONB,
  
  -- Contexto
  ip_address INET,
  user_agent TEXT,
  session_id UUID,
  
  -- Resultado
  success BOOLEAN DEFAULT true,
  error_message TEXT,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE audit_logs_enterprise IS 'Logs de auditoría enterprise para compliance';

-- Índices
CREATE INDEX IF NOT EXISTS idx_audit_logs_enterprise_organization_id ON audit_logs_enterprise(organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_enterprise_user_id ON audit_logs_enterprise(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_enterprise_event_type ON audit_logs_enterprise(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_enterprise_created_at ON audit_logs_enterprise(created_at DESC);

-- ============================================================================
-- SECURITY_POLICIES: Políticas de seguridad enterprise
-- ============================================================================
CREATE TABLE IF NOT EXISTS security_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  -- Política
  policy_type VARCHAR(50) NOT NULL CHECK (policy_type IN (
    'password_policy',
    'mfa_policy',
    'session_policy',
    'data_retention',
    'access_control',
    'encryption',
    'compliance'
  )),
  
  -- Configuración
  policy_config JSONB NOT NULL DEFAULT '{}',
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  is_enforced BOOLEAN DEFAULT true,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  last_reviewed_at TIMESTAMPTZ,
  next_review_at TIMESTAMPTZ
);

COMMENT ON TABLE security_policies IS 'Políticas de seguridad enterprise para compliance';

-- Índices
CREATE INDEX IF NOT EXISTS idx_security_policies_organization_id ON security_policies(organization_id);
CREATE INDEX IF NOT EXISTS idx_security_policies_policy_type ON security_policies(policy_type);
CREATE INDEX IF NOT EXISTS idx_security_policies_is_active ON security_policies(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_security_policies_updated_at
  BEFORE UPDATE ON security_policies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FUNCTIONS Y TRIGGERS ADICIONALES
-- ============================================================================

-- Función para generar analytics summary
CREATE OR REPLACE FUNCTION generate_analytics_summary(
  p_organization_id UUID,
  p_start_date TIMESTAMPTZ,
  p_end_date TIMESTAMPTZ
) RETURNS JSONB AS $$
DECLARE
  v_summary JSONB;
BEGIN
  SELECT jsonb_build_object(
    'total_events', COUNT(*),
    'unique_users', COUNT(DISTINCT user_id),
    'unique_devices', COUNT(DISTINCT device_id),
    'avg_duration_ms', AVG(duration_ms),
    'event_types', (
      SELECT jsonb_object_agg(event_type, count)
      FROM (
        SELECT event_type, COUNT(*) as count
        FROM analytics_events
        WHERE organization_id = p_organization_id
        AND event_time BETWEEN p_start_date AND p_end_date
        GROUP BY event_type
      ) sub
    )
  ) INTO v_summary
  FROM analytics_events
  WHERE organization_id = p_organization_id
  AND event_time BETWEEN p_start_date AND p_end_date;
  
  RETURN v_summary;
END;
$$ LANGUAGE plpgsql;

-- Función para verificar límites de organización
CREATE OR REPLACE FUNCTION check_organization_limits(
  p_organization_id UUID,
  p_limit_type VARCHAR(50)
) RETURNS BOOLEAN AS $$
DECLARE
  v_current_count INTEGER;
  v_max_limit INTEGER;
  v_within_limit BOOLEAN;
BEGIN
  -- Obtener configuración de la organización
  SELECT 
    CASE p_limit_type
      WHEN 'users' THEN enterprise_config->>'max_users'
      WHEN 'devices' THEN enterprise_config->>'max_devices'
      WHEN 'children' THEN enterprise_config->>'max_children'
      ELSE '0'
    END::INTEGER INTO v_max_limit
  FROM organizations
  WHERE id = p_organization_id;
  
  -- Obtener conteo actual
  CASE p_limit_type
    WHEN 'users' THEN
      SELECT COUNT(*) INTO v_current_count
      FROM organization_members
      WHERE organization_id = p_organization_id AND is_active = true;
    WHEN 'devices' THEN
      SELECT COUNT(*) INTO v_current_count
      FROM devices
      WHERE owner_id IN (SELECT user_id FROM organization_members WHERE organization_id = p_organization_id);
    WHEN 'children' THEN
      SELECT COUNT(*) INTO v_current_count
      FROM children
      WHERE parent_user_id IN (SELECT user_id FROM organization_members WHERE organization_id = p_organization_id);
  END CASE;
  
  v_within_limit := v_current_count < v_max_limit;
  RETURN v_within_limit;
END;
$$ LANGUAGE plpgsql;

-- Función para rotar API key
CREATE OR REPLACE FUNCTION rotate_api_key(p_api_key_id UUID) RETURNS TEXT AS $$
DECLARE
  v_new_key TEXT;
  v_new_key_hash TEXT;
  v_new_key_prefix TEXT;
BEGIN
  -- Generar nueva key
  v_new_key := 'bb_' || encode(gen_random_bytes(32), 'hex');
  v_new_key_prefix := LEFT(v_new_key, 10);
  v_new_key_hash := digest(v_new_key, 'sha256');
  
  -- Actualizar en base de datos
  UPDATE api_keys
  SET 
    key_hash = v_new_key_hash,
    key_prefix = v_new_key_prefix,
    usage_count = 0,
    last_used_at = NULL,
    updated_at = NOW()
  WHERE id = p_api_key_id;
  
  RETURN v_new_key;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- POLICIES DE SEGURIDAD (RLS)
-- ============================================================================

-- Habilitar RLS en todas las tablas nuevas
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE sis_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE sis_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs_enterprise ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_policies ENABLE ROW LEVEL SECURITY;

-- Políticas básicas (se ajustarán según requerimientos específicos)
CREATE POLICY "Users can view their organizations"
  ON organizations FOR SELECT
  USING (
    id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

CREATE POLICY "Organization members can view their data"
  ON organization_members FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Organization members can view analytics"
  ON analytics_events FOR SELECT
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

-- ============================================================================
-- VISTAS ÚTILES
-- ============================================================================

-- Vista para ver resumen de organización
CREATE OR REPLACE VIEW organization_summary_view AS
SELECT 
  o.id,
  o.name,
  o.slug,
  o.organization_type,
  o.plan_type,
  o.subscription_status,
  COUNT(DISTINCT om.user_id) as total_members,
  COUNT(DISTINCT ae.user_id) as active_users_30d,
  COALESCE(SUM(ae.duration_ms), 0) as total_duration_ms_30d
FROM organizations o
LEFT JOIN organization_members om ON om.organization_id = o.id AND om.is_active = true
LEFT JOIN analytics_events ae ON ae.organization_id = o.id AND ae.event_time > NOW() - INTERVAL '30 days'
GROUP BY o.id, o.name, o.slug, o.organization_type, o.plan_type, o.subscription_status;

COMMENT ON VIEW organization_summary_view IS 'Vista resumen de organizaciones con métricas clave';

-- Vista para ver activity logs recientes
CREATE OR REPLACE VIEW recent_activity_view AS
SELECT 
  ale.id,
  ale.organization_id,
  o.name as organization_name,
  ale.user_id,
  ale.event_type,
  ale.action,
  ale.resource_type,
  ale.success,
  ale.created_at
FROM audit_logs_enterprise ale
JOIN organizations o ON o.id = ale.organization_id
WHERE ale.created_at > NOW() - INTERVAL '7 days'
ORDER BY ale.created_at DESC;

COMMENT ON VIEW recent_activity_view IS 'Vista de actividad reciente de organizaciones';