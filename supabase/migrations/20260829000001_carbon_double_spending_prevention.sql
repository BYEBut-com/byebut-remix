-- =====================================================
-- MIGRACIÓN: CARBON DOUBLE-SPENDING PREVENTION (ADAPTADA)
-- Prevención de gasto duplicado de créditos de carbono
-- Adaptada al schema actual (carbon_credits, carbon_purchases)
-- =====================================================
--
-- Fecha: 2026-08-29
-- Autor: ByeBut Security Team
-- Severidad: P1 - CRÍTICA (Financial Integrity)
--
-- Descripción:
-- Implementa constraints y mecanismos para prevenir double-spending
-- de créditos de carbono usando el schema actual:
-- 1. Mejora carbon_purchases con deduplicación (idempotency_key, reference_id)
-- 2. Crea carbon_ledger para auditoría completa de movimientos
-- 3. Agrega campos de balance a carbon_credits
-- 4. Función atómica para redención de carbono
--
-- =====================================================

-- =====================================================
-- MEJORAR TABLA: carbon_purchases
-- Agregar uniqueness constraint y validación para deduplicación
-- =====================================================

-- Agregar columna de idempotencia si no existe
ALTER TABLE carbon_purchases
ADD COLUMN IF NOT EXISTS idempotency_key UUID UNIQUE,
ADD COLUMN IF NOT EXISTS reference_id VARCHAR(255) UNIQUE,
ADD COLUMN IF NOT EXISTS transaction_hash VARCHAR(256);

-- Agregar constraint único para deduplicación por organización y reference_id
ALTER TABLE carbon_purchases
DROP CONSTRAINT IF EXISTS unique_carbon_purchase_reference;

ALTER TABLE carbon_purchases
ADD CONSTRAINT unique_carbon_purchase_reference 
UNIQUE (organization_id, reference_id) 
WHERE reference_id IS NOT NULL;

-- Crear índices para optimización
CREATE INDEX IF NOT EXISTS idx_carbon_purchases_org_status 
ON carbon_purchases(organization_id, status);

CREATE INDEX IF NOT EXISTS idx_carbon_purchases_idempotency 
ON carbon_purchases(idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_carbon_purchases_reference 
ON carbon_purchases(reference_id) WHERE reference_id IS NOT NULL;

-- =====================================================
-- MEJORAR TABLA: carbon_credits
-- Agregar campos de balance y validación
-- =====================================================

ALTER TABLE carbon_credits
ADD COLUMN IF NOT EXISTS available_for_redemption_kg DECIMAL(10, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS reserved_kg DECIMAL(10, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_balance_check TIMESTAMP WITH TIME ZONE;

-- Inicializar available_for_redemption_kg con el valor actual de amount_kg
UPDATE carbon_credits
SET available_for_redemption_kg = amount_kg
WHERE available_for_redemption_kg = 0 AND amount_kg > 0;

-- Constraints: valores no negativos
ALTER TABLE carbon_credits
ADD CONSTRAINT check_available_kg_positive
CHECK (available_for_redemption_kg >= 0);

ALTER TABLE carbon_credits
ADD CONSTRAINT check_reserved_kg_positive
CHECK (reserved_kg >= 0);

-- =====================================================
-- NUEVA TABLA: Carbon Ledger
-- Auditoría completa de movimientos de carbono
-- =====================================================
CREATE TABLE IF NOT EXISTS carbon_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Referencia a transacción (carbon_purchases)
    purchase_id UUID REFERENCES carbon_purchases(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Movimiento
    movement_type VARCHAR(20) NOT NULL CHECK (movement_type IN (
        'purchased',   -- Créditos comprados
        'redeemed',    -- Créditos utilizados/redimidos
        'transferred', -- Créditos transferidos
        'retired',     -- Créditos retirados permanentemente
        'reversed'     -- Reversión de transacción
    )),
    
    -- Cantidad (en kg para consistencia con schema actual)
    amount_kg DECIMAL(10, 2) NOT NULL,
    balance_before_kg DECIMAL(10, 2),
    balance_after_kg DECIMAL(10, 2),
    
    -- Validación
    reference_id VARCHAR(255),
    source_transaction_id VARCHAR(255), -- Para auditar origen
    
    -- Audit trail
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    recorded_by VARCHAR(100), -- 'system', 'api_key', 'admin', etc
    ip_address INET,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    CONSTRAINT valid_amount CHECK (amount_kg > 0)
);

CREATE INDEX IF NOT EXISTS idx_carbon_ledger_org_id ON carbon_ledger(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_ledger_purchase_id ON carbon_ledger(purchase_id);
CREATE INDEX IF NOT EXISTS idx_carbon_ledger_movement_type ON carbon_ledger(movement_type);
CREATE INDEX IF NOT EXISTS idx_carbon_ledger_recorded_at ON carbon_ledger(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_carbon_ledger_reference ON carbon_ledger(reference_id);

COMMENT ON TABLE carbon_ledger IS 'Auditoría completa de movimientos de créditos de carbono (FIFO compliance)';
COMMENT ON COLUMN carbon_ledger.movement_type IS 'Tipo de movimiento (purchased/redeemed/transferred/retired/reversed)';
COMMENT ON COLUMN carbon_ledger.balance_after_kg IS 'Saldo de carbono DESPUÉS de este movimiento (en kg)';

-- =====================================================
-- FUNCIÓN: Calcular balance de carbono actual
-- Lee la ledger para validar balance real
-- =====================================================
CREATE OR REPLACE FUNCTION calculate_carbon_balance(
    p_organization_id UUID
)
RETURNS TABLE (
    total_purchased_kg DECIMAL,
    total_redeemed_kg DECIMAL,
    total_transferred_kg DECIMAL,
    total_retired_kg DECIMAL,
    current_balance_kg DECIMAL,
    available_for_redemption_kg DECIMAL,
    reserved_kg DECIMAL,
    last_calculation TIMESTAMP WITH TIME ZONE
) AS $$
DECLARE
    v_total_purchased DECIMAL;
    v_total_redeemed DECIMAL;
    v_total_transferred DECIMAL;
    v_total_retired DECIMAL;
    v_current_balance DECIMAL;
BEGIN
    SELECT
        COALESCE(SUM(CASE WHEN movement_type = 'purchased' THEN amount_kg ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN movement_type = 'redeemed' THEN amount_kg ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN movement_type = 'transferred' THEN amount_kg ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN movement_type = 'retired' THEN amount_kg ELSE 0 END), 0)
    INTO v_total_purchased, v_total_redeemed, v_total_transferred, v_total_retired
    FROM carbon_ledger
    WHERE organization_id = p_organization_id;

    v_current_balance := v_total_purchased - v_total_redeemed - v_total_transferred - v_total_retired;

    RETURN QUERY
    SELECT
        v_total_purchased,
        v_total_redeemed,
        v_total_transferred,
        v_total_retired,
        v_current_balance,
        (SELECT COALESCE(SUM(available_for_redemption_kg), 0) FROM carbon_credits WHERE organization_id = p_organization_id),
        (SELECT COALESCE(SUM(reserved_kg), 0) FROM carbon_credits WHERE organization_id = p_organization_id),
        (SELECT MAX(last_balance_check) FROM carbon_credits WHERE organization_id = p_organization_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN: Redención Atómica de Carbono
-- Previene double-spending mediante transacción atómica
-- =====================================================
CREATE OR REPLACE FUNCTION redeem_carbon_credits(
    p_organization_id UUID,
    p_amount_kg DECIMAL,
    p_reference_id VARCHAR DEFAULT NULL,
    p_source_description VARCHAR DEFAULT NULL,
    p_idempotency_key UUID DEFAULT NULL
)
RETURNS TABLE (
    purchase_id UUID,
    redeemed_kg DECIMAL,
    balance_after_kg DECIMAL,
    status TEXT,
    error_message TEXT
) AS $$
DECLARE
    v_current_balance DECIMAL;
    v_available_kg DECIMAL;
    v_reserved_kg DECIMAL;
    v_purchase_id UUID;
    v_ledger_id UUID;
BEGIN
    -- Si se proporciona idempotency_key, verificar si ya existe
    IF p_idempotency_key IS NOT NULL THEN
        SELECT id INTO v_purchase_id
        FROM carbon_purchases
        WHERE idempotency_key = p_idempotency_key
          AND organization_id = p_organization_id;
        
        IF v_purchase_id IS NOT NULL THEN
            RETURN QUERY
            SELECT v_purchase_id, p_amount_kg, NULL::DECIMAL, 'already_processed', 'Transacción duplicada (idempotency match)';
            RETURN;
        END IF;
    END IF;

    -- Verificar si reference_id ya fue procesada (deduplicación)
    IF p_reference_id IS NOT NULL THEN
        SELECT id INTO v_purchase_id
        FROM carbon_purchases
        WHERE organization_id = p_organization_id
          AND reference_id = p_reference_id
          AND status = 'completed';
        
        IF v_purchase_id IS NOT NULL THEN
            RETURN QUERY
            SELECT v_purchase_id, p_amount_kg, NULL::DECIMAL, 'duplicate_reference', 'Esta referencia ya fue procesada (double-spending prevention)';
            RETURN;
        END IF;
    END IF;

    -- Calcular balance actual
    SELECT (bal).current_balance_kg
    INTO v_current_balance
    FROM (SELECT calculate_carbon_balance(p_organization_id) AS bal) AS calc;

    -- Obtener datos actuales de carbon_credits
    SELECT COALESCE(SUM(available_for_redemption_kg), 0), COALESCE(SUM(reserved_kg), 0)
    INTO v_available_kg, v_reserved_kg
    FROM carbon_credits
    WHERE organization_id = p_organization_id
    FOR UPDATE; -- Lock para evitar condiciones de carrera

    -- Validar suficiencia
    IF v_available_kg IS NULL OR v_available_kg < p_amount_kg THEN
        RETURN QUERY
        SELECT 
            NULL::UUID, 
            p_amount_kg, 
            v_current_balance,
            'insufficient_balance',
            FORMAT('Saldo insuficiente. Disponible: %s kg, Solicitado: %s kg', v_available_kg, p_amount_kg);
        RETURN;
    END IF;

    BEGIN
        -- 1. Crear registro en carbon_purchases como "redeemed"
        INSERT INTO carbon_purchases (
            organization_id,
            user_id,
            amount_kg,
            price_usd,
            provider,
            status,
            reference_id,
            idempotency_key,
            purchased_at
        )
        VALUES (
            p_organization_id,
            auth.uid(), -- NULL si no hay usuario autenticado
            p_amount_kg,
            0, -- Redención no tiene costo
            'redemption',
            'completed',
            p_reference_id,
            p_idempotency_key,
            NOW()
        )
        RETURNING id INTO v_purchase_id;

        -- 2. Registrar en ledger
        INSERT INTO carbon_ledger (
            purchase_id,
            organization_id,
            movement_type,
            amount_kg,
            balance_before_kg,
            balance_after_kg,
            reference_id,
            recorded_by,
            metadata
        )
        VALUES (
            v_purchase_id,
            p_organization_id,
            'redeemed',
            p_amount_kg,
            v_current_balance,
            v_current_balance - p_amount_kg,
            p_reference_id,
            'system',
            jsonb_build_object('description', p_source_description)
        )
        RETURNING id INTO v_ledger_id;

        -- 3. Decrementar disponibles en carbon_credits (FIFO - del más antiguo)
        WITH credits_to_update AS (
            SELECT id, available_for_redemption_kg
            FROM carbon_credits
            WHERE organization_id = p_organization_id
              AND available_for_redemption_kg > 0
            ORDER BY purchased_at ASC
            FOR UPDATE
        ),
        remaining_amount AS (
            SELECT p_amount_kg - COALESCE(SUM(available_for_redemption_kg), 0) as remaining
            FROM credits_to_update
        )
        UPDATE carbon_credits
        SET 
            available_for_redemption_kg = GREATEST(0, available_for_redemption_kg - 
                CASE 
                    WHEN (SELECT remaining FROM remaining_amount) > 0 
                    THEN LEAST(available_for_redemption_kg, (SELECT remaining FROM remaining_amount))
                    ELSE available_for_redemption_kg
                END),
            last_balance_check = NOW()
        WHERE id IN (SELECT id FROM credits_to_update);

        -- 4. Retornar resultado exitoso
        RETURN QUERY
        SELECT 
            v_purchase_id,
            p_amount_kg,
            v_current_balance - p_amount_kg,
            'success',
            NULL::TEXT;

    EXCEPTION WHEN OTHERS THEN
        RETURN QUERY
        SELECT 
            NULL::UUID,
            p_amount_kg,
            NULL::DECIMAL,
            'error',
            SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- TRIGGER: Validar integridad de carbon_purchases
-- =====================================================
CREATE OR REPLACE FUNCTION validate_carbon_purchase()
RETURNS TRIGGER AS $$
BEGIN
    -- Validar que reference_id sea único por org (si existe)
    IF NEW.reference_id IS NOT NULL THEN
        IF EXISTS (
            SELECT 1 FROM carbon_purchases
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
    IF NEW.amount_kg <= 0 THEN
        RAISE EXCEPTION '[Carbon] Purchase amount must be positive: %', NEW.amount_kg;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_validate_carbon_purchase
BEFORE INSERT OR UPDATE ON carbon_purchases
FOR EACH ROW
EXECUTE FUNCTION validate_carbon_purchase();

-- =====================================================
-- RLS POLICIES
-- =====================================================
ALTER TABLE carbon_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own carbon ledger"
    ON carbon_ledger FOR SELECT
    USING (
        organization_id IN (
            SELECT id FROM organizations WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage carbon ledger"
    ON carbon_ledger FOR ALL
    USING (auth.role() = 'service_role');

-- =====================================================
-- EJEMPLO DE USO EN BACKEND
-- =====================================================

-- Para redimir créditos de forma segura:
-- 
-- SELECT * FROM redeem_carbon_credits(
--     p_organization_id := 'org-uuid',
--     p_amount_kg := 50.0,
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
-- SELECT movement_type, amount_kg, balance_after_kg, recorded_at, source_transaction_id
-- FROM carbon_ledger
-- WHERE organization_id = 'org-uuid'
-- ORDER BY recorded_at DESC;

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON FUNCTION calculate_carbon_balance IS 'Calcula balance de carbono leyendo la ledger (source of truth)';
COMMENT ON FUNCTION redeem_carbon_credits IS 'Redime créditos de carbono de forma atómica, previniendo double-spending';
COMMENT ON FUNCTION validate_carbon_purchase IS 'Valida integridad de carbon_purchases para prevenir duplicados';
