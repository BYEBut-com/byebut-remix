-- =============================================================================
-- MIGRACIÓN: Arreglar tabla subscriptions para API Signup
-- Fecha: 2026-08-19
-- Motivo: El código signup.ts espera columnas específicas que no existen
-- =============================================================================

-- =============================================================================
-- 1. Agregar columnas faltantes
-- =============================================================================

-- Columnas de trial (nombres más explícitos)
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS trial_start_date TIMESTAMP WITH TIME ZONE;

ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS trial_end_date TIMESTAMP WITH TIME ZONE;

-- Mercado Pago específico
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS mercado_pago_id TEXT UNIQUE;

ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS payment_method TEXT;

-- Metadata adicional
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS device_count INTEGER DEFAULT 2;

ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'AR';

ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN DEFAULT false;

-- =============================================================================
-- 2. Migrar datos existentes si los hay (con verificación de columnas)
-- =============================================================================

-- Migrar started_at → trial_start_date para registros trial
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'started_at'
  ) THEN
    UPDATE subscriptions 
    SET trial_start_date = started_at 
    WHERE trial_start_date IS NULL 
      AND started_at IS NOT NULL 
      AND status = 'trial';
  END IF;
END $$;

-- Migrar trial_ends_at → trial_end_date
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'trial_ends_at'
  ) THEN
    UPDATE subscriptions 
    SET trial_end_date = trial_ends_at 
    WHERE trial_end_date IS NULL 
      AND trial_ends_at IS NOT NULL;
  END IF;
END $$;

-- Migrar external_subscription_id → mercado_pago_id si es Mercado Pago
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'external_subscription_id'
  ) THEN
    UPDATE subscriptions 
    SET mercado_pago_id = external_subscription_id 
    WHERE mercado_pago_id IS NULL 
      AND external_subscription_id IS NOT NULL 
      AND payment_provider = 'mercadopago';
  END IF;
END $$;

-- Migrar payment_provider → payment_method
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'payment_provider'
  ) THEN
    UPDATE subscriptions 
    SET payment_method = payment_provider 
    WHERE payment_method IS NULL 
      AND payment_provider IS NOT NULL;
  END IF;
END $$;

-- Migrar max_devices → device_count
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'max_devices'
  ) THEN
    UPDATE subscriptions 
    SET device_count = max_devices 
    WHERE device_count IS NULL 
      AND max_devices IS NOT NULL;
  END IF;
END $$;

-- =============================================================================
-- 3. Actualizar constraints de plan_type
-- =============================================================================

-- Primero remover constraint existente
ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS plan_type_valid;

-- Agregar nuevo constraint con los valores que espera el código
ALTER TABLE subscriptions 
ADD CONSTRAINT plan_type_valid 
CHECK (plan_type IN ('trial-30', 'family-9.99', 'family-14.99', 'free', 'family', 'family-monthly', 'enterprise'));

-- =============================================================================
-- 4. Actualizar constraints de status (ya incluye todos los necesarios)
-- =============================================================================

-- El constraint actual ya tiene: 'trial', 'active', 'cancelled', 'expired', 'pending', 'paused'
-- El código espera: 'trial', 'active', 'pending', 'canceled'
-- Ya está cubierto, solo necesitamos agregar 'canceled' si no existe

ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS status_valid;

ALTER TABLE subscriptions 
ADD CONSTRAINT status_valid 
CHECK (status IN ('trial', 'active', 'cancelled', 'canceled', 'expired', 'pending', 'paused', 'failed'));

-- =============================================================================
-- 5. Crear índices adicionales necesarios
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_subscriptions_mercado_pago_id 
ON subscriptions(mercado_pago_id) 
WHERE mercado_pago_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_trial_end 
ON subscriptions(trial_end_date) 
WHERE trial_end_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_country 
ON subscriptions(country);

-- =============================================================================
-- 6. Crear función para migrar automáticamente al insertar/actualizar
-- =============================================================================

-- Trigger para mantener compatibilidad entre viejos y nuevos nombres
CREATE OR REPLACE FUNCTION sync_subscription_columns()
RETURNS TRIGGER AS $$
BEGIN
  -- Sincronizar started_at ↔ trial_start_date (si started_at existe)
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'started_at'
  ) THEN
    IF NEW.trial_start_date IS NOT NULL AND (NEW.started_at IS NULL OR NEW.started_at != NEW.trial_start_date) THEN
      NEW.started_at = NEW.trial_start_date;
    ELSIF NEW.started_at IS NOT NULL AND NEW.trial_start_date IS NULL THEN
      NEW.trial_start_date = NEW.started_at;
    END IF;
  END IF;
  
  -- Sincronizar trial_ends_at ↔ trial_end_date (si trial_ends_at existe)
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'trial_ends_at'
  ) THEN
    IF NEW.trial_end_date IS NOT NULL AND (NEW.trial_ends_at IS NULL OR NEW.trial_ends_at != NEW.trial_end_date) THEN
      NEW.trial_ends_at = NEW.trial_end_date;
    ELSIF NEW.trial_ends_at IS NOT NULL AND NEW.trial_end_date IS NULL THEN
      NEW.trial_end_date = NEW.trial_ends_at;
    END IF;
  END IF;
  
  -- Sincronizar external_subscription_id ↔ mercado_pago_id (si external_subscription_id existe)
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'external_subscription_id'
  ) THEN
    IF NEW.mercado_pago_id IS NOT NULL AND (NEW.external_subscription_id IS NULL OR NEW.external_subscription_id != NEW.mercado_pago_id) THEN
      NEW.external_subscription_id = NEW.mercado_pago_id;
    ELSIF NEW.external_subscription_id IS NOT NULL AND NEW.mercado_pago_id IS NULL THEN
      NEW.mercado_pago_id = NEW.external_subscription_id;
    END IF;
  END IF;
  
  -- Sincronizar payment_provider ↔ payment_method (si payment_provider existe)
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'payment_provider'
  ) THEN
    IF NEW.payment_method IS NOT NULL AND (NEW.payment_provider IS NULL OR NEW.payment_provider != NEW.payment_method) THEN
      NEW.payment_provider = NEW.payment_method;
    ELSIF NEW.payment_provider IS NOT NULL AND NEW.payment_method IS NULL THEN
      NEW.payment_method = NEW.payment_provider;
    END IF;
  END IF;
  
  -- Sincronizar max_devices ↔ device_count (si max_devices existe)
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'subscriptions' AND column_name = 'max_devices'
  ) THEN
    IF NEW.device_count IS NOT NULL AND (NEW.max_devices IS NULL OR NEW.max_devices != NEW.device_count) THEN
      NEW.max_devices = NEW.device_count;
    ELSIF NEW.max_devices IS NOT NULL AND NEW.device_count IS NULL THEN
      NEW.device_count = NEW.max_devices;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Aplicar trigger
DROP TRIGGER IF EXISTS sync_subscription_columns_trigger ON subscriptions;
CREATE TRIGGER sync_subscription_columns_trigger
  BEFORE INSERT OR UPDATE ON subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION sync_subscription_columns();

-- =============================================================================
-- 7. Comentarios
-- =============================================================================

COMMENT ON COLUMN subscriptions.trial_start_date IS 'Fecha inicio del trial (compatibilidad con started_at)';
COMMENT ON COLUMN subscriptions.trial_end_date IS 'Fecha fin del trial (compatibilidad con trial_ends_at)';
COMMENT ON COLUMN subscriptions.mercado_pago_id IS 'ID de suscripción en Mercado Pago (compatibilidad con external_subscription_id)';
COMMENT ON COLUMN subscriptions.payment_method IS 'Método de pago: trial, mercado-pago, card (compatibilidad con payment_provider)';
COMMENT ON COLUMN subscriptions.device_count IS 'Cantidad de dispositivos permitidos (compatibilidad con max_devices)';
COMMENT ON COLUMN subscriptions.country IS 'País del usuario (default: AR)';
COMMENT ON COLUMN subscriptions.auto_renew IS 'Renovación automática de suscripción';

-- =============================================================================
-- 8. Verificación
-- =============================================================================

DO $$
BEGIN
  RAISE NOTICE 'Migración completada exitosamente';
  RAISE NOTICE 'Columnas nuevas agregadas: trial_start_date, trial_end_date, mercado_pago_id, payment_method, device_count, country, auto_renew';
  RAISE NOTICE 'Datos migrados de columnas viejas a nuevas';
  RAISE NOTICE 'Trigger de sincronización activo';
END $$;
