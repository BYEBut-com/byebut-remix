-- =============================================================================
-- MIGRACIÓN: Funciones de utilidad y triggers
-- Fecha: 2026-08-02
-- Descripción: Funciones auxiliares para operaciones comunes
-- =============================================================================

-- =============================================================================
-- FUNCIÓN: Limpiar sesiones expiradas
-- =============================================================================

CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    UPDATE relay_sessions
    SET is_active = FALSE, closed_at = NOW()
    WHERE is_active = TRUE
      AND expires_at IS NOT NULL
      AND expires_at < NOW();
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION cleanup_expired_sessions IS 'Marks expired relay sessions as inactive. Run periodically via cron.';

-- =============================================================================
-- FUNCIÓN: Expirar comandos de dispositivos pendientes
-- =============================================================================

CREATE OR REPLACE FUNCTION expire_device_commands()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    affected INTEGER;
BEGIN
    UPDATE device_commands
       SET status = 'expired'
     WHERE status = 'pending'
       AND expires_at < NOW();

    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN affected;
END;
$$;

COMMENT ON FUNCTION expire_device_commands IS 'Expires pending device commands past their TTL. Run periodically.';

-- =============================================================================
-- FUNCIÓN: Crear organización con owner automático
-- =============================================================================

CREATE OR REPLACE FUNCTION create_organization_with_owner(
    p_name TEXT,
    p_slug TEXT,
    p_owner_id UUID,
    p_plan_tier TEXT DEFAULT 'free',
    p_industry TEXT DEFAULT NULL,
    p_country TEXT DEFAULT 'UY'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_org_id UUID;
BEGIN
    -- Crear organización
    INSERT INTO organizations (name, slug, owner_user_id, plan_tier, industry, country)
    VALUES (p_name, p_slug, p_owner_id, p_plan_tier, p_industry, p_country)
    RETURNING id INTO v_org_id;
    
    -- Agregar owner como miembro
    INSERT INTO organization_members (organization_id, user_id, role)
    VALUES (v_org_id, p_owner_id, 'owner');
    
    RETURN v_org_id;
END;
$$;

COMMENT ON FUNCTION create_organization_with_owner IS 'Creates organization and adds owner as member atomically';

-- =============================================================================
-- FUNCIÓN: Actualizar balance de XP del usuario
-- =============================================================================

CREATE OR REPLACE FUNCTION record_xp_transaction(
    p_user_id UUID,
    p_amount INTEGER,
    p_reason VARCHAR(100),
    p_category VARCHAR(50) DEFAULT 'general',
    p_metadata JSONB DEFAULT '{}'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_transaction_id UUID;
    v_current_balance INTEGER;
    v_new_balance INTEGER;
BEGIN
    -- Obtener balance actual (suma de todas las transacciones)
    SELECT COALESCE(SUM(amount), 0)
    INTO v_current_balance
    FROM xp_transactions
    WHERE user_id = p_user_id;
    
    v_new_balance := v_current_balance + p_amount;
    
    -- Registrar transacción
    INSERT INTO xp_transactions (user_id, amount, balance_after, reason, category, metadata)
    VALUES (p_user_id, p_amount, v_new_balance, p_reason, p_category, p_metadata)
    RETURNING id INTO v_transaction_id;
    
    RETURN v_transaction_id;
END;
$$;

COMMENT ON FUNCTION record_xp_transaction IS 'Records XP transaction and calculates new balance';

-- =============================================================================
-- FUNCIÓN: Verificar si usuario tiene subscription activa
-- =============================================================================

CREATE OR REPLACE FUNCTION has_active_subscription(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM subscriptions
        WHERE user_id = p_user_id
          AND status = 'active'
          AND (current_period_ends_at IS NULL OR current_period_ends_at > NOW())
    );
END;
$$;

COMMENT ON FUNCTION has_active_subscription IS 'Checks if user has an active subscription';

-- =============================================================================
-- FUNCIÓN: Obtener límite de dispositivos para usuario
-- =============================================================================

CREATE OR REPLACE FUNCTION get_device_limit(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
    v_limit INTEGER;
BEGIN
    SELECT COALESCE(max_devices, 5)
    INTO v_limit
    FROM subscriptions
    WHERE user_id = p_user_id;
    
    RETURN COALESCE(v_limit, 5); -- Default 5 si no hay subscription
END;
$$;

COMMENT ON FUNCTION get_device_limit IS 'Returns device limit based on user subscription';

-- =============================================================================
-- FUNCIÓN: Verificar si usuario puede agregar más dispositivos
-- =============================================================================

CREATE OR REPLACE FUNCTION can_add_device(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
    v_current_count INTEGER;
    v_limit INTEGER;
BEGIN
    -- Contar dispositivos activos
    SELECT COUNT(*)
    INTO v_current_count
    FROM devices
    WHERE (owner_user_id = p_user_id OR owner_id = p_user_id)
      AND is_active = TRUE;
    
    -- Obtener límite
    v_limit := get_device_limit(p_user_id);
    
    RETURN v_current_count < v_limit;
END;
$$;

COMMENT ON FUNCTION can_add_device IS 'Checks if user can add more devices based on subscription limit';

-- =============================================================================
-- FUNCIÓN: Registrar evento en audit_log
-- =============================================================================

CREATE OR REPLACE FUNCTION log_audit_event(
    p_user_id UUID,
    p_device_id UUID,
    p_event_type VARCHAR(50),
    p_success BOOLEAN,
    p_ip_address INET DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT NULL,
    p_failure_reason TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_audit_id UUID;
BEGIN
    INSERT INTO audit_log (
        user_id, device_id, event_type, success,
        ip_address, user_agent, additional_metadata, failure_reason
    )
    VALUES (
        p_user_id, p_device_id, p_event_type, p_success,
        p_ip_address, p_user_agent, p_metadata, p_failure_reason
    )
    RETURNING id INTO v_audit_id;
    
    RETURN v_audit_id;
END;
$$;

COMMENT ON FUNCTION log_audit_event IS 'Logs security and compliance events to audit_log';

-- =============================================================================
-- FUNCIÓN: Cleanup de tokens expirados
-- =============================================================================

CREATE OR REPLACE FUNCTION cleanup_expired_tokens()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM device_unlock_tokens
    WHERE expires_at < NOW()
      AND used_at IS NULL;
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

COMMENT ON FUNCTION cleanup_expired_tokens IS 'Deletes expired unused unlock tokens. Run periodically.';

-- =============================================================================
-- FUNCIÓN: Marcar solicitud de eliminación como completada
-- =============================================================================

CREATE OR REPLACE FUNCTION complete_deletion_request(
    p_request_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE deletion_requests
    SET status = 'completed',
        completed_at = NOW()
    WHERE id = p_request_id
      AND status = 'in_progress';
    
    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION complete_deletion_request IS 'Marks deletion request as completed';

-- =============================================================================
-- FUNCIÓN: Obtener estadísticas de organización
-- =============================================================================

CREATE OR REPLACE FUNCTION get_organization_stats(p_org_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
    v_stats JSONB;
BEGIN
    SELECT jsonb_build_object(
        'member_count', (
            SELECT COUNT(*)
            FROM organization_members
            WHERE organization_id = p_org_id
        ),
        'device_count', (
            SELECT COUNT(*)
            FROM devices
            WHERE organization_id = p_org_id AND is_active = TRUE
        ),
        'active_rules_count', (
            SELECT COUNT(*)
            FROM rules
            WHERE organization_id = p_org_id AND is_active = TRUE
        )
    ) INTO v_stats;
    
    RETURN v_stats;
END;
$$;

COMMENT ON FUNCTION get_organization_stats IS 'Returns organization statistics as JSON';

-- =============================================================================
-- FUNCIÓN: Verificar si dispositivo pertenece a usuario
-- =============================================================================

CREATE OR REPLACE FUNCTION user_owns_device(p_user_id UUID, p_device_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM devices
        WHERE id = p_device_id
          AND (owner_user_id = p_user_id OR owner_id = p_user_id)
    );
END;
$$;

COMMENT ON FUNCTION user_owns_device IS 'Checks if user owns specified device';

-- =============================================================================
-- FUNCIÓN: Actualizar último heartbeat de dispositivo hijo
-- =============================================================================

CREATE OR REPLACE FUNCTION update_device_heartbeat(
    p_device_id TEXT,
    p_enforcement_status TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE child_devices
    SET last_heartbeat = NOW(),
        enforcement_status = COALESCE(p_enforcement_status, enforcement_status),
        updated_at = NOW()
    WHERE device_id = p_device_id;
    
    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION update_device_heartbeat IS 'Updates child device last heartbeat timestamp';

-- =============================================================================
-- FUNCIÓN: Obtener comandos pendientes para dispositivo
-- =============================================================================

CREATE OR REPLACE FUNCTION get_pending_commands(p_device_id TEXT)
RETURNS SETOF device_commands
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
BEGIN
    RETURN QUERY
    SELECT *
    FROM device_commands
    WHERE device_id = p_device_id
      AND status = 'pending'
      AND expires_at > NOW()
    ORDER BY created_at ASC;
END;
$$;

COMMENT ON FUNCTION get_pending_commands IS 'Returns pending commands for device (heartbeat query)';

-- =============================================================================
-- FUNCIÓN: Marcar comando como entregado
-- =============================================================================

CREATE OR REPLACE FUNCTION mark_command_delivered(p_command_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE device_commands
    SET status = 'delivered',
        delivered_at = NOW()
    WHERE id = p_command_id
      AND status = 'pending';
    
    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION mark_command_delivered IS 'Marks command as delivered to device';

-- =============================================================================
-- FUNCIÓN: Confirmar comando ejecutado (ACK)
-- =============================================================================

CREATE OR REPLACE FUNCTION ack_command(
    p_command_id UUID,
    p_success BOOLEAN,
    p_error TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE device_commands
    SET status = CASE WHEN p_success THEN 'acked' ELSE 'failed' END,
        acked_at = NOW(),
        error = p_error
    WHERE id = p_command_id
      AND status IN ('pending', 'delivered');
    
    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION ack_command IS 'Acknowledges command execution (success or failure)';

-- =============================================================================
-- FUNCIÓN: Revocar permisos execute públicos (seguridad)
-- =============================================================================

DO $$
DECLARE
    func RECORD;
BEGIN
    FOR func IN 
        SELECT n.nspname as schema_name,
               p.proname as function_name,
               pg_get_function_identity_arguments(p.oid) as args
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public'
          AND p.prokind = 'f'
    LOOP
        EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC',
                      func.function_name, func.args);
    END LOOP;
END $$;

COMMENT ON SCHEMA public IS 'EXECUTE permissions revoked from PUBLIC for security. Use SECURITY DEFINER functions instead.';

-- =============================================================================
-- FIN DE FUNCIONES DE UTILIDAD
-- =============================================================================
