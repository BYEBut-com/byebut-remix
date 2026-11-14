-- Migration: Atomic Device Registration with Consent Check
-- Quick Win P1-2 - Atomicity
-- Applied: 2026-10-15

-- Crear función RPC para registro atómico de device con validación de consentimiento
-- Esta función garantiza que el device se registre solo si tiene los consentimientos necesarios
-- y que la operación sea atómica (todo o nada)

CREATE OR REPLACE FUNCTION register_device_with_consent(
  p_device_id TEXT,
  p_user_id UUID,
  p_storage_mode TEXT DEFAULT 'cloud',
  p_device_type TEXT,
  p_device_name TEXT DEFAULT NULL,
  p_child_profile_id UUID DEFAULT NULL,
  p_organization_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_agent_version TEXT DEFAULT NULL,
  p_os_info TEXT DEFAULT NULL,
  p_hardware_info JSONB DEFAULT '{}'::jsonb
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_device_id UUID;
  v_consent_required BOOLEAN := FALSE;
  v_consent_check_passed BOOLEAN := FALSE;
BEGIN
  -- Validar storage_mode
  IF p_storage_mode NOT IN ('local', 'cloud', 'hybrid') THEN
    RAISE EXCEPTION 'INVALID_STORAGE_MODE: storage_mode must be local, cloud, or hybrid';
  END IF;

  -- Validar device_type
  IF p_device_type NOT IN ('laptop', 'tv', 'tablet', 'phone', 'other') THEN
    RAISE EXCEPTION 'INVALID_DEVICE_TYPE: device_type must be laptop, tv, tablet, phone, or other';
  END IF;

  -- Determinar si se requiere consentimiento (para cloud/hybrid)
  v_consent_required := p_storage_mode IN ('cloud', 'hybrid');

  -- Si se requiere consentimiento, validarlo
  IF v_consent_required THEN
    -- Verificar que el usuario tiene todos los consentimientos activos
    SELECT EXISTS (
      SELECT 1
      FROM user_consents
      WHERE user_id = p_user_id
      AND consent_type IN ('privacy', 'terms', 'parental', 'data_sharing')
      AND status = 'active'
      GROUP BY user_id
      HAVING COUNT(DISTINCT consent_type) = 4
    ) INTO v_consent_check_passed;

    IF NOT v_consent_check_passed THEN
      RAISE EXCEPTION 'CONSENT_REQUIRED: Active privacy, terms, parental, and data-sharing consent is required for cloud or hybrid storage';
    END IF;
  END IF;

  -- Insertar o actualizar device (upsert atómico)
  INSERT INTO devices_unified (
    device_id,
    device_type,
    device_name,
    owner_id,
    child_profile_id,
    organization_id,
    storage_mode,
    metadata,
    agent_version,
    os_info,
    hardware_info,
    status,
    last_heartbeat
  ) VALUES (
    p_device_id,
    p_device_type,
    COALESCE(p_device_name, p_device_type || '-' || LEFT(p_device_id, 8)),
    p_user_id,
    p_child_profile_id,
    p_organization_id,
    p_storage_mode,
    p_metadata,
    p_agent_version,
    p_os_info,
    p_hardware_info,
    'online',
    NOW()
  )
  ON CONFLICT (device_id) DO UPDATE SET
    device_name = EXCLUDED.device_name,
    storage_mode = EXCLUDED.storage_mode,
    metadata = EXCLUDED.metadata,
    agent_version = EXCLUDED.agent_version,
    os_info = EXCLUDED.os_info,
    hardware_info = EXCLUDED.hardware_info,
    status = 'online',
    last_heartbeat = NOW(),
    updated_at = NOW()
  RETURNING id INTO v_device_id;

  -- Retornar resultado exitoso
  RETURN jsonb_build_object(
    'success', true,
    'device_id', p_device_id,
    'device_uuid', v_device_id,
    'storage_mode', p_storage_mode,
    'consent_required', v_consent_required,
    'consent_check_passed', v_consent_check_passed,
    'message', 'Device registered with atomic consent check'
  );

EXCEPTION
  WHEN OTHERS THEN
    -- Retornar error en formato JSON para fácil manejo en TypeScript
    RETURN jsonb_build_object(
      'success', false,
      'error', SQLERRM,
      'error_code', SQLSTATE,
      'message', 'Atomic registration failed: ' || SQLERRM
    );
END;
$$;

-- Crear función RPC para cambio atómico de storage mode con validación de consentimiento
CREATE OR REPLACE FUNCTION change_storage_mode_atomic(
  p_device_id TEXT,
  p_user_id UUID,
  p_new_storage_mode TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_owner_id UUID;
  v_consent_required BOOLEAN := FALSE;
  v_consent_check_passed BOOLEAN := FALSE;
BEGIN
  -- Validar storage_mode
  IF p_new_storage_mode NOT IN ('local', 'cloud', 'hybrid') THEN
    RAISE EXCEPTION 'INVALID_STORAGE_MODE: storage_mode must be local, cloud, or hybrid';
  END IF;

  -- Verificar ownership
  SELECT owner_id INTO v_current_owner_id
  FROM devices_unified
  WHERE device_id = p_device_id;

  IF v_current_owner_id IS NULL THEN
    RAISE EXCEPTION 'DEVICE_NOT_FOUND: Device does not exist';
  END IF;

  IF v_current_owner_id != p_user_id THEN
    RAISE EXCEPTION 'FORBIDDEN: Device does not belong to user';
  END IF;

  -- Determinar si se requiere consentimiento (para cloud/hybrid)
  v_consent_required := p_new_storage_mode IN ('cloud', 'hybrid');

  -- Si se requiere consentimiento, validarlo
  IF v_consent_required THEN
    SELECT EXISTS (
      SELECT 1
      FROM user_consents
      WHERE user_id = p_user_id
      AND consent_type IN ('privacy', 'terms', 'parental', 'data_sharing')
      AND status = 'active'
      GROUP BY user_id
      HAVING COUNT(DISTINCT consent_type) = 4
    ) INTO v_consent_check_passed;

    IF NOT v_consent_check_passed THEN
      RAISE EXCEPTION 'CONSENT_REQUIRED: Active consent is required for cloud or hybrid storage';
    END IF;
  END IF;

  -- Actualizar storage mode atómicamente
  UPDATE devices_unified
  SET
    storage_mode = p_new_storage_mode,
    updated_at = NOW()
  WHERE device_id = p_device_id
  AND owner_id = p_user_id;

  -- Retornar resultado exitoso
  RETURN jsonb_build_object(
    'success', true,
    'device_id', p_device_id,
    'new_storage_mode', p_new_storage_mode,
    'consent_required', v_consent_required,
    'consent_check_passed', v_consent_check_passed,
    'message', 'Storage mode changed atomically'
  );

EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', SQLERRM,
      'error_code', SQLSTATE,
      'message', 'Atomic storage mode change failed: ' || SQLERRM
    );
END;
$$;

-- Grant execute permissions a authenticated users
GRANT EXECUTE ON FUNCTION register_device_with_consent TO authenticated;
GRANT EXECUTE ON FUNCTION change_storage_mode_atomic TO authenticated;
