-- 052_add_mercadopago_columns_to_subscriptions.sql
-- Agregar columnas necesarias para integración con Mercado Pago

-- Agregar columnas de Mercado Pago
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS external_reference TEXT,
ADD COLUMN IF NOT EXISTS mp_payment_id TEXT,
ADD COLUMN IF NOT EXISTS mp_preapproval_id TEXT,
ADD COLUMN IF NOT EXISTS amount DECIMAL(10,2),
ADD COLUMN IF NOT EXISTS currency VARCHAR(3) DEFAULT 'ARS',
ADD COLUMN IF NOT EXISTS payer_email TEXT,
ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50),
ADD COLUMN IF NOT EXISTS activated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT now();

-- Crear índice para búsquedas rápidas por external_reference
CREATE INDEX IF NOT EXISTS idx_subscriptions_external_reference ON subscriptions(external_reference);

-- Crear índice para búsquedas rápidas por mp_payment_id
CREATE INDEX IF NOT EXISTS idx_subscriptions_mp_payment_id ON subscriptions(mp_payment_id);

-- Crear índice para búsquedas rápidas por mp_preapproval_id
CREATE INDEX IF NOT EXISTS idx_subscriptions_mp_preapproval_id ON subscriptions(mp_preapproval_id);

-- Comentario
COMMENT ON TABLE subscriptions IS 'Suscripciones de usuarios - integración con Mercado Pago';
COMMENT ON COLUMN subscriptions.external_reference IS 'Referencia externa de Mercado Pago para tracking';
COMMENT ON COLUMN subscriptions.mp_payment_id IS 'ID de pago de Mercado Pago';
COMMENT ON COLUMN subscriptions.mp_preapproval_id IS 'ID de preapproval plan de Mercado Pago';
COMMENT ON COLUMN subscriptions.amount IS 'Monto del pago';
COMMENT ON COLUMN subscriptions.currency IS 'Moneda del pago (ARS, USD, etc.)';
COMMENT ON COLUMN subscriptions.payer_email IS 'Email del pagador';
COMMENT ON COLUMN subscriptions.payment_method IS 'Método de pago (credit_card, debit_card, etc.)';
COMMENT ON COLUMN subscriptions.activated_at IS 'Fecha de activación de la suscripción';
COMMENT ON COLUMN subscriptions.updated_at IS 'Fecha de última actualización';
