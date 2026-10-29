-- 053_create_notifications_tables.sql
-- Crear tablas para el sistema de notificaciones

-- Tabla de notificaciones in-app
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  data JSONB DEFAULT '{}',
  priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  read BOOLEAN DEFAULT false,
  read_at TIMESTAMP WITH TIME ZONE,
  scheduled_for TIMESTAMP WITH TIME ZONE,
  sent_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  metadata JSONB DEFAULT '{}'
);

-- Tabla de preferencias de notificaciones
CREATE TABLE IF NOT EXISTS notification_preferences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  email_enabled BOOLEAN DEFAULT true,
  slack_enabled BOOLEAN DEFAULT false,
  sms_enabled BOOLEAN DEFAULT false,
  in_app_enabled BOOLEAN DEFAULT true,
  email VARCHAR(255),
  slack_webhook_url TEXT,
  phone_number VARCHAR(20),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
CREATE INDEX IF NOT EXISTS idx_notifications_priority ON notifications(priority);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_scheduled_for ON notifications(scheduled_for) WHERE scheduled_for IS NOT NULL;

-- Comentarios
COMMENT ON TABLE notifications IS 'Notificaciones in-app para usuarios';
COMMENT ON COLUMN notifications.type IS 'Tipo de notificación (payment, curfew, achievement, etc.)';
COMMENT ON COLUMN notifications.priority IS 'Prioridad de notificación (low, normal, high, urgent)';
COMMENT ON COLUMN notifications.scheduled_for IS 'Fecha programada para envío (si es null, se envía inmediatamente)';

COMMENT ON TABLE notification_preferences IS 'Preferencias de notificación por usuario';
COMMENT ON COLUMN notification_preferences.email_enabled IS 'Habilitar notificaciones por email';
COMMENT ON COLUMN notification_preferences.slack_enabled IS 'Habilitar notificaciones por Slack';
COMMENT ON COLUMN notification_preferences.sms_enabled IS 'Habilitar notificaciones por SMS';
COMMENT ON COLUMN notification_preferences.in_app_enabled IS 'Habilitar notificaciones in-app';
