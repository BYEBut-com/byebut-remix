-- ByBotBot Tables - Agente Autónomo con Predictores Integrados
-- Migration: 20260930000001
-- Description: Tablas para ByBotBot - tareas, predicciones, schedules y conectores

-- Tabla de tareas de ByBotBot
CREATE TABLE IF NOT EXISTS bybotbot_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  task_type VARCHAR(100) NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled', 'awaiting_approval')),
  priority INTEGER DEFAULT 5 CHECK (priority BETWEEN 1 AND 10),
  scheduled_at TIMESTAMP WITH TIME ZONE,
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  config JSONB DEFAULT '{}'::jsonb,
  result JSONB,
  error_message TEXT,
  prediction_id UUID REFERENCES bybotbot_predictions(id) ON DELETE SET NULL,
  requires_approval BOOLEAN DEFAULT false,
  approved BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de predicciones de ByBotBot
CREATE TABLE IF NOT EXISTS bybotbot_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID REFERENCES bybotbot_tasks(id) ON DELETE CASCADE,
  prediction_type VARCHAR(100) NOT NULL,
  confidence DECIMAL(5,2) CHECK (confidence BETWEEN 0 AND 100),
  predicted_impact DECIMAL(5,2) CHECK (predicted_impact BETWEEN 0 AND 100),
  predicted_risk DECIMAL(5,2) CHECK (predicted_risk BETWEEN 0 AND 100),
  reasoning TEXT,
  suggested_actions JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de schedules (tareas recurrentes)
CREATE TABLE IF NOT EXISTS bybotbot_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  cron_expression TEXT NOT NULL,
  task_config JSONB NOT NULL,
  enabled BOOLEAN DEFAULT true,
  last_run_at TIMESTAMP WITH TIME ZONE,
  next_run_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de conectores de servicios externos
CREATE TABLE IF NOT EXISTS bybotbot_connectors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_type VARCHAR(50) NOT NULL CHECK (connector_type IN ('github', 'notion', 'gmail', 'twitter', 'slack')),
  config JSONB NOT NULL,
  enabled BOOLEAN DEFAULT true,
  last_verified_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para optimización
CREATE INDEX IF NOT EXISTS idx_bybotbot_tasks_user_id ON bybotbot_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_bybotbot_tasks_status ON bybotbot_tasks(status);
CREATE INDEX IF NOT EXISTS idx_bybotbot_tasks_priority ON bybotbot_tasks(priority);
CREATE INDEX IF NOT EXISTS idx_bybotbot_tasks_scheduled_at ON bybotbot_tasks(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_bybotbot_tasks_created_at ON bybotbot_tasks(created_at);

CREATE INDEX IF NOT EXISTS idx_bybotbot_predictions_task_id ON bybotbot_predictions(task_id);
CREATE INDEX IF NOT EXISTS idx_bybotbot_predictions_type ON bybotbot_predictions(prediction_type);

CREATE INDEX IF NOT EXISTS idx_bybotbot_schedules_user_id ON bybotbot_schedules(user_id);
CREATE INDEX IF NOT EXISTS idx_bybotbot_schedules_enabled ON bybotbot_schedules(enabled);
CREATE INDEX IF NOT EXISTS idx_bybotbot_schedules_next_run ON bybotbot_schedules(next_run_at);

CREATE INDEX IF NOT EXISTS idx_bybotbot_connectors_user_id ON bybotbot_connectors(user_id);
CREATE INDEX IF NOT EXISTS idx_bybotbot_connectors_type ON bybotbot_connectors(connector_type);
CREATE INDEX IF NOT EXISTS idx_bybotbot_connectors_enabled ON bybotbot_connectors(enabled);

-- RLS Policies (Row Level Security)
ALTER TABLE bybotbot_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE bybotbot_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bybotbot_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE bybotbot_connectors ENABLE ROW LEVEL SECURITY;

-- Policy: Usuarios solo pueden ver sus propias tareas
CREATE POLICY "Users can view own tasks"
  ON bybotbot_tasks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own tasks"
  ON bybotbot_tasks FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own tasks"
  ON bybotbot_tasks FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own tasks"
  ON bybotbot_tasks FOR DELETE
  USING (auth.uid() = user_id);

-- Policy: Usuarios pueden ver predicciones de sus tareas
CREATE POLICY "Users can view predictions of own tasks"
  ON bybotbot_predictions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM bybotbot_tasks
      WHERE bybotbot_tasks.id = bybotbot_predictions.task_id
      AND bybotbot_tasks.user_id = auth.uid()
    )
  );

-- Policy: Usuarios solo pueden ver sus propios schedules
CREATE POLICY "Users can view own schedules"
  ON bybotbot_schedules FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own schedules"
  ON bybotbot_schedules FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own schedules"
  ON bybotbot_schedules FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own schedules"
  ON bybotbot_schedules FOR DELETE
  USING (auth.uid() = user_id);

-- Policy: Usuarios solo pueden ver sus propios conectores
CREATE POLICY "Users can view own connectors"
  ON bybotbot_connectors FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own connectors"
  ON bybotbot_connectors FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own connectors"
  ON bybotbot_connectors FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own connectors"
  ON bybotbot_connectors FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger para actualizar updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_bybotbot_tasks_updated_at
  BEFORE UPDATE ON bybotbot_tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_bybotbot_schedules_updated_at
  BEFORE UPDATE ON bybotbot_schedules
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_bybotbot_connectors_updated_at
  BEFORE UPDATE ON bybotbot_connectors
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
