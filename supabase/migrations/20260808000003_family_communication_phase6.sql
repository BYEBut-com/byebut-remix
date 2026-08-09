-- ============================================================================
-- FASE 6: COMUNICACIÓN Y COLABORACIÓN FAMILIAR - SCHEMA DE BASE DE DATOS
-- ============================================================================
-- Sistema de mensajería familiar en tiempo real
-- Chat entre padres e hijos
-- Sistema de acuerdos/contratos familiares
-- Notificaciones push avanzadas
-- Sistema de pedir permiso para excepciones
-- Integración con plataformas educativas
-- ============================================================================

-- ============================================================================
-- FAMILY_MESSAGES: Sistema de mensajería familiar en tiempo real
-- ============================================================================
CREATE TABLE IF NOT EXISTS family_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  conversation_id UUID NOT NULL,
  
  -- Información del mensaje
  sender_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_child_id UUID REFERENCES children(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  message_type VARCHAR(50) NOT NULL DEFAULT 'text' CHECK (message_type IN (
    'text',
    'image',
    'voice',
    'file',
    'location',
    'system',
    'reaction',
    'permission_request',
    'agreement'
  )),
  
  -- Adjuntos
  attachments JSONB DEFAULT '[]',
  
  -- Estado del mensaje
  is_edited BOOLEAN DEFAULT false,
  edited_at TIMESTAMPTZ,
  is_deleted BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ,
  
  -- Lecturas
  read_by JSONB DEFAULT '{}', -- { "user_id": timestamp }
  
  -- Respuestas
  reply_to_message_id UUID REFERENCES family_messages(id) ON DELETE SET NULL,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT sender_required CHECK (sender_user_id IS NOT NULL OR sender_child_id IS NOT NULL)
);

COMMENT ON TABLE family_messages IS 'Mensajes del sistema de chat familiar en tiempo real';
COMMENT ON COLUMN family_messages.message_type IS 'Tipo de mensaje: text, image, voice, file, location, system, reaction, permission_request, agreement';
COMMENT ON COLUMN family_messages.read_by IS 'Mapa de lecturas por usuario con timestamps';

-- Índices
CREATE INDEX IF NOT EXISTS idx_family_messages_conversation_id ON family_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_family_messages_sender_user_id ON family_messages(sender_user_id);
CREATE INDEX IF NOT EXISTS idx_family_messages_sender_child_id ON family_messages(sender_child_id);
CREATE INDEX IF NOT EXISTS idx_family_messages_created_at ON family_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_family_messages_reply_to_message_id ON family_messages(reply_to_message_id);

-- Trigger para updated_at
CREATE TRIGGER update_family_messages_updated_at
  BEFORE UPDATE ON family_messages
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FAMILY_CONVERSATIONS: Conversaciones familiares
-- ============================================================================
CREATE TABLE IF NOT EXISTS family_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  
  -- Información de la conversación
  conversation_name VARCHAR(200),
  conversation_type VARCHAR(50) NOT NULL DEFAULT 'group' CHECK (conversation_type IN (
    'one_to_one',
    'group',
    'family',
    'parent_child',
    'system'
  )),
  
  -- Participantes
  participant_user_ids UUID[] DEFAULT '{}',
  participant_child_ids UUID[] DEFAULT '{}',
  
  -- Configuración
  is_muted BOOLEAN DEFAULT false,
  muted_until TIMESTAMPTZ,
  is_pinned BOOLEAN DEFAULT false,
  is_archived BOOLEAN DEFAULT false,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  last_message_at TIMESTAMPTZ,
  last_message_preview TEXT
);

COMMENT ON TABLE family_conversations IS 'Conversaciones familiares entre miembros';
COMMENT ON COLUMN family_conversations.conversation_type IS 'Tipo: one_to_one, group, family, parent_child, system';

-- Índices
CREATE INDEX IF NOT EXISTS idx_family_conversations_family_id ON family_conversations(family_id);
CREATE INDEX IF NOT EXISTS idx_family_conversations_conversation_type ON family_conversations(conversation_type);
CREATE INDEX IF NOT EXISTS idx_family_conversations_last_message_at ON family_conversations(last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_family_conversations_is_pinned ON family_conversations(is_pinned);

-- Trigger para updated_at
CREATE TRIGGER update_family_conversations_updated_at
  BEFORE UPDATE ON family_conversations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- PERMISSION_REQUESTS: Sistema de pedir permiso para excepciones
-- ============================================================================
CREATE TABLE IF NOT EXISTS permission_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  
  -- Solicitante
  requesting_child_id UUID REFERENCES children(id) ON DELETE CASCADE,
  requesting_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Tipo de solicitud
  request_type VARCHAR(50) NOT NULL CHECK (request_type IN (
    'extra_screen_time',
    'curfew_extension',
    'app_access',
    'website_access',
    'bypass_mode',
    'custom_exception'
  )),
  
  -- Detalles de la solicitud
  request_details JSONB NOT NULL DEFAULT '{}',
  
  -- Justificación
  reason TEXT,
  
  -- Duración propuesta
  requested_duration_minutes INTEGER,
  proposed_start_time TIMESTAMPTZ,
  proposed_end_time TIMESTAMPTZ,
  
  -- Estado
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN (
    'pending',
    'approved',
    'denied',
    'cancelled',
    'expired'
  )),
  
  -- Respuesta
  responded_by UUID REFERENCES auth.users(id),
  responded_at TIMESTAMPTZ,
  response_reason TEXT,
  approved_duration_minutes INTEGER,
  
  -- Expiración automática
  expires_at TIMESTAMPTZ,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE permission_requests IS 'Solicitudes de permiso para excepciones de reglas';
COMMENT ON COLUMN permission_requests.request_type IS 'Tipo: extra_screen_time, curfew_extension, app_access, website_access, bypass_mode, custom_exception';

-- Índices
CREATE INDEX IF NOT EXISTS idx_permission_requests_family_id ON permission_requests(family_id);
CREATE INDEX IF NOT EXISTS idx_permission_requests_requesting_child_id ON permission_requests(requesting_child_id);
CREATE INDEX IF NOT EXISTS idx_permission_requests_status ON permission_requests(status);
CREATE INDEX IF NOT EXISTS idx_permission_requests_created_at ON permission_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_permission_requests_expires_at ON permission_requests(expires_at);

-- Trigger para updated_at
CREATE TRIGGER update_permission_requests_updated_at
  BEFORE UPDATE ON permission_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FAMILY_AGREEMENTS (Ya existe en FASE 5, extendemos con más funcionalidad)
-- ============================================================================
-- Añadir columnas adicionales para comunicación
ALTER TABLE family_agreements 
  ADD COLUMN IF NOT EXISTS communication_channel_id UUID REFERENCES family_conversations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS negotiation_messages JSONB DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS last_negotiation_at TIMESTAMPTZ;

COMMENT ON COLUMN family_agreements.communication_channel_id IS 'Canal de comunicación asociado al acuerdo';
COMMENT ON COLUMN family_agreements.negotiation_messages IS 'Historial de mensajes de negociación';

-- ============================================================================
-- PUSH_NOTIFICATIONS: Notificaciones push avanzadas
-- ============================================================================
CREATE TABLE IF NOT EXISTS push_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  
  -- Destinatarios
  recipient_user_ids UUID[] DEFAULT '{}',
  recipient_child_ids UUID[] DEFAULT '{}',
  
  -- Contenido
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  notification_type VARCHAR(50) NOT NULL CHECK (notification_type IN (
    'message',
    'permission_request',
    'agreement',
    'alert',
    'reminder',
    'achievement',
    'system',
    'emergency'
  )),
  
  -- Datos adicionales
  data JSONB DEFAULT '{}',
  
  -- Prioridad
  priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  
  -- Estado de envío
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN (
    'pending',
    'sent',
    'delivered',
    'read',
    'failed'
  )),
  
  -- Intentos de envío
  retry_count INTEGER DEFAULT 0,
  last_retry_at TIMESTAMPTZ,
  
  -- Programación
  scheduled_for TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  
  -- Expiración
  expires_at TIMESTAMPTZ,
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE push_notifications IS 'Notificaciones push avanzadas para dispositivos móviles';
COMMENT ON COLUMN push_notifications.notification_type IS 'Tipo: message, permission_request, agreement, alert, reminder, achievement, system, emergency';

-- Índices
CREATE INDEX IF NOT EXISTS idx_push_notifications_family_id ON push_notifications(family_id);
CREATE INDEX IF NOT EXISTS idx_push_notifications_status ON push_notifications(status);
CREATE INDEX IF NOT EXISTS idx_push_notifications_priority ON push_notifications(priority);
CREATE INDEX IF NOT EXISTS idx_push_notifications_scheduled_for ON push_notifications(scheduled_for);
CREATE INDEX IF NOT EXISTS idx_push_notifications_recipient_user_ids ON push_notifications USING GIN(recipient_user_ids);

-- Trigger para updated_at
CREATE TRIGGER update_push_notifications_updated_at
  BEFORE UPDATE ON push_notifications
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- EDUCATIONAL_PLATFORM_INTEGRATIONS: Integración con plataformas educativas
-- ============================================================================
CREATE TABLE IF NOT EXISTS educational_platform_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Información de la plataforma
  platform_name VARCHAR(200) NOT NULL,
  platform_type VARCHAR(50) NOT NULL CHECK (platform_type IN (
    'google_classroom',
    'microsoft_teams',
    'canvas',
    'schoology',
    'powerschool',
    'blackboard',
    'moodle',
    'see_saw',
    'classdojo',
    'other'
  )),
  
  -- Credenciales (encriptadas)
  api_key_encrypted TEXT,
  api_secret_encrypted TEXT,
  oauth_token_encrypted TEXT,
  refresh_token_encrypted TEXT,
  
  -- Configuración de sincronización
  sync_config JSONB DEFAULT '{
    "auto_sync": true,
    "sync_frequency_hours": 24,
    "sync_assignments": true,
    "sync_grades": true,
    "sync_attendance": true,
    "sync_calendar": true,
    "create_parent_notifications": true
  }',
  
  -- Estado de integración
  is_active BOOLEAN DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  sync_status VARCHAR(20) DEFAULT 'pending' CHECK (sync_status IN ('pending', 'active', 'error', 'disabled', 'reauth_required')),
  last_error TEXT,
  
  -- Conexión con perfiles de hijos
  linked_child_profiles JSONB DEFAULT '{}', -- { "platform_student_id": "child_profile_id" }
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE educational_platform_integrations IS 'Integraciones con plataformas educativas externas';
COMMENT ON COLUMN educational_platform_integrations.platform_type IS 'Tipo de plataforma educativa';

-- Índices
CREATE INDEX IF NOT EXISTS idx_educational_platform_integrations_family_id ON educational_platform_integrations(family_id);
CREATE INDEX IF NOT EXISTS idx_educational_platform_integrations_parent_user_id ON educational_platform_integrations(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_educational_platform_integrations_platform_type ON educational_platform_integrations(platform_type);
CREATE INDEX IF NOT EXISTS idx_educational_platform_integrations_is_active ON educational_platform_integrations(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_educational_platform_integrations_updated_at
  BEFORE UPDATE ON educational_platform_integrations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- EDUCATIONAL_DATA: Datos sincronizados desde plataformas educativas
-- ============================================================================
CREATE TABLE IF NOT EXISTS educational_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_integration_id UUID NOT NULL REFERENCES educational_platform_integrations(id) ON DELETE CASCADE,
  child_profile_id UUID REFERENCES child_profiles(id) ON DELETE SET NULL,
  
  -- Tipo de dato educativo
  data_type VARCHAR(50) NOT NULL CHECK (data_type IN (
    'assignment',
    'grade',
    'attendance',
    'announcement',
    'event',
    'resource',
    'feedback'
  )),
  
  -- Datos externos
  external_id VARCHAR(255) NOT NULL,
  external_url TEXT,
  
  -- Información del dato
  title VARCHAR(500) NOT NULL,
  description TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  
  -- Fechas
  due_date TIMESTAMPTZ,
  completed_date TIMESTAMPTZ,
  grade_date TIMESTAMPTZ,
  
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

COMMENT ON TABLE educational_data IS 'Datos educativos sincronizados desde plataformas externas';
COMMENT ON COLUMN educational_data.data_type IS 'Tipo: assignment, grade, attendance, announcement, event, resource, feedback';

-- Índices
CREATE INDEX IF NOT EXISTS idx_educational_data_platform_integration_id ON educational_data(platform_integration_id);
CREATE INDEX IF NOT EXISTS idx_educational_data_child_profile_id ON educational_data(child_profile_id);
CREATE INDEX IF NOT EXISTS idx_educational_data_data_type ON educational_data(data_type);
CREATE INDEX IF NOT EXISTS idx_educational_data_external_id ON educational_data(external_id);
CREATE INDEX IF NOT EXISTS idx_educational_data_due_date ON educational_data(due_date);

-- Trigger para updated_at
CREATE TRIGGER update_educational_data_updated_at
  BEFORE UPDATE ON educational_data
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FAMILY_ANNOUNCEMENTS: Anuncios familiares
-- ============================================================================
CREATE TABLE IF NOT EXISTS family_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Contenido
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  announcement_type VARCHAR(50) NOT NULL CHECK (announcement_type IN (
    'general',
    'rule_change',
    'schedule_change',
    'achievement',
    'reminder',
    'urgent'
  )),
  
  -- Visualización
  is_pinned BOOLEAN DEFAULT false,
  pinned_until TIMESTAMPTZ,
  is_broadcast BOOLEAN DEFAULT false,
  
  -- Audiencia
  target_user_ids UUID[] DEFAULT '{}',
  target_child_ids UUID[] DEFAULT '{}',
  
  -- Estado
  is_active BOOLEAN DEFAULT true,
  dismiss_by_user_ids UUID[] DEFAULT '{}',
  
  -- Metadatos
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

COMMENT ON TABLE family_announcements IS 'Anuncios importantes para toda la familia';

-- Índices
CREATE INDEX IF NOT EXISTS idx_family_announcements_family_id ON family_announcements(family_id);
CREATE INDEX IF NOT EXISTS idx_family_announcements_announcement_type ON family_announcements(announcement_type);
CREATE INDEX IF NOT EXISTS idx_family_announcements_is_pinned ON family_announcements(is_pinned);
CREATE INDEX IF NOT EXISTS idx_family_announcements_is_active ON family_announcements(is_active);

-- Trigger para updated_at
CREATE TRIGGER update_family_announcements_updated_at
  BEFORE UPDATE ON family_announcements
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FUNCTIONS Y TRIGGERS ADICIONALES
-- ============================================================================

-- Función para marcar mensajes como leídos
CREATE OR REPLACE FUNCTION mark_messages_as_read(
  p_conversation_id UUID,
  p_user_id UUID,
  p_child_id UUID DEFAULT NULL
) RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE family_messages
  SET read_by = COALESCE(read_by, '{}'::jsonb) || jsonb_build_object(
    COALESCE(p_user_id::text, p_child_id::text),
    NOW()
  )
  WHERE conversation_id = p_conversation_id
  AND NOT (
    (p_user_id IS NOT NULL AND read_by ? p_user_id::text)
    OR (p_child_id IS NOT NULL AND read_by ? p_child_id::text)
  );
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- Función para crear una solicitud de permiso
CREATE OR REPLACE FUNCTION create_permission_request(
  p_family_id UUID,
  p_requesting_child_id UUID,
  p_request_type VARCHAR(50),
  p_request_details JSONB,
  p_reason TEXT,
  p_requested_duration_minutes INTEGER,
  p_proposed_start_time TIMESTAMPTZ,
  p_proposed_end_time TIMESTAMPTZ,
  p_expires_at TIMESTAMPTZ
) RETURNS UUID AS $$
DECLARE
  v_request_id UUID;
BEGIN
  INSERT INTO permission_requests (
    family_id,
    requesting_child_id,
    request_type,
    request_details,
    reason,
    requested_duration_minutes,
    proposed_start_time,
    proposed_end_time,
    expires_at,
    status
  ) VALUES (
    p_family_id,
    p_requesting_child_id,
    p_request_type,
    p_request_details,
    p_reason,
    p_requested_duration_minutes,
    p_proposed_start_time,
    p_proposed_end_time,
    p_expires_at,
    'pending'
  )
  RETURNING id INTO v_request_id;
  
  RETURN v_request_id;
END;
$$ LANGUAGE plpgsql;

-- Función para obtener conversaciones no leídas
CREATE OR REPLACE FUNCTION get_unread_conversations(
  p_user_id UUID,
  p_child_id UUID DEFAULT NULL
) RETURNS TABLE (
  conversation_id UUID,
  unread_count INTEGER,
  last_message_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    fc.id,
    COUNT(fm.id) FILTER (
      WHERE NOT (
        (p_user_id IS NOT NULL AND fm.read_by ? p_user_id::text)
        OR (p_child_id IS NOT NULL AND fm.read_by ? p_child_id::text)
      )
    ),
    fc.last_message_at
  FROM family_conversations fc
  JOIN family_messages fm ON fm.conversation_id = fc.id
  WHERE (
    p_user_id = ANY(fc.participant_user_ids)
    OR p_child_id = ANY(fc.participant_child_ids)
  )
  GROUP BY fc.id, fc.last_message_at
  HAVING COUNT(fm.id) FILTER (
    WHERE NOT (
      (p_user_id IS NOT NULL AND fm.read_by ? p_user_id::text)
      OR (p_child_id IS NOT NULL AND fm.read_by ? p_child_id::text)
    )
  ) > 0;
END;
$$ LANGUAGE plpgsql;

-- Función para expirar solicitudes de permiso pendientes
CREATE OR REPLACE FUNCTION expire_pending_permission_requests() RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE permission_requests
  SET status = 'expired',
      updated_at = NOW()
  WHERE status = 'pending'
  AND expires_at IS NOT NULL
  AND expires_at < NOW();
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- POLICIES DE SEGURIDAD (RLS)
-- ============================================================================

-- Habilitar RLS en todas las tablas nuevas
ALTER TABLE family_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE permission_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE educational_platform_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE educational_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_announcements ENABLE ROW LEVEL SECURITY;

-- Políticas para family_messages
CREATE POLICY "Family members can view their conversation messages"
  ON family_messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM family_conversations fc
      WHERE fc.id = family_messages.conversation_id
      AND fc.family_id IN (
        SELECT family_id FROM family_roles WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Family members can send messages"
  ON family_messages FOR INSERT
  WITH CHECK (
    sender_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM family_conversations fc
      WHERE fc.id = family_messages.conversation_id
      AND fc.family_id IN (
        SELECT family_id FROM family_roles WHERE user_id = auth.uid()
      )
    )
  );

-- Políticas para family_conversations
CREATE POLICY "Family members can view their conversations"
  ON family_conversations FOR SELECT
  USING (
    family_id IN (
      SELECT family_id FROM family_roles WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Family members can create conversations"
  ON family_conversations FOR INSERT
  WITH CHECK (
    family_id IN (
      SELECT family_id FROM family_roles WHERE user_id = auth.uid()
    )
  );

-- Políticas para permission_requests
CREATE POLICY "Family members can view permission requests"
  ON permission_requests FOR SELECT
  USING (
    family_id IN (
      SELECT family_id FROM family_roles WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Children can create permission requests"
  ON permission_requests FOR INSERT
  WITH CHECK (
    requesting_child_id IN (
      SELECT id FROM children WHERE parent_user_id = auth.uid()
    )
  );

CREATE POLICY "Parents can respond to permission requests"
  ON permission_requests FOR UPDATE
  USING (
    responded_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM family_roles 
      WHERE family_id = permission_requests.family_id 
      AND user_id = auth.uid() 
      AND role IN ('parent_primary', 'parent_secondary')
    )
  );

-- Políticas para push_notifications
CREATE POLICY "Users can view their notifications"
  ON push_notifications FOR SELECT
  USING (
    auth.uid() = ANY(recipient_user_ids)
  );

CREATE POLICY "System can create notifications"
  ON push_notifications FOR INSERT
  WITH CHECK (true);

-- Políticas para educational_platform_integrations
CREATE POLICY "Parents can view their educational integrations"
  ON educational_platform_integrations FOR SELECT
  USING (parent_user_id = auth.uid());

CREATE POLICY "Parents can manage educational integrations"
  ON educational_platform_integrations FOR ALL
  USING (parent_user_id = auth.uid());

-- Políticas para educational_data
CREATE POLICY "Family members can view educational data"
  ON educational_data FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM educational_platform_integrations epi
      WHERE epi.id = educational_data.platform_integration_id
      AND epi.parent_user_id = auth.uid()
    )
  );

-- Políticas para family_announcements
CREATE POLICY "Family members can view announcements"
  ON family_announcements FOR SELECT
  USING (
    family_id IN (
      SELECT family_id FROM family_roles WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Parents can create announcements"
  ON family_announcements FOR INSERT
  WITH CHECK (
    created_by = auth.uid()
    AND family_id IN (
      SELECT family_id FROM family_roles WHERE user_id = auth.uid()
    )
  );

-- ============================================================================
-- VISTAS ÚTILES
-- ============================================================================

-- Vista para ver conversaciones con no leídos
CREATE OR REPLACE VIEW conversations_with_unread_view AS
SELECT 
  fc.id,
  fc.family_id,
  fc.conversation_name,
  fc.conversation_type,
  fc.last_message_at,
  fc.last_message_preview,
  fc.is_pinned,
  COUNT(fm.id) FILTER (WHERE fm.read_by::text = '{}'::text) as unread_count
FROM family_conversations fc
LEFT JOIN family_messages fm ON fm.conversation_id = fc.id
GROUP BY fc.id
ORDER BY fc.last_message_at DESC;

-- Vista para ver solicitudes de permiso pendientes
CREATE OR REPLACE VIEW pending_permission_requests_view AS
SELECT 
  pr.id,
  pr.family_id,
  pr.requesting_child_id,
  c.name as child_name,
  pr.request_type,
  pr.reason,
  pr.requested_duration_minutes,
  pr.proposed_start_time,
  pr.proposed_end_time,
  pr.status,
  pr.created_at,
  pr.expires_at
FROM permission_requests pr
LEFT JOIN children c ON c.id = pr.requesting_child_id
WHERE pr.status = 'pending'
ORDER BY pr.created_at DESC;

COMMENT ON VIEW conversations_with_unread_view IS 'Vista de conversaciones con conteo de mensajes no leídos';
COMMENT ON VIEW pending_permission_requests_view IS 'Vista de solicitudes de permiso pendientes';