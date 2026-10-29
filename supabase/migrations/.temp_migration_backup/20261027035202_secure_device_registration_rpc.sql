-- Restrict device RPCs to the authenticated owner or the trusted backend role.
-- Keep SECURITY DEFINER because the server invokes these operations with its
-- service-role client; qualify objects and pin search_path to prevent shadowing.

CREATE OR REPLACE FUNCTION public.register_device_with_consent(
  p_device_id TEXT,
  p_user_id UUID,
  p_storage_mode TEXT,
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
SET search_path = ''
AS $$
DECLARE
  v_device_uuid UUID;
  v_consent_required BOOLEAN := FALSE;
  v_consent_check_passed BOOLEAN := FALSE;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN: User identity is required';
  END IF;

  IF COALESCE(auth.jwt() ->> 'role', '') <> 'service_role'
     AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'FORBIDDEN: Device registration must match the authenticated user';
  END IF;

  IF p_storage_mode IS NULL OR p_storage_mode NOT IN ('local', 'cloud', 'hybrid') THEN
    RAISE EXCEPTION 'INVALID_STORAGE_MODE: storage_mode must be local, cloud, or hybrid';
  END IF;

  IF p_device_type IS NULL OR p_device_type NOT IN ('laptop', 'tv', 'tablet', 'phone', 'other') THEN
    RAISE EXCEPTION 'INVALID_DEVICE_TYPE: device_type must be laptop, tv, tablet, phone, or other';
  END IF;

  IF p_child_profile_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.child_profiles AS profile
    WHERE profile.id = p_child_profile_id
      AND profile.parent_user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: Child profile does not belong to user';
  END IF;

  IF p_organization_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.organization_members AS member
    WHERE member.organization_id = p_organization_id
      AND member.user_id = p_user_id
      AND member.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: User is not an active member of the organization';
  END IF;

  v_consent_required := p_storage_mode IN ('cloud', 'hybrid');

  IF v_consent_required THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.user_consents AS consent
      WHERE consent.user_id = p_user_id
        AND consent.consent_type IN (
          'privacy_policy',
          'terms_of_service',
          'parental_consent',
          'data_sharing'
        )
        AND consent.is_active IS TRUE
      GROUP BY consent.user_id
      HAVING COUNT(DISTINCT consent.consent_type) = 4
    ) INTO v_consent_check_passed;

    IF NOT v_consent_check_passed THEN
      RAISE EXCEPTION 'CONSENT_REQUIRED: Active privacy, terms, parental, and data-sharing consent is required for cloud or hybrid storage';
    END IF;
  END IF;

  INSERT INTO public.devices_unified AS existing (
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
  WHERE existing.owner_id = p_user_id
  RETURNING id INTO v_device_uuid;

  IF v_device_uuid IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN: Device does not belong to user';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'success', TRUE,
    'device_id', p_device_id,
    'device_uuid', v_device_uuid,
    'storage_mode', p_storage_mode,
    'consent_required', v_consent_required,
    'consent_check_passed', v_consent_check_passed,
    'message', 'Device registered with atomic consent check'
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', FALSE,
      'error', SQLERRM,
      'error_code', SQLSTATE,
      'message', 'Atomic registration failed: ' || SQLERRM
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.change_storage_mode_atomic(
  p_device_id TEXT,
  p_user_id UUID,
  p_new_storage_mode TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_consent_required BOOLEAN := FALSE;
  v_consent_check_passed BOOLEAN := FALSE;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN: User identity is required';
  END IF;

  IF COALESCE(auth.jwt() ->> 'role', '') <> 'service_role'
     AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'FORBIDDEN: Storage mode change must match the authenticated user';
  END IF;

  IF p_new_storage_mode IS NULL OR p_new_storage_mode NOT IN ('local', 'cloud', 'hybrid') THEN
    RAISE EXCEPTION 'INVALID_STORAGE_MODE: storage_mode must be local, cloud, or hybrid';
  END IF;

  v_consent_required := p_new_storage_mode IN ('cloud', 'hybrid');

  IF v_consent_required THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.user_consents AS consent
      WHERE consent.user_id = p_user_id
        AND consent.consent_type IN (
          'privacy_policy',
          'terms_of_service',
          'parental_consent',
          'data_sharing'
        )
        AND consent.is_active IS TRUE
      GROUP BY consent.user_id
      HAVING COUNT(DISTINCT consent.consent_type) = 4
    ) INTO v_consent_check_passed;

    IF NOT v_consent_check_passed THEN
      RAISE EXCEPTION 'CONSENT_REQUIRED: Active consent is required for cloud or hybrid storage';
    END IF;
  END IF;

  UPDATE public.devices_unified
  SET storage_mode = p_new_storage_mode,
      updated_at = NOW()
  WHERE device_id = p_device_id
    AND owner_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DEVICE_NOT_FOUND: Device does not exist or does not belong to user';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'success', TRUE,
    'device_id', p_device_id,
    'new_storage_mode', p_new_storage_mode,
    'consent_required', v_consent_required,
    'consent_check_passed', v_consent_check_passed,
    'message', 'Storage mode changed atomically'
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', FALSE,
      'error', SQLERRM,
      'error_code', SQLSTATE,
      'message', 'Atomic storage mode change failed: ' || SQLERRM
    );
END;
$$;

REVOKE ALL ON FUNCTION public.register_device_with_consent(TEXT, UUID, TEXT, TEXT, TEXT, UUID, UUID, JSONB, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.change_storage_mode_atomic(TEXT, UUID, TEXT)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.register_device_with_consent(TEXT, UUID, TEXT, TEXT, TEXT, UUID, UUID, JSONB, TEXT, TEXT, JSONB)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.change_storage_mode_atomic(TEXT, UUID, TEXT)
  TO authenticated, service_role;