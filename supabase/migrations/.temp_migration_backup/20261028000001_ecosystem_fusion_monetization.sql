-- Ecosystem Fusion Engine - Fase 5: Sistema de Monetización con Dynamic Pricing
-- Fecha: 2026-10-28
-- Descripción: Implementación de tablas y funciones para monetización basada en datos reales

-- Habilitar extensión UUID si no está habilitada
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- TABLAS
-- ============================================================================

-- Tabla de integraciones empresariales
CREATE TABLE ecosystem_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  integration_type TEXT NOT NULL CHECK (integration_type IN ('api', 'webhook', 'sdk', 'custom', 'enterprise')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'terminated')),
  setup_fee_usd DECIMAL(10,2) NOT NULL CHECK (setup_fee_usd >= 0),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'quarterly', 'annual')),
  license_fee_usd DECIMAL(10,2) NOT NULL CHECK (license_fee_usd >= 0),
  max_users INTEGER CHECK (max_users > 0),
  max_api_calls_per_month INTEGER CHECK (max_api_calls_per_month > 0),
  carbon_credits_share_percentage DECIMAL(5,2) CHECK (carbon_credits_share_percentage >= 0 AND carbon_credits_share_percentage <= 100),
  pricing_model TEXT NOT NULL CHECK (pricing_model IN ('fixed', 'tiered', 'usage_based', 'dynamic')),
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de eventos de uso
CREATE TABLE ecosystem_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID REFERENCES ecosystem_integrations(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('api_call', 'webhook_trigger', 'sdk_invocation', 'data_sync', 'analytics', 'custom')),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de facturas
CREATE TABLE ecosystem_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID REFERENCES ecosystem_integrations(id) ON DELETE CASCADE,
  invoice_number TEXT UNIQUE NOT NULL,
  amount_usd DECIMAL(10,2) NOT NULL CHECK (amount_usd >= 0),
  breakdown JSONB DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'paid', 'overdue', 'cancelled')),
  due_date TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de pricing history para dynamic pricing
CREATE TABLE ecosystem_pricing_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action_type TEXT CHECK (action_type IN ('buy', 'sell', 'stake', 'unstake', 'mint', 'burn', 'transfer')),
  bye_price_usd DECIMAL(10,6) NOT NULL CHECK (bye_price_usd > 0),
  demand_factor DECIMAL(5,2) CHECK (demand_factor >= 0 AND demand_factor <= 100),
  time_of_day TEXT CHECK (time_of_day IN ('morning', 'afternoon', 'evening', 'night')),
  day_of_week TEXT CHECK (day_of_week IN ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- ÍNDICES
-- ============================================================================

-- Índices para ecosystem_integrations
CREATE INDEX idx_ecosystem_integrations_org_id ON ecosystem_integrations(organization_id);
CREATE INDEX idx_ecosystem_integrations_status ON ecosystem_integrations(status);
CREATE INDEX idx_ecosystem_integrations_type ON ecosystem_integrations(integration_type);
CREATE INDEX idx_ecosystem_integrations_pricing_model ON ecosystem_integrations(pricing_model);
CREATE INDEX idx_ecosystem_integrations_created_at ON ecosystem_integrations(created_at);

-- Índices para ecosystem_usage_events
CREATE INDEX idx_ecosystem_usage_events_integration_id ON ecosystem_usage_events(integration_id);
CREATE INDEX idx_ecosystem_usage_events_event_type ON ecosystem_usage_events(event_type);
CREATE INDEX idx_ecosystem_usage_events_user_id ON ecosystem_usage_events(user_id);
CREATE INDEX idx_ecosystem_usage_events_processed_at ON ecosystem_usage_events(processed_at);

-- Índices para ecosystem_invoices
CREATE INDEX idx_ecosystem_invoices_integration_id ON ecosystem_invoices(integration_id);
CREATE INDEX idx_ecosystem_invoices_status ON ecosystem_invoices(status);
CREATE INDEX idx_ecosystem_invoices_due_date ON ecosystem_invoices(due_date);
CREATE INDEX idx_ecosystem_invoices_created_at ON ecosystem_invoices(created_at);

-- Índices para ecosystem_pricing_history
CREATE INDEX idx_ecosystem_pricing_history_user_id ON ecosystem_pricing_history(user_id);
CREATE INDEX idx_ecosystem_pricing_history_action_type ON ecosystem_pricing_history(action_type);
CREATE INDEX idx_ecosystem_pricing_history_created_at ON ecosystem_pricing_history(created_at);
CREATE INDEX idx_ecosystem_pricing_history_time_of_day ON ecosystem_pricing_history(time_of_day);
CREATE INDEX idx_ecosystem_pricing_history_day_of_week ON ecosystem_pricing_history(day_of_week);

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger para actualizar updated_at en ecosystem_integrations
CREATE OR REPLACE FUNCTION update_ecosystem_integrations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_ecosystem_integrations_updated_at
  BEFORE UPDATE ON ecosystem_integrations
  FOR EACH ROW
  EXECUTE FUNCTION update_ecosystem_integrations_updated_at();

-- ============================================================================
-- FUNCIONES
-- ============================================================================

-- Función: create_ecosystem_integration()
-- Crea una nueva integración empresarial
CREATE OR REPLACE FUNCTION create_ecosystem_integration(
  p_organization_id UUID,
  p_integration_type TEXT,
  p_setup_fee_usd DECIMAL,
  p_billing_cycle TEXT,
  p_license_fee_usd DECIMAL,
  p_max_users INTEGER DEFAULT NULL,
  p_max_api_calls_per_month INTEGER DEFAULT NULL,
  p_carbon_credits_share_percentage DECIMAL DEFAULT 0,
  p_pricing_model TEXT DEFAULT 'fixed'
)
RETURNS UUID AS $$
DECLARE
  v_integration_id UUID;
BEGIN
  INSERT INTO ecosystem_integrations (
    organization_id,
    integration_type,
    status,
    setup_fee_usd,
    billing_cycle,
    license_fee_usd,
    max_users,
    max_api_calls_per_month,
    carbon_credits_share_percentage,
    pricing_model,
    started_at
  ) VALUES (
    p_organization_id,
    p_integration_type,
    'pending',
    p_setup_fee_usd,
    p_billing_cycle,
    p_license_fee_usd,
    p_max_users,
    p_max_api_calls_per_month,
    p_carbon_credits_share_percentage,
    p_pricing_model,
    NOW()
  )
  RETURNING id INTO v_integration_id;

  RETURN v_integration_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Función: record_ecosystem_usage()
-- Registra un evento de uso de una integración
CREATE OR REPLACE FUNCTION record_ecosystem_usage(
  p_integration_id UUID,
  p_event_type TEXT,
  p_user_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID AS $$
DECLARE
  v_event_id UUID;
BEGIN
  INSERT INTO ecosystem_usage_events (
    integration_id,
    event_type,
    user_id,
    metadata
  ) VALUES (
    p_integration_id,
    p_event_type,
    p_user_id,
    p_metadata
  )
  RETURNING id INTO v_event_id;

  RETURN v_event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Función: generate_ecosystem_invoice()
-- Genera una factura para una integración basada en uso
CREATE OR REPLACE FUNCTION generate_ecosystem_invoice(
  p_integration_id UUID,
  p_amount_usd DECIMAL,
  p_breakdown JSONB DEFAULT '{}'::jsonb,
  p_due_days INTEGER DEFAULT 30
)
RETURNS UUID AS $$
DECLARE
  v_invoice_id UUID;
  v_invoice_number TEXT;
  v_current_date DATE := CURRENT_DATE;
BEGIN
  -- Generar número de factura único
  v_invoice_number := 'INV-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || 
                      LPAD((COUNT(*) + 1)::TEXT, 6, '0')
                      FROM ecosystem_invoices 
                      WHERE created_at >= DATE_TRUNC('year', NOW());

  INSERT INTO ecosystem_invoices (
    integration_id,
    invoice_number,
    amount_usd,
    breakdown,
    status,
    due_date
  ) VALUES (
    p_integration_id,
    v_invoice_number,
    p_amount_usd,
    p_breakdown,
    'pending',
    v_current_date + (p_due_days || ' days')::INTERVAL
  )
  RETURNING id INTO v_invoice_id;

  RETURN v_invoice_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Función: get_integration_stats()
-- Obtiene estadísticas de uso de una integración
CREATE OR REPLACE FUNCTION get_integration_stats(
  p_integration_id UUID,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  total_events BIGINT,
  events_by_type JSONB,
  unique_users BIGINT,
  api_calls BIGINT,
  webhook_triggers BIGINT,
  avg_daily_events DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total_events,
    COALESCE(
      (
        SELECT jsonb_object_agg(event_type, count)
        FROM (
          SELECT event_type, COUNT(*) as count
          FROM ecosystem_usage_events
          WHERE integration_id = p_integration_id
            AND (p_start_date IS NULL OR processed_at >= p_start_date)
            AND (p_end_date IS NULL OR processed_at <= p_end_date)
          GROUP BY event_type
        ) sub
      ),
      '{}'::jsonb
    ) as events_by_type,
    COUNT(DISTINCT user_id)::BIGINT as unique_users,
    COUNT(*) FILTER (WHERE event_type = 'api_call')::BIGINT as api_calls,
    COUNT(*) FILTER (WHERE event_type = 'webhook_trigger')::BIGINT as webhook_triggers,
    CASE 
      WHEN COUNT(*) > 0 THEN 
        COUNT(*)::DECIMAL / GREATEST(EXTRACT(DAY FROM (COALESCE(p_end_date, NOW()) - COALESCE(p_start_date, NOW()))), 1)
      ELSE 0 
    END as avg_daily_events
  FROM ecosystem_usage_events
  WHERE integration_id = p_integration_id
    AND (p_start_date IS NULL OR processed_at >= p_start_date)
    AND (p_end_date IS NULL OR processed_at <= p_end_date);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Función: calculate_dynamic_price()
-- Calcula el precio dinámico del token $BYE basado en factores de demanda
CREATE OR REPLACE FUNCTION calculate_dynamic_price(
  p_base_price_usd DECIMAL,
  p_demand_factor DECIMAL DEFAULT 50,
  p_time_of_day TEXT DEFAULT NULL,
  p_day_of_week TEXT DEFAULT NULL
)
RETURNS DECIMAL AS $$
DECLARE
  v_time_multiplier DECIMAL := 1.0;
  v_day_multiplier DECIMAL := 1.0;
  v_demand_multiplier DECIMAL := 1.0;
  v_final_price DECIMAL;
  v_current_hour INTEGER := EXTRACT(HOUR FROM NOW());
  v_current_day TEXT := LOWER(TO_CHAR(NOW(), 'Day'));
BEGIN
  -- Determinar hora del día si no se proporciona
  IF p_time_of_day IS NULL THEN
    IF v_current_hour >= 6 AND v_current_hour < 12 THEN
      v_time_of_day := 'morning';
    ELSIF v_current_hour >= 12 AND v_current_hour < 18 THEN
      v_time_of_day := 'afternoon';
    ELSIF v_current_hour >= 18 AND v_current_hour < 24 THEN
      v_time_of_day := 'evening';
    ELSE
      v_time_of_day := 'night';
    END IF;
  ELSE
    v_time_of_day := p_time_of_day;
  END IF;

  -- Determinar día de la semana si no se proporciona
  IF p_day_of_week IS NULL THEN
    v_day_of_week := v_current_day;
  ELSE
    v_day_of_week := p_day_of_week;
  END IF;

  -- Multiplicador de tiempo del día
  CASE v_time_of_day
    WHEN 'morning' THEN v_time_multiplier := 1.05;
    WHEN 'afternoon' THEN v_time_multiplier := 1.10;
    WHEN 'evening' THEN v_time_multiplier := 1.15;
    WHEN 'night' THEN v_time_multiplier := 0.95;
    ELSE v_time_multiplier := 1.0;
  END CASE;

  -- Multiplicador de día de la semana
  CASE v_day_of_week
    WHEN 'monday' THEN v_day_multiplier := 1.02;
    WHEN 'tuesday' THEN v_day_multiplier := 1.01;
    WHEN 'wednesday' THEN v_day_multiplier := 1.03;
    WHEN 'thursday' THEN v_day_multiplier := 1.04;
    WHEN 'friday' THEN v_day_multiplier := 1.08;
    WHEN 'saturday' THEN v_day_multiplier := 0.97;
    WHEN 'sunday' THEN v_day_multiplier := 0.95;
    ELSE v_day_multiplier := 1.0;
  END CASE;

  -- Multiplicador de demanda (0-100 -> 0.8-1.5)
  v_demand_multiplier := 0.8 + (p_demand_factor / 100.0) * 0.7;

  -- Calcular precio final
  v_final_price := p_base_price_usd * v_time_multiplier * v_day_multiplier * v_demand_multiplier;

  -- Asegurar que el precio no sea negativo
  v_final_price := GREATEST(v_final_price, 0.000001);

  RETURN ROUND(v_final_price, 6);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Función: record_pricing_event()
-- Registra un evento de pricing para análisis histórico
CREATE OR REPLACE FUNCTION record_pricing_event(
  p_user_id UUID DEFAULT NULL,
  p_action_type TEXT,
  p_bye_price_usd DECIMAL,
  p_demand_factor DECIMAL DEFAULT 50
)
RETURNS UUID AS $$
DECLARE
  v_event_id UUID;
  v_current_hour INTEGER := EXTRACT(HOUR FROM NOW());
  v_time_of_day TEXT;
  v_day_of_week TEXT := LOWER(TO_CHAR(NOW(), 'Day'));
BEGIN
  -- Determinar hora del día
  IF v_current_hour >= 6 AND v_current_hour < 12 THEN
    v_time_of_day := 'morning';
  ELSIF v_current_hour >= 12 AND v_current_hour < 18 THEN
    v_time_of_day := 'afternoon';
  ELSIF v_current_hour >= 18 AND v_current_hour < 24 THEN
    v_time_of_day := 'evening';
  ELSE
    v_time_of_day := 'night';
  END IF;

  INSERT INTO ecosystem_pricing_history (
    user_id,
    action_type,
    bye_price_usd,
    demand_factor,
    time_of_day,
    day_of_week
  ) VALUES (
    p_user_id,
    p_action_type,
    p_bye_price_usd,
    p_demand_factor,
    v_time_of_day,
    v_day_of_week
  )
  RETURNING id INTO v_event_id;

  RETURN v_event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- COMENTARIOS
-- ============================================================================

COMMENT ON TABLE ecosystem_integrations IS 'Tabla de integraciones empresariales del Ecosystem Fusion Engine';
COMMENT ON TABLE ecosystem_usage_events IS 'Tabla de eventos de uso de las integraciones';
COMMENT ON TABLE ecosystem_invoices IS 'Tabla de facturas generadas para las integraciones';
COMMENT ON TABLE ecosystem_pricing_history IS 'Tabla de historial de precios para dynamic pricing del token $BYE';

COMMENT ON FUNCTION create_ecosystem_integration IS 'Crea una nueva integración empresarial';
COMMENT ON FUNCTION record_ecosystem_usage IS 'Registra un evento de uso de una integración';
COMMENT ON FUNCTION generate_ecosystem_invoice IS 'Genera una factura para una integración';
COMMENT ON FUNCTION get_integration_stats IS 'Obtiene estadísticas de uso de una integración';
COMMENT ON FUNCTION calculate_dynamic_price IS 'Calcula el precio dinámico del token $BYE basado en factores de demanda';
COMMENT ON FUNCTION record_pricing_event IS 'Registra un evento de pricing para análisis histórico';
