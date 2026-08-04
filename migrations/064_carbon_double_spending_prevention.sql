-- =====================================================
-- MIGRACIÓN 064: CARBON DOUBLE-SPENDING PREVENTION
-- Prevención de gasto duplicado de créditos de carbono
-- =====================================================
--
-- Fecha: 2026-08-04
-- Autor: ByeBut Security Team
-- Severidad: P1 - CRÍTICA (Financial Integrity)
--
-- Descripción:
-- Implementa constraints y mecanismos para prevenir double-spending
-- de créditos de carbono:
-- 1. UNIQUE constraint en reference_id para deduplicación
-- 2. Transaction ledger para auditoría de movimientos
-- 3. Validación de disponibilidad antes de gastar
-- 4. Función atómica para transacciones de carbono
--
-- =====================================================

-- =====================================================
-- MEJORAR TABLA: carbon_transactions
-- Agregar uniqueness constraint y validación
-- =====================================================

-- Si la columna reference_id no tiene UNIQUE constraint, agregar
ALTER TABLE carbon_transactions
ADD CONSTRAINT unique_carbon_transaction_reference 
UNIQUE (organization_id, reference_id) 
WHERE reference_id IS NOT NULL;

-- Agregar columna de idempotencia si no existe
ALTER TABLE carbon_transactions
ADD COLUMN IF NOT EXISTS idempotency_key UUID UNIQUE,
ADD COLUMN IF NOT EXISTS transaction_hash VARCHAR(256) UNIQUE;

-- Crear índices para optimización
CREATE INDEX IF NOT EXISTS idx_carbon_transactions_org_type 
ON carbon_transactions(organization_id, type);

CREATE INDEX IF NOT EXISTS idx_carbon_transactions_status 
ON carbon_transactions(organization_id, status);

CREATE INDEX IF NOT EXISTS idx_carbon_transactions_created_org 
ON carbon_transactions(created_at DESC, organization_id);

-- =====================================================
-- NUEVA TABLA: Carbon Transaction Ledger
-- Auditoría completa de movimientos de carbono
-- =====================================================
CREATE TABLE IF NOT EXISTS carbon_transaction_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Referencia a transacción
    transaction_id UUID NOT NULL REFERENCES carbon_transactions(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Movimiento
    movement_type VARCHAR(20) NOT NULL CHECK (movement_type IN (
        'earned',      -- Créditos ganados por actividad
        'redeemed',    -- Créditos utilizados
        'transferred', -- Créditos transferidos
        'retired',     -- Créditos retirados permanentemente
        'reversed'     -- Reversión de transacción
    )),
    
    -- Cantidad
    amount_tons DECIMAL(12, 4) NOT NULL,
    balance_before_tons DECIMAL(12, 4),
    balance_after_tons DECIMAL(12, 4),
    
    -- Validación
    reference_id VARCHAR(255),
    source_transaction_id VARCHAR(255), -- Para auditar origen
    
    -- Audit trail
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    recorded_by VARCHAR(100), -- 'system', 'api_key', 'admin', etc
    ip_address INET,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    CONSTRAINT valid_amount CHECK (amount_tons > 0)
);

CREATE INDEX IF NOT EXISTS idx_carbon_ledger_org_id ON carbon_transaction_ledger(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_ledger_transaction_id ON carbon_transaction_ledger(transaction_id);
CREATE INDEX IF NOT EXISTS idx_carbon_ledger_movement_type ON carbon_transaction_ledger(movement_type);
CREATE INDEX IF NOT EXISTS idx_carbon_ledger_recorded_at ON carbon_transaction_ledger(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_carbon_ledger_reference ON carbon_transaction_ledger(reference_id);

COMMENT ON TABLE carbon_transaction_ledger IS 'Auditoría completa de movimientos de créditos de carbono (FIFO compliance)';
COMMENT ON COLUMN carbon_transaction_ledger.movement_type IS 'Tipo de movimiento (earned/redeemed/transferred/retired/reversed)';
COMMENT ON COLUMN carbon_transaction_ledger.balance_after_tons IS 'Saldo de carbono DESPUÉS de este movimiento';

-- =====================================================
-- MEJORAR TABLA: carbon_credentials
-- Agregar campo de balance con constraint
-- =====================================================
ALTER TABLE carbon_credentials
ADD COLUMN IF NOT EXISTS available_for_redemption INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS reserved_tons DECIMAL(12, 4) DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_balance_check TIMESTAMP WITH TIME ZONE;

-- Constraint: available_credits >= 0
ALTER TABLE carbon_credentials
ADD CONSTRAINT check_available_credits_positive
CHECK (available_credits >= 0);

-- Constraint: available_for_redemption >= 0
ALTER TABLE carbon_credentials
ADD CONSTRAINT check_available_for_redemption_positive
CHECK (available_for_redemption >= 0);

-- Constraint: reserved_tons >= 0
ALTER TABLE carbon_credentials
ADD CONSTRAINT check_reserved_tons_positive
CHECK (reserved_tons >= 0);

-- =====================================================
-- FUNCIÓN: Calcular balance de carbono actual
-- Lee la ledger para validar balance real
-- =====================================================
CREATE OR REPLACE FUNCTION calculate_carbon_balance(
    p_organization_id UUID
)
RETURNS TABLE (
    total_earned DECIMAL,
    total_redeemed DECIMAL,
    total_transferred_out DECIMAL,
    total_retired DECIMAL,
    current_balance DECIMAL,
    available_for_redemption DECIMAL,
    reserved_tons DECIMAL,
    last_calculation TIMESTAMP WITH TIME ZONE
) AS $$
DECLARE
    v_total_earned DECIMAL;
    v_total_redeemed DECIMAL;
    v_total_transferred DECIMAL;
    v_total_retired DECIMAL;
    v_current_balance DECIMAL;
BEGIN
    SELECT
        COALESCE(SUM(CASE WHEN movement_type = 'earned' THEN amount_tons ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN movement_type = 'redeemed' THEN amount_tons ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN movement_type = 'transferred' THEN amount_tons ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN movement_type = 'retired' THEN amount_tons ELSE 0 END), 0)
    INTO v_total_earned, v_total_redeemed, v_total_transferred, v_total_retired
    FROM carbon_transaction_ledger
    WHERE organization_id = p_organization_id;

    v_current_balance := v_total_earned - v_total_redeemed - v_total_transferred - v_total_retired;

    RETURN QUERY
    SELECT
        v_total_earned,
        v_total_redeemed,
        v_total_transferred,
        v_total_retired,
        v_current_balance,
        (SELECT available_for_redemption FROM carbon_credentials WHERE organization_id = p_organization_id),
        (SELECT reserved_tons FROM carbon_credentials WHERE organization_id = p_organization_id),
        (SELECT last_balance_check FROM carbon_credentials WHERE organization_id = p_organization_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN: Redención Atómica de Carbono
-- Previene double-spending mediante transacción atómica
-- =====================================================
CREATE OR REPLACE FUNCTION redeem_carbon_credits(
    p_organization_id UUID,
    p_amount_tons DECIMAL,
    p_reference_id VARCHAR,
    p_source_description VARCHAR DEFAULT NULL,
    p_idempotency_key UUID DEFAULT NULL
)
RETURNS TABLE (
    transaction_id UUID,
    redeemed_tons DECIMAL,
    balance_after DECIMAL,
    status TEXT,
    error_message TEXT
) AS $$
DECLARE
    v_current_balance DECIMAL;
    v_available_tons DECIMAL;
    v_reserved_tons DECIMAL;
    v_transaction_id UUID;
    v_ledger_id UUID;
BEGIN
    -- Si se proporciona idempotency_key, verificar si ya existe
    IF p_idempotency_key IS NOT NULL THEN
        SELECT id INTO v_transaction_id
        FROM carbon_transactions
        WHERE idempotency_key = p_idempotency_key
          AND organization_id = p_organization_id;
        
        IF v_transaction_id IS NOT NULL THEN
            RETURN QUERY
            SELECT v_transaction_id, p_amount_tons, NULL::DECIMAL, 'already_processed', 'Transacción duplicada (idempotency match)';
            RETURN;
        END IF;
    END IF;

    -- Verificar si reference_id ya fue procesada (deduplicación)
    SELECT id INTO v_transaction_id
    FROM carbon_transactions
    WHERE organization_id = p_organization_id
      AND reference_id = p_reference_id
      AND status = 'verified';
    
    IF v_transaction_id IS NOT NULL THEN
        RETURN QUERY
        SELECT v_transaction_id, p_amount_tons, NULL::DECIMAL, 'duplicate_reference', 'Esta referencia ya fue procesada (double-spending prevention)';
        RETURN;
    END IF;

    -- Calcular balance actual
    SELECT (bal).current_balance
    INTO v_current_balance
    FROM (SELECT calculate_carbon_balance(p_organization_id) AS bal) AS calc;

    -- Obtener datos actuales de carbon_credentials
    SELECT available_for_redemption, reserved_tons
    INTO v_available_tons, v_reserved_tons
    FROM carbon_credentials
    WHERE organization_id = p_organization_id
    FOR UPDATE; -- Lock para evitar condiciones de carrera

    -- Validar suficiencia
    IF v_available_tons IS NULL OR v_available_tons < p_amount_tons THEN
        RETURN QUERY
        SELECT 
            NULL::UUID, 
            p_amount_tons, 
            v_current_balance,
            'insufficient_balance',
            FORMAT('Saldo insuficiente. Disponible: %s, Solicitado: %s', v_available_tons, p_amount_tons);
        RETURN;
    END IF;

    BEGIN
        -- 1. Crear transacción en carbon_transactions
        INSERT INTO carbon_transactions (
            organization_id,
            type,
            amount,
            co2_avoided_kg,
            source,
            reference_id,
            status,
            idempotency_key,
            metadata
        )
        VALUES (
            p_organization_id,
            'redeemed',
            (p_amount_tons * 1000)::INTEGER,
            p_amount_tons * 1000,
            p_source_description,
            p_reference_id,
            'pending',
            p_idempotency_key,
            jsonb_build_object('initiated_at', NOW()::text)
        )
        RETURNING id INTO v_transaction_id;

        -- 2. Registrar en ledger
        INSERT INTO carbon_transaction_ledger (
            transaction_id,
            organization_id,
            movement_type,
            amount_tons,
            balance_before_tons,
            balance_after_tons,
            reference_id,
            recorded_by,
            metadata
        )
        VALUES (
            v_transaction_id,
            p_organization_id,
            'redeemed',
            p_amount_tons,
            v_current_balance,
            v_current_balance - p_amount_tons,
            p_reference_id,
            'system',
            jsonb_build_object('description', p_source_description)
        )
        RETURNING id INTO v_ledger_id;

        -- 3. Decrementar disponibles
        UPDATE carbon_credentials
        SET 
            available_for_redemption = available_for_redemption - p_amount_tons,
            last_balance_check = NOW()
        WHERE organization_id = p_organization_id;

        -- 4. Retornar resultado exitoso
        RETURN QUERY
        SELECT 
            v_transaction_id,
            p_amount_tons,
            v_current_balance - p_amount_tons,
            'success',
            NULL::TEXT;

    EXCEPTION WHEN OTHERS THEN
        RETURN QUERY
        SELECT 
            NULL::UUID,
            p_amount_tons,
            NULL::DECIMAL,
            'error',
            SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- TRIGGER: Validar integridad de carbon_transactions
-- =====================================================
CREATE OR REPLACE FUNCTION validate_carbon_transaction()
RETURNS TRIGGER AS $$
BEGIN
    -- Validar que reference_id sea único por org (si existe)
    IF NEW.reference_id IS NOT NULL THEN
        IF EXISTS (
            SELECT 1 FROM carbon_transactions
            WHERE organization_id = NEW.organization_id
              AND reference_id = NEW.reference_id
              AND id != NEW.id
              AND status != 'failed'
        ) THEN
            RAISE EXCEPTION '[Carbon] Duplicate reference_id: % for org %', 
                NEW.reference_id, NEW.organization_id;
        END IF;
    END IF;

    -- Validar que amount sea positivo
    IF NEW.amount <= 0 THEN
        RAISE EXCEPTION '[Carbon] Transaction amount must be positive: %', NEW.amount;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_validate_carbon_transaction
BEFORE INSERT OR UPDATE ON carbon_transactions
FOR EACH ROW
EXECUTE FUNCTION validate_carbon_transaction();

-- =====================================================
-- RLS POLICIES
-- =====================================================
ALTER TABLE carbon_transaction_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own carbon ledger"
    ON carbon_transaction_ledger FOR SELECT
    USING (
        organization_id IN (
            SELECT id FROM organizations WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage carbon ledger"
    ON carbon_transaction_ledger FOR ALL
    USING (auth.role() = 'service_role');

-- =====================================================
-- EJEMPLO DE USO EN BACKEND
-- =====================================================

-- Para redimir créditos de forma segura:
-- 
-- SELECT * FROM redeem_carbon_credits(
--     p_organization_id := 'org-uuid',
--     p_amount_tons := 5.0,
--     p_reference_id := 'invoice-12345',
--     p_source_description := 'Screen time reduction Q3 2026',
--     p_idempotency_key := gen_random_uuid()
-- );
--
-- Para ver balance actual:
--
-- SELECT * FROM calculate_carbon_balance('org-uuid');
--
-- Para auditar movimientos:
--
-- SELECT movement_type, amount_tons, balance_after_tons, recorded_at, source_transaction_id
-- FROM carbon_transaction_ledger
-- WHERE organization_id = 'org-uuid'
-- ORDER BY recorded_at DESC;

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON FUNCTION calculate_carbon_balance IS 'Calcula balance de carbono leyendo la ledger (source of truth)';
COMMENT ON FUNCTION redeem_carbon_credits IS 'Redime créditos de carbono de forma atómica, previniendo double-spending';
