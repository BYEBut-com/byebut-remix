-- ============================================================================
-- MIGRATION: GDPR RPC Hardening (correctiva de 20261127000002_missing_rpcs.sql)
-- ============================================================================
-- Corrige los 6 RPCs de borrado de datos (sección 2 y 3 de la migración
-- original) según docs/GDPR_RPC_REVIEW.md. El archivo original NO se modifica
-- (queda como historia); esta migración los recrea endurecidos.
--
-- CALLERS REALES (verificado 2026-11-29, todos server-side con service role):
--   * server/services/minorDataDeletionService.ts  → supabase.rpc (service key)
--       request_minor_data_deletion{user_id_param, requested_by_param,
--         reason_param}  (+ grace_period_days_param agregado en esta iteración)
--       check_retention_policies()
--       permanent_minor_data_deletion{user_id_param}
--   * server/services/deletionService.ts           → supabase.rpc (service key)
--       create_deletion_request{user_id_param, requested_by_param,
--         grace_period_days_param, admin_notes_param}
--       cancel_deletion_request{request_id_param, cancelled_by_param,
--         cancellation_reason_param}
--       process_pending_deletions()
--   * server/integration/gdprSecurityIntegration.ts → pool.query POSICIONAL
--       create_deletion_request($1,'user',7)
--       cancel_deletion_request($1,$2)
--   * Cron: processPermanentMinorDeletions / processPendingDeletions.
--
-- DECISIÓN DE AUTH: ningún caller usa JWT de usuario final → todos los RPCs
-- quedan EXECUTE solo para service_role. Además cada función valida adentro:
--   - "backend confiable" = sin claims JWT de PostgREST (pool.query directo)
--     o role=service_role en el JWT → pasa siempre.
--   - Con JWT de usuario (authenticated/anon): solo self (auth.uid()=target)
--     o admin (jwt role='admin'). anon queda rechazado siempre (uid NULL).
--
-- CAMBIOS DE FIRMA (DROP + CREATE, no OR REPLACE — Postgres no permite
-- cambiar firma/tipo de retorno con OR REPLACE):
--   * request_minor_data_deletion: + grace_period_days_param INTEGER DEFAULT NULL
--     (antes hardcodeaba 30d; el service calcula 0/7/30 y ahora lo envía).
--   * permanent_minor_data_deletion: mismo arg, retorno ampliado a
--     (success, deleted_rows, anonymized, details JSONB).
--   El resto conserva firma y retorno → se dropean igual por si prod tiene
--   overloads/variantes creadas a mano (ver §0).
--
-- INVENTARIO DE PURGA (_gdpr_purge_user_data) — tablas verificadas en
-- migraciones; cada DELETE está guardado por to_regclass() por si prod difiere.
-- Supuestos que REQUIEREN verificación humana contra prod (ver §9):
--   S1. child_profiles no tiene columna user_id: la fila del menor se intenta
--       borrar por child_id = user_id::text (además de parent_user_id, que cubre
--       "hijos del menor"). Si en prod el vínculo es otro, ajustar.
--   S2. devices_unified.user_id/owner_id/assigned_member_id/child_profile_id
--       referencian al usuario o a child_profiles; el purge borra por esas
--       columnas + child_device_id en las tablas hijas (snapshot de ids tomado
--       ANTES de borrar, para no depender del orden).
--   S3. enforcement_rules/screen_time_*/device_rules cuelgan de
--       devices_unified.id (child_device_id) → se resuelven vía los ids de
--       devices del usuario ANTES de borrarlas.
--   S4. parental_consent(.user_id) y parental_consent_audit.user_id son TEXT.
--   S5. auth.users NO se borra desde SQL: profiles.id tiene FK ON DELETE
--       CASCADE → borrarlo eliminaría el tombstone. La eliminación de
--       auth.users queda para Supabase Admin API (service-side, fuera de scope).
--   S6. audit_log/admin_audit_log se CONSERVAN (retención por interés legítimo
--       / evidencia de compliance); documentado, no es omisión.
--   S7. family_challenges es dato compartido de la familia → se quita al menor
--       de participants[], no se borra el challenge.
--
-- VERIFICACIÓN POST-MIGRACIÓN (correr en prod):
--   \df+ public.request_minor_data_deletion   -- firma nueva con 4 params
--   select proname, proacl from pg_proc p join pg_namespace n on n.oid=p.pronamespace
--     where n.nspname='public' and proname in
--     ('request_minor_data_deletion','check_retention_policies',
--      'permanent_minor_data_deletion','create_deletion_request',
--      'cancel_deletion_request','process_pending_deletions');
--     -- proacl debe mostrar solo service_role=X/... (sin PUBLIC/anon/authenticated)
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--     where conrelid='public.deletion_requests'::regclass and contype='c';
--     -- debe existir UN solo check de status con todos los valores
--   select column_name from information_schema.columns
--     where table_schema='public' and table_name='profiles' and column_name in
--     ('deletion_requested_by','deletion_reason','data_retention_policy');
-- ============================================================================

-- ─── 0. Drop de TODAS las variantes/overloads de los 6 RPCs ────────────────
-- Si prod tiene una firma distinta (creada a mano), un CREATE OR REPLACE no la
-- toca y quedan overloads ambiguos para supabase.rpc con named params.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT n.nspname || '.' || p.proname || '(' ||
           pg_get_function_identity_arguments(p.oid) || ')' AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'request_minor_data_deletion',
        'check_retention_policies',
        'permanent_minor_data_deletion',
        'create_deletion_request',
        'cancel_deletion_request',
        'process_pending_deletions'
      )
  LOOP
    EXECUTE format('DROP FUNCTION %s', r.sig);
  END LOOP;
END $$;

-- ─── 1. Columnas faltantes (review §5.1) ───────────────────────────────────
-- Columnas base del flujo de borrado (las crea 20261127000002; se repiten
-- acá con IF NOT EXISTS por si el orden de aplicación difiere en algún env).
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS is_minor BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS soft_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS soft_deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS permanently_deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS data_retention_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS birth_date DATE;

-- minorDataDeletionService lee/escribe estas columnas de profiles.
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS deletion_requested_by TEXT,
  ADD COLUMN IF NOT EXISTS deletion_reason TEXT,
  ADD COLUMN IF NOT EXISTS data_retention_policy TEXT;

-- deletionService.retryDeletionRequest escribe last_error/next_retry_at.
-- (En prod ya existen ambos — IF NOT EXISTS = no-op.)
ALTER TABLE IF EXISTS public.deletion_requests
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ;

-- Columnas que create_deletion_request / process_pending_deletions usan y
-- que el schema REAL de prod (reports/prod-schema-2026-11-28.json) no tiene:
-- email, reason, requested_by_type, scheduled_deletion_at, completed_at.
-- 20261127000002 ya las crea; se repiten acá por si el orden difiere.
ALTER TABLE IF EXISTS public.deletion_requests
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS reason TEXT,
  ADD COLUMN IF NOT EXISTS requested_by_type TEXT,
  ADD COLUMN IF NOT EXISTS scheduled_deletion_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS effective_deletion_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- CHECK de status: prod pudo haber creado el constraint con otro nombre
-- (review §5.2). Se dropean TODOS los CHECK de la tabla que mencionen status
-- y se recrea uno canónico con el set completo de valores que el código usa.
DO $$
DECLARE
  r RECORD;
BEGIN
  IF to_regclass('public.deletion_requests') IS NULL THEN
    RETURN;
  END IF;

  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.deletion_requests'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.deletion_requests DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE IF EXISTS public.deletion_requests
  DROP CONSTRAINT IF EXISTS deletion_requests_status_check;
-- NOT VALID: no escanea filas existentes (evita fallar el apply si prod
-- tiene statuses históricos raros); se sigue enforceando en INSERT/UPDATE.
ALTER TABLE IF EXISTS public.deletion_requests
  ADD CONSTRAINT deletion_requests_status_check
  CHECK (status IN ('pending','pending_deletion','processing','in_progress',
                    'completed','failed','cancelled'))
  NOT VALID;

-- CHECK de requested_by: el de prod solo admite
-- ('user','admin','system','legal'); los callers mandan también
-- 'parent'/'legal_guardian'/'legal_authority' (body sin validar +
-- MinorDeletionRequester). 20261127000002 ya lo amplía; se repite por si el
-- orden difiere. Superset del set de prod → filas existentes válidas.
DO $$
DECLARE
  r RECORD;
BEGIN
  IF to_regclass('public.deletion_requests') IS NULL THEN
    RETURN;
  END IF;
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.deletion_requests'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%requested_by%'
  LOOP
    EXECUTE format('ALTER TABLE public.deletion_requests DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE IF EXISTS public.deletion_requests
  ADD CONSTRAINT deletion_requests_requested_by_check
  CHECK (requested_by IN ('user','admin','system','legal','parent',
                          'legal_guardian','legal_authority','gdpr'))
  NOT VALID;

-- ─── 2. Helpers internos de auth ───────────────────────────────────────────
-- _gdpr_is_trusted_backend: true si la llamada viene sin JWT de PostgREST
-- (pool.query / conexión pg directa del backend) o con role=service_role.
CREATE OR REPLACE FUNCTION public._gdpr_is_trusted_backend()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claims TEXT;
  v_role   TEXT;
BEGIN
  BEGIN
    v_claims := current_setting('request.jwt.claims', true);
  EXCEPTION WHEN OTHERS THEN
    v_claims := NULL;
  END;

  -- Sin claims JWT → canal directo de backend (pg pool), confiable.
  IF v_claims IS NULL THEN
    RETURN TRUE;
  END IF;

  BEGIN
    v_role := auth.role();
  EXCEPTION WHEN OTHERS THEN
    v_role := NULL;
  END;

  RETURN v_role = 'service_role';
END;
$$;

-- _gdpr_assert_target: backend confiable, o el propio usuario, o admin.
CREATE OR REPLACE FUNCTION public._gdpr_assert_target(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role TEXT;
BEGIN
  IF public._gdpr_is_trusted_backend() THEN
    RETURN;
  END IF;

  IF auth.uid() = p_user_id THEN
    RETURN;
  END IF;

  BEGIN
    v_jwt_role := auth.jwt() ->> 'role';
  EXCEPTION WHEN OTHERS THEN
    v_jwt_role := NULL;
  END;

  IF v_jwt_role = 'admin' THEN
    RETURN;
  END IF;

  RAISE EXCEPTION 'gdpr_forbidden: caller cannot act on user %', p_user_id
    USING ERRCODE = '42501';
END;
$$;

-- _gdpr_assert_admin_or_backend: solo backend confiable o JWT admin.
-- Para funciones de listado/proceso batch que no tienen un "target" único.
CREATE OR REPLACE FUNCTION public._gdpr_assert_admin_or_backend()
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role TEXT;
BEGIN
  IF public._gdpr_is_trusted_backend() THEN
    RETURN;
  END IF;

  BEGIN
    v_jwt_role := auth.jwt() ->> 'role';
  EXCEPTION WHEN OTHERS THEN
    v_jwt_role := NULL;
  END;

  IF v_jwt_role = 'admin' THEN
    RETURN;
  END IF;

  RAISE EXCEPTION 'gdpr_forbidden: admin or service backend required'
    USING ERRCODE = '42501';
END;
$$;

-- ─── 3. Purga real de datos de usuario (_gdpr_purge_user_data) ─────────────
-- Borra el inventario de tablas de dominio del usuario y anonimiza profiles.
-- NO incluye auth.users (ver supuestos S5) ni audit_log (S6).
-- Idempotente: si el perfil ya está anonimizado, igual completa el resto.
CREATE OR REPLACE FUNCTION public._gdpr_purge_user_data(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_counts   JSONB := '{}'::jsonb;
  v_devices  UUID[];
  v_childp   UUID[];
  v_devtext  TEXT[];
  v_n        INTEGER;
  v_deleted_at TIMESTAMPTZ := now();
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'gdpr_purge_missing_user_id' USING ERRCODE = '22004';
  END IF;

  -- Snapshot de child_profiles ANTES de borrarlas: devices_unified.child_profile_id
  -- las referencia y hay que resolverlos con los ids ya capturados.
  IF to_regclass('public.child_profiles') IS NOT NULL THEN
    SELECT array_agg(cp.id) INTO v_childp
    FROM public.child_profiles cp
    WHERE cp.parent_user_id = p_user_id
       OR cp.child_id = p_user_id::text;
  END IF;

  -- Snapshot de devices del usuario (se usan para tablas hijas por
  -- child_device_id / device_id antes de borrar devices_unified).
  SELECT array_agg(d.id) INTO v_devices
  FROM public.devices_unified d
  WHERE d.user_id = p_user_id
     OR d.owner_id = p_user_id
     OR d.assigned_member_id = p_user_id
     OR d.child_profile_id = ANY (COALESCE(v_childp, '{}'::uuid[]));

  SELECT array_agg(d.device_id) INTO v_devtext
  FROM public.devices_unified d
  WHERE d.id = ANY (COALESCE(v_devices, '{}'::uuid[]));

  -- Tablas colgando del device (child_device_id = devices_unified.id).
  IF to_regclass('public.enforcement_rules') IS NOT NULL AND v_devices IS NOT NULL THEN
    DELETE FROM public.enforcement_rules WHERE child_device_id = ANY (v_devices);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('enforcement_rules', v_n);
  END IF;

  IF to_regclass('public.screen_time_sessions') IS NOT NULL AND v_devices IS NOT NULL THEN
    DELETE FROM public.screen_time_sessions WHERE child_device_id = ANY (v_devices);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('screen_time_sessions', v_n);
  END IF;

  IF to_regclass('public.screen_time_daily_summary') IS NOT NULL AND v_devices IS NOT NULL THEN
    DELETE FROM public.screen_time_daily_summary WHERE child_device_id = ANY (v_devices);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('screen_time_daily_summary', v_n);
  END IF;

  IF to_regclass('public.device_rules') IS NOT NULL AND v_devices IS NOT NULL THEN
    DELETE FROM public.device_rules WHERE child_device_id = ANY (v_devices);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('device_rules', v_n);
  END IF;

  -- child_profiles: hijos DEL usuario (parent_user_id) + fila propia del
  -- menor si child_id guarda el uuid del auth user (supuesto S1).
  IF to_regclass('public.child_profiles') IS NOT NULL THEN
    DELETE FROM public.child_profiles
    WHERE parent_user_id = p_user_id
       OR child_id = p_user_id::text;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('child_profiles', v_n);
  END IF;

  -- Devices del usuario (después de sus tablas hijas). child_profile_id se
  -- resuelve con el snapshot v_childp (child_profiles ya fue borrada).
  IF to_regclass('public.devices_unified') IS NOT NULL THEN
    DELETE FROM public.devices_unified
    WHERE user_id = p_user_id
       OR owner_id = p_user_id
       OR assigned_member_id = p_user_id
       OR child_profile_id = ANY (COALESCE(v_childp, '{}'::uuid[]));
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('devices_unified', v_n);
  END IF;

  -- Telemetría / carbon ligadas al device (device_id TEXT = devices_unified.device_id).
  IF to_regclass('public.device_telemetry') IS NOT NULL AND v_devtext IS NOT NULL THEN
    DELETE FROM public.device_telemetry
    WHERE user_id = p_user_id OR device_id = ANY (v_devtext);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('device_telemetry', v_n);
  END IF;

  -- carbon_logs.device_id es UUID en prod (dump 2026-11-28) y v_devtext es
  -- text[] → comparar via ::text. Además se cubre user_id directo (uuid):
  -- hay carbon_logs del usuario sin device_id resoluble.
  IF to_regclass('public.carbon_logs') IS NOT NULL THEN
    DELETE FROM public.carbon_logs
    WHERE user_id = p_user_id
       OR (v_devtext IS NOT NULL AND device_id::text = ANY (v_devtext));
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('carbon_logs', v_n);
  END IF;

  IF to_regclass('public.carbon_savings_log') IS NOT NULL AND v_devtext IS NOT NULL THEN
    DELETE FROM public.carbon_savings_log WHERE device_id = ANY (v_devtext);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('carbon_savings_log', v_n);
  END IF;

  -- device_unlock_tokens: devices puede ser VIEW en prod → solo si es tabla.
  IF to_regclass('public.device_unlock_tokens') IS NOT NULL
     AND to_regclass('public.devices') IS NOT NULL
     AND (SELECT c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relname = 'devices') = 'r' THEN
    DELETE FROM public.device_unlock_tokens
    WHERE device_id IN (
      SELECT d.id FROM public.devices d
      WHERE d.owner_user_id = p_user_id OR d.owner_id = p_user_id
    );
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('device_unlock_tokens', v_n);
  END IF;

  IF to_regclass('public.device_enrollments') IS NOT NULL THEN
    DELETE FROM public.device_enrollments WHERE owner_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('device_enrollments', v_n);
  END IF;

  -- Tablas de dominio con user_id directo.
  IF to_regclass('public.screen_time_logs') IS NOT NULL THEN
    DELETE FROM public.screen_time_logs WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('screen_time_logs', v_n);
  END IF;

  IF to_regclass('public.family_state') IS NOT NULL THEN
    DELETE FROM public.family_state WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('family_state', v_n);
  END IF;

  IF to_regclass('public.xp_transactions') IS NOT NULL THEN
    DELETE FROM public.xp_transactions WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('xp_transactions', v_n);
  END IF;

  IF to_regclass('public.kid_habits') IS NOT NULL THEN
    DELETE FROM public.kid_habits WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('kid_habits', v_n);
  END IF;

  IF to_regclass('public.family_messages') IS NOT NULL THEN
    DELETE FROM public.family_messages WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('family_messages', v_n);
  END IF;

  IF to_regclass('public.medals_of_honor') IS NOT NULL THEN
    DELETE FROM public.medals_of_honor WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('medals_of_honor', v_n);
  END IF;

  IF to_regclass('public.family_members') IS NOT NULL THEN
    DELETE FROM public.family_members WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('family_members', v_n);
  END IF;

  IF to_regclass('public.reward_requests') IS NOT NULL THEN
    DELETE FROM public.reward_requests WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('reward_requests', v_n);
  END IF;

  IF to_regclass('public.weekend_quests') IS NOT NULL THEN
    DELETE FROM public.weekend_quests WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('weekend_quests', v_n);
  END IF;

  IF to_regclass('public.videos') IS NOT NULL THEN
    DELETE FROM public.videos WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('videos', v_n);
  END IF;

  -- family_challenges: dato compartido → se remueve al usuario de participants.
  IF to_regclass('public.family_challenges') IS NOT NULL THEN
    UPDATE public.family_challenges
    SET participants = array_remove(participants, p_user_id)
    WHERE p_user_id = ANY (participants);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('family_challenges_participants_removed', v_n);
  END IF;

  -- Consentimientos (user_id uuid en consents/data_consent_records;
  -- TEXT en parental_consent*/supuesto S4).
  IF to_regclass('public.consents') IS NOT NULL THEN
    DELETE FROM public.consents WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('consents', v_n);
  END IF;

  IF to_regclass('public.data_consent_records') IS NOT NULL THEN
    DELETE FROM public.data_consent_records WHERE user_id = p_user_id;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('data_consent_records', v_n);
  END IF;

  -- parental_consent*/user_id es TEXT hoy pero type_alignment
  -- (20261127000003) puede convertirla a uuid → comparar ::text en ambos
  -- lados funciona para los dos tipos.
  IF to_regclass('public.parental_consent') IS NOT NULL THEN
    DELETE FROM public.parental_consent WHERE user_id::text = p_user_id::text;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('parental_consent', v_n);
  END IF;

  IF to_regclass('public.parental_consent_audit') IS NOT NULL THEN
    DELETE FROM public.parental_consent_audit WHERE user_id::text = p_user_id::text;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('parental_consent_audit', v_n);
  END IF;

  -- verification_codes: por user_id o por el email actual del perfil.
  IF to_regclass('public.verification_codes') IS NOT NULL THEN
    DELETE FROM public.verification_codes
    WHERE user_id = p_user_id
       OR email = (SELECT email FROM public.profiles WHERE id = p_user_id);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_counts := v_counts || jsonb_build_object('verification_codes', v_n);
  END IF;

  -- ─── Anonimización de profiles (tombstone) ────────────────────────────
  -- email NOT NULL + CHECK de formato → se reemplaza por un alias válido y
  -- único por usuario. Se conservan id/is_minor/soft_deleted como evidencia.
  UPDATE public.profiles
  SET email = 'deleted-' || replace(p_user_id::text, '-', '') || '@deleted.invalid',
      display_name = '[deleted]',
      full_name = NULL,
      avatar_url = NULL,
      birth_date = NULL,
      permanently_deleted_at = v_deleted_at,
      updated_at = v_deleted_at
  WHERE id = p_user_id;

  RETURN v_counts || jsonb_build_object(
    'purged_at', v_deleted_at,
    'profile_anonimized', FOUND
  );
END;
$$;

-- ─── 4. RPCs endurecidos ───────────────────────────────────────────────────

-- request_minor_data_deletion: firma NUEVA (grace_period_days_param).
-- Valida is_minor/FOUND dentro de la función (review §2.3-2.4), persiste
-- reason/requested_by en profiles (review §2.1) y usa el grace real (§2.2).
CREATE FUNCTION public.request_minor_data_deletion(
  user_id_param UUID,
  requested_by_param TEXT DEFAULT 'user',
  reason_param TEXT DEFAULT NULL,
  grace_period_days_param INTEGER DEFAULT NULL
)
RETURNS TABLE(soft_deleted_at TIMESTAMPTZ, data_retention_until TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_now     TIMESTAMPTZ := now();
  v_grace   INTEGER;
BEGIN
  PERFORM public._gdpr_assert_target(user_id_param);

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = user_id_param
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found: %', user_id_param USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_profile.is_minor THEN
    RAISE EXCEPTION 'not_a_minor: deletion endpoint is for minors only'
      USING ERRCODE = '22023';
  END IF;

  IF v_profile.permanently_deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'already_permanently_deleted' USING ERRCODE = '22023';
  END IF;

  IF v_profile.soft_deleted THEN
    RAISE EXCEPTION 'already_marked_for_deletion' USING ERRCODE = '22023';
  END IF;

  -- Grace: el service manda 0 (immediate/legal), 7 (parent) o 30 (resto).
  -- Default 30 si no viene; se clampea a [0, 3650].
  v_grace := GREATEST(0, LEAST(COALESCE(grace_period_days_param, 30), 3650));

  UPDATE public.profiles
  SET soft_deleted = true,
      soft_deleted_at = v_now,
      data_retention_until = v_now + make_interval(days => v_grace),
      deletion_requested_by = requested_by_param,
      deletion_reason = reason_param,
      updated_at = v_now
  WHERE id = user_id_param;

  soft_deleted_at := v_now;
  data_retention_until := v_now + make_interval(days => v_grace);
  RETURN NEXT;
END;
$$;

-- check_retention_policies: solo backend/admin; policy real de la columna
-- data_retention_policy (review §4.1-4.2) y respeta legal_hold.
CREATE FUNCTION public.check_retention_policies()
RETURNS TABLE(user_id UUID, policy TEXT, retention_until TIMESTAMPTZ, action_required TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._gdpr_assert_admin_or_backend();

  RETURN QUERY
  SELECT
    p.id,
    COALESCE(NULLIF(p.data_retention_policy, ''), 'coppa_minor_data_retention')::TEXT AS policy,
    p.data_retention_until AS retention_until,
    CASE
      WHEN p.data_retention_policy = 'legal_hold'
        THEN 'legal_hold_no_expiry'
      WHEN p.soft_deleted
           AND p.data_retention_until IS NOT NULL
           AND p.data_retention_until <= now()
        THEN 'permanent_deletion_due'
      WHEN p.soft_deleted
        THEN 'awaiting_retention_period'
      WHEN p.data_retention_until IS NOT NULL
           AND p.data_retention_until <= now()
        THEN 'retention_expired'
      ELSE 'monitor'
    END AS action_required
  FROM public.profiles p
  WHERE p.is_minor = true;
END;
$$;

-- permanent_minor_data_deletion: PURGA REAL vía _gdpr_purge_user_data.
-- Elegibilidad dentro de la función (review §3.3): is_minor + soft_deleted +
-- retention vencida + sin legal_hold + no purgado antes.
CREATE FUNCTION public.permanent_minor_data_deletion(
  user_id_param UUID
)
RETURNS TABLE(success BOOLEAN, deleted_rows INTEGER, anonymized BOOLEAN, details JSONB)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_counts  JSONB;
  v_total   INTEGER;
BEGIN
  PERFORM public._gdpr_assert_target(user_id_param);

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = user_id_param
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found: %', user_id_param USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_profile.is_minor THEN
    RAISE EXCEPTION 'not_a_minor: use process_pending_deletions for GDPR requests'
      USING ERRCODE = '22023';
  END IF;

  IF v_profile.permanently_deleted_at IS NOT NULL THEN
    -- Idempotente: ya fue purgado.
    success := true;
    deleted_rows := 0;
    anonymized := true;
    details := jsonb_build_object('note', 'already_permanently_deleted');
    RETURN NEXT;
    RETURN;
  END IF;

  IF NOT v_profile.soft_deleted THEN
    RAISE EXCEPTION 'not_soft_deleted: minor was not marked for deletion'
      USING ERRCODE = '22023';
  END IF;

  IF v_profile.data_retention_policy = 'legal_hold' THEN
    RAISE EXCEPTION 'legal_hold_active: retention policy blocks deletion'
      USING ERRCODE = '22023';
  END IF;

  IF v_profile.data_retention_until IS NULL
     OR v_profile.data_retention_until > now() THEN
    RAISE EXCEPTION 'retention_not_expired: grace period still active'
      USING ERRCODE = '22023';
  END IF;

  v_counts := public._gdpr_purge_user_data(user_id_param);

  SELECT COALESCE(SUM(value::text::integer), 0) INTO v_total
  FROM jsonb_each(v_counts)
  WHERE key <> 'purged_at' AND key <> 'profile_anonimized';

  success := true;
  deleted_rows := v_total;
  anonymized := (v_counts ->> 'profile_anonimized')::boolean;
  details := v_counts;
  RETURN NEXT;
END;
$$;

-- create_deletion_request: auth + dedup de requests activos (review §5.5).
CREATE FUNCTION public.create_deletion_request(
  user_id_param UUID,
  requested_by_param TEXT DEFAULT 'user',
  grace_period_days_param INTEGER DEFAULT 7,
  admin_notes_param TEXT DEFAULT NULL
)
RETURNS TABLE(
  id UUID,
  user_id UUID,
  status TEXT,
  requested_by TEXT,
  grace_period_days INTEGER,
  grace_period_ends_at TIMESTAMPTZ,
  scheduled_deletion_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  -- Prod: grace_period_days tiene CHECK (0..90) → clamp al rango válido.
  v_grace INTEGER := GREATEST(0, LEAST(COALESCE(grace_period_days_param, 7), 90));
  v_end TIMESTAMPTZ := now() + make_interval(days => v_grace);
  -- Prod: requested_by tiene CHECK (set ampliado en §1). requestedBy llega
  -- sin validar desde req.body → se sanea; el crudo queda en
  -- requested_by_type.
  v_requested_by TEXT := CASE
    WHEN requested_by_param IN ('user','admin','system','legal','parent',
                                'legal_guardian','legal_authority','gdpr')
      THEN requested_by_param
    ELSE 'user'
  END;
BEGIN
  PERFORM public._gdpr_assert_target(user_id_param);

  -- Dedup atómico: un solo request activo por usuario.
  IF EXISTS (
    SELECT 1 FROM public.deletion_requests
    WHERE user_id = user_id_param
      AND status IN ('pending','pending_deletion','processing','in_progress')
  ) THEN
    RAISE EXCEPTION 'active_deletion_request_exists for user %', user_id_param
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.deletion_requests
    (user_id, email, reason, status, requested_by, requested_by_type,
     grace_period_days, admin_notes, grace_period_ends_at,
     scheduled_deletion_at, effective_deletion_at, requested_at)
  VALUES
    (user_id_param,
     COALESCE((SELECT email::text FROM public.profiles WHERE id = user_id_param), ''),
     NULL,
     'pending',
     v_requested_by,
     requested_by_param,
     v_grace,
     admin_notes_param,
     v_end,
     v_end,
     v_end,
     now())
  RETURNING deletion_requests.id INTO v_id;

  id := v_id;
  user_id := user_id_param;
  status := 'pending';
  requested_by := v_requested_by;
  grace_period_days := v_grace;
  grace_period_ends_at := v_end;
  scheduled_deletion_at := v_end;
  RETURN NEXT;
END;
$$;

-- cancel_deletion_request: ownership real (review §4.4/§5.4) — un usuario
-- solo cancela SU request; admin/backend pueden cancelar cualquiera.
CREATE FUNCTION public.cancel_deletion_request(
  request_id_param UUID,
  cancelled_by_param TEXT DEFAULT NULL,
  cancellation_reason_param TEXT DEFAULT NULL
)
RETURNS TABLE(cancelled BOOLEAN, status TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status TEXT;
  v_owner  UUID;
  v_jwt_role TEXT;
BEGIN
  IF NOT public._gdpr_is_trusted_backend() THEN
    SELECT user_id INTO v_owner
    FROM public.deletion_requests
    WHERE id = request_id_param;

    IF auth.uid() IS DISTINCT FROM v_owner THEN
      BEGIN
        v_jwt_role := auth.jwt() ->> 'role';
      EXCEPTION WHEN OTHERS THEN
        v_jwt_role := NULL;
      END;
      IF v_jwt_role IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'gdpr_forbidden: cannot cancel deletion request %', request_id_param
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  -- Prod: cancelled_by es UUID (el param queda TEXT para no romper la
  -- firma/grants). Se castea solo si tiene formato uuid; si no, NULL —
  -- nunca rompe la cancelación por un requester no-uuid.
  UPDATE public.deletion_requests
  SET status = 'cancelled',
      cancelled_by = CASE
        WHEN cancelled_by_param ~*
             '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN cancelled_by_param::uuid
        ELSE NULL END,
      cancellation_reason = cancellation_reason_param,
      cancelled_at = now()
  -- `status` calificado: la función tiene OUT param `status` (RETURNS TABLE)
  -- y sin calificar plpgsql lo marca ambiguo con la columna.
  WHERE id = request_id_param
    AND deletion_requests.status IN ('pending','pending_deletion','processing','in_progress');

  cancelled := FOUND;
  SELECT deletion_requests.status INTO v_status
  FROM public.deletion_requests
  WHERE deletion_requests.id = request_id_param;
  status := v_status;
  RETURN NEXT;
END;
$$;

-- process_pending_deletions: PURGA REAL por request vencido (review §5.3).
-- Por cada request due: legal_hold → failed; purge OK → completed;
-- cualquier error → failed + last_error + next_retry_at (nunca 'completed'
-- sin purgar). Todo dentro de subtransacciones por request (EXCEPTION block).
CREATE FUNCTION public.process_pending_deletions()
RETURNS TABLE(processed_count INTEGER, failed_count INTEGER, details JSONB)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req       RECORD;
  v_processed INTEGER := 0;
  v_failed    INTEGER := 0;
  v_details   JSONB := '[]'::jsonb;
BEGIN
  PERFORM public._gdpr_assert_admin_or_backend();

  FOR v_req IN
    SELECT id, user_id
    FROM public.deletion_requests
    WHERE status IN ('pending','pending_deletion','processing','in_progress')
      AND COALESCE(grace_period_ends_at, scheduled_deletion_at, requested_at) <= now()
    ORDER BY requested_at
    FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      IF v_req.user_id IS NULL THEN
        RAISE EXCEPTION 'missing_user_id: deletion_requests.user_id is null';
      END IF;

      IF EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = v_req.user_id
          AND p.data_retention_policy = 'legal_hold'
      ) THEN
        RAISE EXCEPTION 'legal_hold_active for user %', v_req.user_id;
      END IF;

      PERFORM public._gdpr_purge_user_data(v_req.user_id);

      UPDATE public.deletion_requests
      SET status = 'completed',
          completed_at = now(),
          processed_at = now(),
          last_error = NULL,
          next_retry_at = NULL
      WHERE id = v_req.id;

      v_processed := v_processed + 1;
      v_details := v_details || jsonb_build_object(
        'request_id', v_req.id,
        'user_id', v_req.user_id,
        'result', 'completed'
      );
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.deletion_requests
      SET status = 'failed',
          last_error = SQLERRM,
          next_retry_at = now() + INTERVAL '1 hour',
          processed_at = now()
      WHERE id = v_req.id;

      v_failed := v_failed + 1;
      v_details := v_details || jsonb_build_object(
        'request_id', v_req.id,
        'user_id', v_req.user_id,
        'result', 'failed',
        'error', SQLERRM
      );
    END;
  END LOOP;

  processed_count := v_processed;
  failed_count := v_failed;
  details := v_details;
  RETURN NEXT;
END;
$$;

-- ─── 5. Grants: solo service_role ejecuta; helpers sin acceso directo ─────
REVOKE ALL ON FUNCTION public.request_minor_data_deletion(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_retention_policies() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.permanent_minor_data_deletion(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_deletion_request(UUID, TEXT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_deletion_request(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_pending_deletions() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.request_minor_data_deletion(UUID, TEXT, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_retention_policies() TO service_role;
GRANT EXECUTE ON FUNCTION public.permanent_minor_data_deletion(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_deletion_request(UUID, TEXT, INTEGER, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_deletion_request(UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.process_pending_deletions() TO service_role;

-- Helpers internos: nadie los ejecuta directo (las funciones SECURITY DEFINER
-- los llaman como owner). Se revoca de todos los roles de API.
REVOKE ALL ON FUNCTION public._gdpr_is_trusted_backend() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public._gdpr_assert_target(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public._gdpr_assert_admin_or_backend() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public._gdpr_purge_user_data(UUID) FROM PUBLIC, anon, authenticated, service_role;
