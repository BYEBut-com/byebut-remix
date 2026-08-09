-- ============================================================================
-- FASE 5: GESTIÓN FAMILIAR AVANZADA - SCHEMA DE BASE DE DATOS
-- ============================================================================
-- Soporte para gestión multi-hijo con perfiles individuales avanzados
-- Reglas avanzadas por dispositivo/hijo
-- Sistema de calendario y horarios familiares
-- Configuración de permisos y roles familiares
-- Integración con calendarios escolares
-- Modos especiales (tiempo de estudio, vacaciones, etc.)
-- ============================================================================

-- ============================================================================
-- CHILD_PROFILES: Perfiles individuales avanzados para cada hijo
-- ============================================================================
CREATE TABLE IF NOT EXISTS child_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id UUID NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Información personal del perfil
  display_name VARCHAR(100) NOT NULL,
  avatar_emoji VARCHAR(10) DEFAULT '👦',
  theme_color VARCHAR(20) DEFAULT '#6366f1',
  birth_date DATE,
  grade_level VARCHAR(50),
  
  -- Configuración de permisos individuales
  permissions JSONB DEFAULT '{
    "can_request_extra_time": true,
    "can_negotiate_curfew": false,
    "can_see_family_stats": false,
    "max_daily_screen_time_override": 0
  }',
  
  -- Preferencias de notificaciones individuales
  notification_preferences JSONB DEFAULT '{
    "curfew_reminders": true,
    "screen_time_warnings": true,
    "achievement_alerts": true,
    "parent_check_ins": true
  }',
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  is_active BOOLEAN DEFAULT true,
  
  CONSTRAINT valid_grade_level CHECK (grade_level IS NULL OR grade_level ~ '^[0-9]+(°|th|st|nd|rd)?$')
);

COMMENT ON TABLE child_profiles IS 'Perfiles individuales avanzados para gestión multi-hijo';
COMMENT ON COLUMN child_profiles.permissions IS 'Permisos personalizados por hijo';
COMMENT ON COLUMN child_profiles.notification_preferences IS 'Preferencias de notificaciones por hijo';

-- Índices
CREATE INDEX IF NOT EXISTS idx_child_profiles_child_id ON child_profiles(child_id);
CREATE INDEX IF NOT EXISTS idx_child_profiles_parent_user_id ON child_profiles(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_child_profiles_is_active ON child_profiles(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_child_profiles_updated_at
  BEFORE UPDATE ON child_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FAMILY_ROLES: Roles y permisos dentro de la familia
-- ============================================================================
CREATE TYPE family_role AS ENUM ('parent_primary', 'parent_secondary', 'guardian', 'teen', 'child');

CREATE TABLE IF NOT EXISTS family_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL, -- Se conectará con organizations o una tabla families
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  child_id UUID REFERENCES children(id) ON DELETE CASCADE, -- NULL para roles de adultos
  role family_role NOT NULL,
  
  -- Permisos específicos del rol
  permissions JSONB DEFAULT '{}',
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  is_active BOOLEAN DEFAULT true,
  
  CONSTRAINT user_or_child_required CHECK (user_id IS NOT NULL OR child_id IS NOT NULL)
);

COMMENT ON TABLE family_roles IS 'Roles y permisos familiares para gestión avanzada';
COMMENT ON COLUMN family_roles.role IS 'Rol en la familia: parent_primary, parent_secondary, guardian, teen, child';

-- Índices
CREATE INDEX IF NOT EXISTS idx_family_roles_family_id ON family_roles(family_id);
CREATE INDEX IF NOT EXISTS idx_family_roles_user_id ON family_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_family_roles_child_id ON family_roles(child_id);
CREATE INDEX IF NOT EXISTS idx_family_roles_role ON family_roles(role);

-- Trigger para updated_at
CREATE TRIGGER update_family_roles_updated_at
  BEFORE UPDATE ON family_roles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- DEVICE_RULES: Reglas avanzadas por dispositivo/hijo
-- ============================================================================
CREATE TABLE IF NOT EXISTS device_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
  child_profile_id UUID REFERENCES child_profiles(id) ON DELETE SET NULL,
  
  -- Tipo de regla
  rule_type VARCHAR(50) NOT NULL CHECK (rule_type IN (
    'screen_time_limit',
    'app_category_block',
    'website_filter',
    'time_based_restriction',
    'location_based',
    'content_filtering',
    'study_mode',
    'sleep_mode'
  )),
  
  -- Configuración de la regla
  rule_config JSONB NOT NULL DEFAULT '{}',
  
  -- Prioridad de la regla (mayor = más prioridad)
  priority INTEGER DEFAULT 50 CHECK (priority BETWEEN 1 AND 100),
  
  -- Horarios de aplicación
  schedule JSONB DEFAULT '{
    "days_of_week": ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
    "start_time": "00:00",
    "end_time": "23:59",
    "timezone": "America/Montevideo"
  }',
  
  -- Excepciones temporales
  exceptions JSONB DEFAULT '[]',
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  is_enforced BOOLEAN DEFAULT true,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  
  CONSTRAINT valid_rule_config CHECK (jsonb_typeof(rule_config) = 'object')
);

COMMENT ON TABLE device_rules IS 'Reglas avanzadas por dispositivo/hijo con configuración flexible';
COMMENT ON COLUMN device_rules.rule_type IS 'Tipo de regla: screen_time_limit, app_category_block, etc.';
COMMENT ON COLUMN device_rules.priority IS 'Prioridad: 1-100, mayor = más prioridad';

-- Índices
CREATE INDEX IF NOT EXISTS idx_device_rules_child_device_id ON device_rules(child_device_id);
CREATE INDEX IF NOT EXISTS idx_device_rules_child_profile_id ON device_rules(child_profile_id);
CREATE INDEX IF NOT EXISTS idx_device_rules_rule_type ON device_rules(rule_type);
CREATE INDEX IF NOT EXISTS idx_device_rules_is_active ON device_rules(is_active);
CREATE INDEX IF NOT EXISTS idx_device_rules_priority ON device_rules(priority);

-- Trigger para updated_at
CREATE TRIGGER update_device_rules_updated_at
  BEFORE UPDATE ON device_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FAMILY_CALENDAR: Calendario y horarios familiares
-- ============================================================================
CREATE TABLE IF NOT EXISTS family_calendar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL, -- Se conectará con organizations o families
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Información del evento
  title VARCHAR(200) NOT NULL,
  description TEXT,
  event_type VARCHAR(50) NOT NULL CHECK (event_type IN (
    'study_session',
    'family_activity',
    'curfew_adjustment',
    'vacation',
    'holiday',
    'special_event',
    'appointment',
    'extracurricular'
  )),
  
  -- Fechas y horarios
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  is_all_day BOOLEAN DEFAULT false,
  
  -- Participantes
  participant_child_ids UUID[] DEFAULT '{}',
  participant_parent_ids UUID[] DEFAULT '{}',
  
  -- Reglas especiales asociadas
  special_rules JSONB DEFAULT '{}',
  
  -- Recurrencia
  recurrence JSONB DEFAULT '{
    "type": "none",
    "interval": null,
    "days_of_week": null,
    "end_date": null
  }',
  
  -- Recordatorios
  reminder_minutes_before INTEGER DEFAULT 15,
  reminder_sent BOOLEAN DEFAULT false,
  
  -- Estado
  status VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

COMMENT ON TABLE family_calendar IS 'Calendario familiar con eventos y horarios especiales';
COMMENT ON COLUMN family_calendar.event_type IS 'Tipo de evento familiar';
COMMENT ON COLUMN family_calendar.recurrence IS 'Configuración de recurrencia de eventos';

-- Índices
CREATE INDEX IF NOT EXISTS idx_family_calendar_family_id ON family_calendar(family_id);
CREATE INDEX IF NOT EXISTS idx_family_calendar_parent_user_id ON family_calendar(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_family_calendar_start_time ON family_calendar(start_time);
CREATE INDEX IF NOT EXISTS idx_family_calendar_event_type ON family_calendar(event_type);
CREATE INDEX IF NOT EXISTS idx_family_calendar_status ON family_calendar(status);

-- Trigger para updated_at
CREATE TRIGGER update_family_calendar_updated_at
  BEFORE UPDATE ON family_calendar
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- SCHOOL_INTEGRATION: Integración con calendarios escolares
-- ============================================================================
CREATE TABLE IF NOT EXISTS school_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Información de la escuela
  school_name VARCHAR(200) NOT NULL,
  school_type VARCHAR(50) DEFAULT 'general', -- 'general', 'private', 'charter', 'homeschool'
  district VARCHAR(100),
  
  -- Credenciales de integración (encriptadas)
  integration_type VARCHAR(50) NOT NULL CHECK (integration_type IN (
    'google_classroom',
    'microsoft_education',
    'canvas',
    'schoology',
    'powerschool',
    'ical_feed',
    'manual'
  )),
  api_key_encrypted TEXT,
  api_secret_encrypted TEXT,
  calendar_url TEXT,
  
  -- Configuración de sincronización
  sync_config JSONB DEFAULT '{
    "auto_sync": true,
    "sync_frequency_hours": 24,
    "sync_categories": ["homework", "exams", "holidays", "events"],
    "create_family_events": true
  }',
  
  -- Estado de integración
  is_active BOOLEAN DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  sync_status VARCHAR(20) DEFAULT 'pending' CHECK (sync_status IN ('pending', 'active', 'error', 'disabled')),
  last_error TEXT,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE school_integrations IS 'Integraciones con sistemas escolares externos';
COMMENT ON COLUMN school_integrations.integration_type IS 'Tipo de plataforma educativa';

-- Índices
CREATE INDEX IF NOT EXISTS idx_school_integrations_family_id ON school_integrations(family_id);
CREATE INDEX IF NOT EXISTS idx_school_integrations_parent_user_id ON school_integrations(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_school_integrations_integration_type ON school_integrations(integration_type);
CREATE INDEX IF NOT EXISTS idx_school_integrations_is_active ON school_integrations(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_school_integrations_updated_at
  BEFORE UPDATE ON school_integrations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- SCHOOL_EVENTS: Eventos escolares sincronizados
-- ============================================================================
CREATE TABLE IF NOT EXISTS school_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_integration_id UUID NOT NULL REFERENCES school_integrations(id) ON DELETE CASCADE,
  child_profile_id UUID REFERENCES child_profiles(id) ON DELETE SET NULL,
  
  -- Información del evento escolar
  external_event_id VARCHAR(255), -- ID del evento en el sistema externo
  title VARCHAR(200) NOT NULL,
  description TEXT,
  event_category VARCHAR(50) NOT NULL CHECK (event_category IN (
    'homework',
    'exam',
    'project',
    'field_trip',
    'holiday',
    'parent_conference',
    'sports',
    'arts',
    'other'
  )),
  
  -- Fechas y horarios
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  is_all_day BOOLEAN DEFAULT false,
  
  -- Impacto en reglas familiares
  rule_impact JSONB DEFAULT '{
    "affects_screen_time": false,
    "adjusts_curfew": false,
    "requires_study_mode": false,
    "special_permissions": []
  }',
  
  -- Estado de sincronización
  sync_status VARCHAR(20) DEFAULT 'synced' CHECK (sync_status IN ('synced', 'modified', 'conflict', 'deleted')),
  last_synced_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE school_events IS 'Eventos escolares sincronizados desde sistemas externos';
COMMENT ON COLUMN school_events.rule_impact IS 'Cómo el evento afecta las reglas familiares';

-- Índices
CREATE INDEX IF NOT EXISTS idx_school_events_school_integration_id ON school_events(school_integration_id);
CREATE INDEX IF NOT EXISTS idx_school_events_child_profile_id ON school_events(child_profile_id);
CREATE INDEX IF NOT EXISTS idx_school_events_start_time ON school_events(start_time);
CREATE INDEX IF NOT EXISTS idx_school_events_event_category ON school_events(event_category);
CREATE INDEX IF NOT EXISTS idx_school_events_external_event_id ON school_events(external_event_id);

-- Trigger para updated_at
CREATE TRIGGER update_school_events_updated_at
  BEFORE UPDATE ON school_events
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- SPECIAL_MODES: Modos especiales (estudio, vacaciones, etc.)
-- ============================================================================
CREATE TABLE IF NOT EXISTS special_modes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Tipo de modo especial
  mode_type VARCHAR(50) NOT NULL CHECK (mode_type IN (
    'study_mode',
    'vacation_mode',
    'guest_mode',
    'emergency_mode',
    'quiet_hours',
    'bedtime_mode',
    'custom_mode'
  )),
  
  -- Configuración del modo
  mode_config JSONB NOT NULL DEFAULT '{}',
  
  -- Aplicación
  applies_to_device_ids UUID[] DEFAULT '{}',
  applies_to_child_ids UUID[] DEFAULT '{}',
  
  -- Horario
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  is_permanent BOOLEAN DEFAULT false,
  
  -- Reglas de sobrescritura
  override_rules JSONB DEFAULT '{
    "screen_time": null,
    "curfew": null,
    "app_blocks": null,
    "content_filters": null
  }',
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  is_scheduled BOOLEAN DEFAULT false,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  deactivation_reason TEXT
);

COMMENT ON TABLE special_modes IS 'Modos especiales con reglas de sobrescritura';
COMMENT ON COLUMN special_modes.mode_type IS 'Tipo de modo especial: study_mode, vacation_mode, etc.';
COMMENT ON COLUMN special_modes.override_rules IS 'Reglas que sobrescriben la configuración normal';

-- Índices
CREATE INDEX IF NOT EXISTS idx_special_modes_family_id ON special_modes(family_id);
CREATE INDEX IF NOT EXISTS idx_special_modes_parent_user_id ON special_modes(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_special_modes_mode_type ON special_modes(mode_type);
CREATE INDEX IF NOT EXISTS idx_special_modes_start_time ON special_modes(start_time);
CREATE INDEX IF NOT EXISTS idx_special_modes_is_active ON special_modes(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_special_modes_updated_at
  BEFORE UPDATE ON special_modes
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FAMILY_AGREEMENTS: Contratos y acuerdos familiares
-- ============================================================================
CREATE TABLE IF NOT EXISTS family_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Información del acuerdo
  title VARCHAR(200) NOT NULL,
  description TEXT,
  agreement_type VARCHAR(50) NOT NULL CHECK (agreement_type IN (
    'screen_time_contract',
    'behavior_agreement',
    'device_usage_policy',
    'chore_exchange',
    'custom_agreement'
  )),
  
  -- Participantes
  participant_child_ids UUID[] NOT NULL,
  participant_parent_ids UUID[] DEFAULT '{}',
  
  -- Términos del acuerdo
  terms JSONB NOT NULL DEFAULT '{
    "rules": [],
    "rewards": [],
    "consequences": [],
    "duration_days": null
  }',
  
  -- Estado del acuerdo
  status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'proposed', 'active', 'paused', 'completed', 'cancelled')),
  
  -- Firmas/aceptación
  signatures JSONB DEFAULT '{}',
  
  -- Seguimiento
  compliance_score INTEGER DEFAULT 0 CHECK (compliance_score BETWEEN 0 AND 100),
  last_compliance_check TIMESTAMPTZ,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  effective_date TIMESTAMPTZ,
  expiry_date TIMESTAMPTZ
);

COMMENT ON TABLE family_agreements IS 'Contratos y acuerdos familiares con seguimiento';
COMMENT ON COLUMN family_agreements.compliance_score IS 'Puntuación de cumplimiento (0-100)';

-- Índices
CREATE INDEX IF NOT EXISTS idx_family_agreements_family_id ON family_agreements(family_id);
CREATE INDEX IF NOT EXISTS idx_family_agreements_parent_user_id ON family_agreements(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_family_agreements_agreement_type ON family_agreements(agreement_type);
CREATE INDEX IF NOT EXISTS idx_family_agreements_status ON family_agreements(status);
CREATE INDEX IF NOT EXISTS idx_family_agreements_effective_date ON family_agreements(effective_date);

-- Trigger para updated_at
CREATE TRIGGER update_family_agreements_updated_at
  BEFORE UPDATE ON family_agreements
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FUNCTIONS Y TRIGGERS ADICIONALES
-- ============================================================================

-- Función para verificar si un modo especial está activo
CREATE OR REPLACE FUNCTION is_special_mode_active(
  p_family_id UUID,
  p_device_id UUID DEFAULT NULL,
  p_check_time TIMESTAMPTZ DEFAULT NOW()
) RETURNS BOOLEAN AS $$
DECLARE
  v_is_active BOOLEAN := false;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM special_modes
    WHERE family_id = p_family_id
    AND is_active = true
    AND start_time <= p_check_time
    AND (end_time IS NULL OR end_time > p_check_time)
    AND (
      applies_to_device_ids IS NULL 
      OR array_length(applies_to_device_ids, 1) = 0
      OR p_device_id IS NULL
      OR p_device_id = ANY(applies_to_device_ids)
    )
  ) INTO v_is_active;
  
  RETURN v_is_active;
END;
$$ LANGUAGE plpgsql;

-- Función para obtener reglas activas para un dispositivo
CREATE OR REPLACE FUNCTION get_active_device_rules(
  p_device_id UUID,
  p_check_time TIMESTAMPTZ DEFAULT NOW()
) RETURNS TABLE (
  rule_id UUID,
  rule_type VARCHAR(50),
  rule_config JSONB,
  priority INTEGER,
  is_active BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    dr.id,
    dr.rule_type,
    dr.rule_config,
    dr.priority,
    dr.is_active
  FROM device_rules dr
  JOIN child_devices cd ON dr.child_device_id = cd.id
  WHERE cd.id = p_device_id
  AND dr.is_active = true
  AND dr.is_enforced = true
  AND (
    -- Verificar que el horario de la regla incluye el tiempo actual
    (
      dr.schedule->>'start_time' <= to_char(p_check_time AT TIME ZONE COALESCE(dr.schedule->>'timezone', 'UTC'), 'HH24:MI')
      AND dr.schedule->>'end_time' >= to_char(p_check_time AT TIME ZONE COALESCE(dr.schedule->>'timezone', 'UTC'), 'HH24:MI')
    )
    OR array_length(dr.schedule->'days_of_week', 1) = 0
    OR to_char(p_check_time, 'day') = ANY(
      ARRAY['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
      [array_position(dr.schedule->'days_of_week', to_char(p_check_time, 'day'))]
    )
  )
  ORDER BY dr.priority DESC;
END;
$$ LANGUAGE plpgsql;

-- Función para verificar conflicto de horarios
CREATE OR REPLACE FUNCTION check_schedule_conflict(
  p_device_id UUID,
  p_start_time TIMESTAMPTZ,
  p_end_time TIMESTAMPTZ
) RETURNS TABLE (
  has_conflict BOOLEAN,
  conflicting_event_id UUID,
  conflicting_event_title VARCHAR(200)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    EXISTS(
      SELECT 1 FROM family_calendar fc
      JOIN family_calendar_participants fcp ON fc.id = fcp.calendar_id
      WHERE fcp.child_device_id = p_device_id
      AND fc.status IN ('scheduled', 'in_progress')
      AND (
        (fc.start_time <= p_end_time AND fc.end_time >= p_start_time)
      )
    )::BOOLEAN as has_conflict,
    NULL::UUID as conflicting_event_id,
    NULL::VARCHAR as conflicting_event_title;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- POLICIES DE SEGURIDAD (RLS)
-- ============================================================================

-- Habilitar RLS en todas las tablas nuevas
ALTER TABLE child_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE special_modes ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_agreements ENABLE ROW LEVEL SECURITY;

-- Políticas para child_profiles
CREATE POLICY "Parents can view their children's profiles"
  ON child_profiles FOR SELECT
  USING (parent_user_id = auth.uid());

CREATE POLICY "Parents can update their children's profiles"
  ON child_profiles FOR UPDATE
  USING (parent_user_id = auth.uid());

CREATE POLICY "Parents can insert profiles for their children"
  ON child_profiles FOR INSERT
  WITH CHECK (parent_user_id = auth.uid());

-- Políticas para family_roles
CREATE POLICY "Family members can view their family roles"
  ON family_roles FOR SELECT
  USING (user_id = auth.uid() OR child_id IN (
    SELECT id FROM children WHERE parent_user_id = auth.uid()
  ));

CREATE POLICY "Parents can manage family roles"
  ON family_roles FOR ALL
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM family_roles 
      WHERE family_id = family_roles.family_id 
      AND user_id = auth.uid() 
      AND role IN ('parent_primary', 'parent_secondary')
    )
  );

-- Políticas para device_rules
CREATE POLICY "Parents can view rules for their devices"
  ON device_rules FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM child_devices cd
      JOIN child_profiles cp ON cd.child_id = cp.child_id
      WHERE cd.id = device_rules.child_device_id
      AND cp.parent_user_id = auth.uid()
    )
  );

CREATE POLICY "Parents can manage rules for their devices"
  ON device_rules FOR ALL
  USING (
    created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM child_devices cd
      JOIN child_profiles cp ON cd.child_id = cp.child_id
      WHERE cd.id = device_rules.child_device_id
      AND cp.parent_user_id = auth.uid()
    )
  );

-- Políticas para family_calendar
CREATE POLICY "Family members can view family calendar"
  ON family_calendar FOR SELECT
  USING (parent_user_id = auth.uid());

CREATE POLICY "Parents can manage family calendar"
  ON family_calendar FOR ALL
  USING (parent_user_id = auth.uid());

-- Políticas para school_integrations
CREATE POLICY "Parents can view their school integrations"
  ON school_integrations FOR SELECT
  USING (parent_user_id = auth.uid());

CREATE POLICY "Parents can manage school integrations"
  ON school_integrations FOR ALL
  USING (parent_user_id = auth.uid());

-- Políticas para school_events
CREATE POLICY "Family members can view synced school events"
  ON school_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM school_integrations si
      WHERE si.id = school_events.school_integration_id
      AND si.parent_user_id = auth.uid()
    )
  );

-- Políticas para special_modes
CREATE POLICY "Family members can view special modes"
  ON special_modes FOR SELECT
  USING (parent_user_id = auth.uid());

CREATE POLICY "Parents can manage special modes"
  ON special_modes FOR ALL
  USING (parent_user_id = auth.uid());

-- Políticas para family_agreements
CREATE POLICY "Family members can view family agreements"
  ON family_agreements FOR SELECT
  USING (parent_user_id = auth.uid());

CREATE POLICY "Parents can manage family agreements"
  ON family_agreements FOR ALL
  USING (parent_user_id = auth.uid());

-- ============================================================================
-- VISTAS ÚTILES
-- ============================================================================

-- Vista para ver reglas activas por dispositivo
CREATE OR REPLACE VIEW active_device_rules_view AS
SELECT 
  dr.id,
  dr.child_device_id,
  cd.device_name,
  dr.rule_type,
  dr.rule_config,
  dr.priority,
  dr.is_active,
  dr.created_at
FROM device_rules dr
JOIN child_devices cd ON dr.child_device_id = cd.id
WHERE dr.is_active = true AND dr.is_enforced = true
ORDER BY dr.priority DESC;

-- Vista para ver calendario familiar completo
CREATE OR REPLACE VIEW family_calendar_view AS
SELECT 
  fc.id,
  fc.family_id,
  fc.title,
  fc.description,
  fc.event_type,
  fc.start_time,
  fc.end_time,
  fc.is_all_day,
  fc.status,
  COALESCE(
    json_agg(
      json_build_object(
        'child_id', cp.child_id,
        'child_name', c.name,
        'avatar', cp.avatar_emoji
      )
    ) FILTER (WHERE cp.child_id IS NOT NULL),
    '[]'
  ) as participants
FROM family_calendar fc
LEFT JOIN family_calendar_participants fcp ON fc.id = fcp.calendar_id
LEFT JOIN child_profiles cp ON fcp.child_profile_id = cp.id
LEFT JOIN children c ON cp.child_id = c.id
GROUP BY fc.id, fc.family_id, fc.title, fc.description, fc.event_type, fc.start_time, fc.end_time, fc.is_all_day, fc.status;

COMMENT ON VIEW active_device_rules_view IS 'Vista de reglas activas por dispositivo';
COMMENT ON VIEW family_calendar_view IS 'Vista completa del calendario familiar con participantes';