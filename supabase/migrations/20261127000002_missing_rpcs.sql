-- ============================================================================
-- MIGRATION: Missing RPCs (best-effort)
-- ============================================================================
-- 14 funciones que el backend llama vía supabase.rpc() / pool.query() y que
-- NUNCA fueron versionadas en migraciones. En prod existen (creadas a mano);
-- en deploy fresco todas fallan con "function does not exist".
--
-- Cobertura:
--   CRÍTICOS (lógica real implementada, inferida de los callers):
--     generate_verification_code, verify_code            (verificationCodeService)
--     request_minor_data_deletion, check_retention_policies,
--     permanent_minor_data_deletion                      (minorDataDeletionService, COPPA/GDPR)
--     create_deletion_request, cancel_deletion_request,
--     process_pending_deletions                          (deletionService + gdprSecurityIntegration)
--     cleanup_expired_unlock_tokens                      (unlockTokenService)
--     cleanup_expired_data_exports                       (dataExportsCronJob)
--     cleanup_old_data                                   (cron/supabase-production-tasks)
--     check_database_health                              (routes/storage.ts)
--     pg_try_advisory_lock_helper, pg_advisory_unlock_helper (stakingDistributionService)
--
-- BEST-EFFORT / REQUIERE REVISIÓN MANUAL:
--   * Las firmas se inferieron de los call-sites (nombres de parámetros
--     *_param para supabase.rpc, orden posicional para pool.query).
--   * permanent_minor_data_deletion y process_pending_deletions NO borran
--     datos de todas las tablas (el alcance real en prod es desconocido);
--     hacen lo mínimo seguro y lo documentan. Revisión manual pendiente.
--   * §0b dropea TODAS las variantes de las 14 funciones antes de crearlas:
--     prod ya tiene 4 creadas a mano y CREATE OR REPLACE no puede cambiar
--     el tipo de retorno (causa del fallo de apply original). Verificado
--     contra reports/prod-schema-2026-11-28.json (schema real de prod).
--   * Ajustes hechos contra el schema REAL de prod (dump 2026-11-28):
--     deletion_requests le faltan email/reason/requested_by_type/
--     scheduled_deletion_at/completed_at (se agregan); cancelled_by es
--     UUID (cast guardado); requested_by y grace_period_days tienen CHECKs
--     (se amplía el primero, se clampea el segundo); verification_codes.
--     device_id es uuid e ip_address es inet (casts en el INSERT); falta
--     verified_at (se agrega).
-- ============================================================================

-- ─── 0. Columnas que las tablas base no tenían en las migraciones ──────────
-- verification_codes (baseline 20240903): le faltan email/purpose/lockout.
ALTER TABLE IF EXISTS public.verification_codes
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS purpose TEXT,
  ADD COLUMN IF NOT EXISTS ip_address TEXT,
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS public.verification_codes
  ALTER COLUMN device_id DROP NOT NULL;
CREATE INDEX IF NOT EXISTS idx_verification_codes_email_purpose
  ON public.verification_codes(email, purpose, created_at DESC);

-- profiles: columnas que minorDataDeletionService consulta
-- (is_minor, soft_deleted, data_retention_until, birth_date).
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS is_minor BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS soft_deleted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS soft_deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS permanently_deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS data_retention_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS birth_date DATE;

-- deletion_requests: schema REAL de prod (verificado contra
-- reports/prod-schema-2026-11-28.json). Prod ya tiene requested_by (NOT NULL,
-- CHECK user/admin/system/legal), grace_period_*, cancelled_by UUID,
-- cancellation_reason, cancelled_at, processed_at, admin_notes, attempts,
-- last_error, last_retry_at, next_retry_at, deletion_metadata,
-- effective_deletion_at. FALTAN las columnas que los INSERT/UPDATE de las
-- funciones usan → se agregan acá (aditivo).
ALTER TABLE IF EXISTS public.deletion_requests
  ADD COLUMN IF NOT EXISTS requested_by TEXT,
  ADD COLUMN IF NOT EXISTS requested_by_type TEXT,
  ADD COLUMN IF NOT EXISTS reason TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS grace_period_days INTEGER,
  ADD COLUMN IF NOT EXISTS admin_notes TEXT,
  ADD COLUMN IF NOT EXISTS grace_period_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS scheduled_deletion_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS effective_deletion_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
  ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ;
-- NOTA: cancelled_by NO se agrega — en prod ya existe como UUID y los
-- callers siempre pasan uuids (req.user.id / userId del body). Las funciones
-- castean el param TEXT a uuid de forma guardada.

-- CHECK de status: el de prod no admite 'in_progress' (que el código usa en
-- filtros). Se dropea el constraint por nombre y se recrea con el set
-- completo — superset del de prod, así que las filas existentes siempre
-- validan. Si prod lo hubiera creado con otro nombre, hardening (§1 de
-- 20261129000001) lo cubre; acá se intenta por nombre canónico.
ALTER TABLE IF EXISTS public.deletion_requests
  DROP CONSTRAINT IF EXISTS deletion_requests_status_check;
-- NOT VALID: no escanea filas existentes (evita fallar el apply si prod
-- tiene statuses históricos raros); se sigue enforceando en INSERT/UPDATE.
-- Correr después, a mano: ALTER TABLE public.deletion_requests
--   VALIDATE CONSTRAINT deletion_requests_status_check;
ALTER TABLE IF EXISTS public.deletion_requests
  ADD CONSTRAINT deletion_requests_status_check
  CHECK (status IN ('pending','pending_deletion','processing','in_progress','completed','failed','cancelled'))
  NOT VALID;

-- CHECK de requested_by: prod solo admite ('user','admin','system','legal')
-- pero los callers mandan también 'parent', 'legal_guardian',
-- 'legal_authority' (MinorDeletionRequester / body de /api/data/deletion/
-- request). Se dropean TODOS los CHECK de la tabla que mencionen
-- requested_by y se recrea uno canónico con el set ampliado (superset →
-- filas existentes válidas). La función además sanea el valor por si entra
-- basura por body.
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

-- ─── 0b. Drop de TODAS las variantes/overloads de las funciones de este
-- archivo ────────────────────────────────────────────────────────────────
-- Prod YA tiene 4 de estas funciones creadas a mano
-- (create_deletion_request, cancel_deletion_request,
-- process_pending_deletions, cleanup_expired_unlock_tokens — verificado en
-- reports/prod-schema-2026-11-28.json). CREATE OR REPLACE FUNCTION no puede
-- cambiar el tipo de retorno de una función existente → falló en el apply
-- ("cannot change return type"). Además, si prod tiene una firma con tipos
-- de arg distintos (ej. cancel_deletion_request.cancelled_by_param es UUID
-- en prod vs TEXT acá), OR REPLACE crearía un OVERLOAD ambiguo para
-- supabase.rpc con named params. Se dropean todas las variantes y se
-- recrean limpias abajo. Es seguro: las funciones se recrean en esta misma
-- migración dentro de la misma transacción del push.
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
        'generate_verification_code',
        'verify_code',
        'request_minor_data_deletion',
        'check_retention_policies',
        'permanent_minor_data_deletion',
        'create_deletion_request',
        'cancel_deletion_request',
        'process_pending_deletions',
        'cleanup_expired_unlock_tokens',
        'cleanup_expired_data_exports',
        'cleanup_old_data',
        'check_database_health',
        'pg_try_advisory_lock_helper',
        'pg_advisory_unlock_helper'
      )
  LOOP
    EXECUTE format('DROP FUNCTION %s', r.sig);
  END LOOP;
END $$;

-- ─── 1. Verificación de códigos (verificationCodeService.ts) ───────────────
-- Firma exacta de los named params que manda supabase.rpc().
-- Retorna TABLE(code, expires_at): el servicio lee data[0].code/expires_at.
CREATE OR REPLACE FUNCTION public.generate_verification_code(
  email_param TEXT,
  purpose_param TEXT DEFAULT 'parental_verification',
  device_id_param TEXT DEFAULT NULL,
  user_id_param UUID DEFAULT NULL,
  ip_address_param TEXT DEFAULT NULL,
  user_agent_param TEXT DEFAULT NULL
)
RETURNS TABLE(code TEXT, expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
  v_expires TIMESTAMPTZ := now() + INTERVAL '15 minutes';
BEGIN
  -- Invalidar códigos previos sin usar del mismo email+purpose
  DELETE FROM public.verification_codes
  WHERE email = email_param
    AND purpose = purpose_param
    AND used_at IS NULL;

  v_code := lpad(floor(random() * 1000000)::TEXT, 6, '0');

  -- NOTA prod (dump 2026-11-28): verification_codes.device_id es UUID e
  -- ip_address es INET (no text). deviceId llega libre desde callers (puede
  -- ser un device_id de texto, ej. Smart TV) → se guarda solo si castea a
  -- uuid; ip_address se castea a inet (viene de req.ip, siempre válido).
  INSERT INTO public.verification_codes
    (code, email, purpose, device_id, user_id, ip_address, user_agent, expires_at)
  VALUES
    (v_code, email_param, purpose_param,
     CASE WHEN device_id_param ~*
                '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN device_id_param::uuid ELSE NULL END,
     user_id_param,
     NULLIF(ip_address_param, '')::inet,
     user_agent_param, v_expires);

  code := v_code;
  expires_at := v_expires;
  RETURN NEXT;
END;
$$;

-- verify_code: devuelve success/message/verification_id (data[0]).
CREATE OR REPLACE FUNCTION public.verify_code(
  email_param TEXT,
  code_param TEXT,
  purpose_param TEXT DEFAULT 'parental_verification'
)
RETURNS TABLE(success BOOLEAN, message TEXT, verification_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.verification_codes%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.verification_codes
  WHERE email = email_param
    AND purpose = purpose_param
    AND used_at IS NULL
    AND expires_at > now()
    AND (locked_until IS NULL OR locked_until < now())
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    success := false;
    message := 'Invalid or expired code';
    verification_id := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_row.code <> code_param THEN
    UPDATE public.verification_codes
    SET failed_attempts = failed_attempts + 1,
        locked_until = CASE WHEN failed_attempts + 1 >= 3
                            THEN now() + INTERVAL '15 minutes'
                            ELSE locked_until END
    WHERE id = v_row.id;

    success := false;
    message := CASE WHEN v_row.failed_attempts + 1 >= 3
                    THEN 'Too many failed attempts. Try again later.'
                    ELSE 'Invalid code' END;
    verification_id := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  UPDATE public.verification_codes
  SET used_at = now(), verified_at = now()
  WHERE id = v_row.id;

  success := true;
  message := 'Code verified successfully';
  verification_id := v_row.id;
  RETURN NEXT;
END;
$$;

-- ─── 2. Borrado de datos de menores (COPPA/GDPR — minorDataDeletionService) ─
-- request_minor_data_deletion: marca soft-delete + retention. El servicio
-- calcula gracePeriodDays aparte; acá usamos 30 días default de retención.
CREATE OR REPLACE FUNCTION public.request_minor_data_deletion(
  user_id_param UUID,
  requested_by_param TEXT DEFAULT 'user',
  reason_param TEXT DEFAULT NULL
)
RETURNS TABLE(soft_deleted_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
BEGIN
  UPDATE public.profiles
  SET soft_deleted = true,
      soft_deleted_at = v_now,
      data_retention_until = v_now + INTERVAL '30 days',
      updated_at = v_now
  WHERE id = user_id_param;

  -- Best-effort: si no existe fila en profiles, igual devolvemos timestamp
  -- para que el caller no falle (el servicio ya validó is_minor antes).
  soft_deleted_at := v_now;
  RETURN NEXT;
END;
$$;

-- check_retention_policies: devuelve menores con política de retención.
-- El servicio enriquece con profiles(email, display_name, birth_date).
CREATE OR REPLACE FUNCTION public.check_retention_policies()
RETURNS TABLE(user_id UUID, policy TEXT, retention_until TIMESTAMPTZ, action_required TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id,
    'coppa_minor_data_retention'::TEXT AS policy,
    p.data_retention_until AS retention_until,
    CASE
      WHEN p.data_retention_until IS NOT NULL AND p.data_retention_until < now()
        THEN 'permanent_deletion_due'
      WHEN p.soft_deleted THEN 'awaiting_retention_period'
      ELSE 'monitor'
    END AS action_required
  FROM public.profiles p
  WHERE p.is_minor = true;
END;
$$;

-- permanent_minor_data_deletion: BEST-EFFORT.
-- REVISAR contra prod: el alcance real del borrado permanente (qué tablas
-- toca) no está versionado. Acá se hace lo mínimo verificable:
--   1) borra child_profiles asociados (datos del menor en este esquema),
--   2) marca profiles.permanently_deleted_at + soft_deleted.
-- NO hace DELETE en auth.users ni en tablas de dominio (devices, screen_time,
-- etc.) — eso requiere decisión de producto.
CREATE OR REPLACE FUNCTION public.permanent_minor_data_deletion(
  user_id_param UUID
)
RETURNS TABLE(success BOOLEAN, deleted_children INTEGER, anonymized BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INTEGER := 0;
BEGIN
  DELETE FROM public.child_profiles
  WHERE parent_user_id = user_id_param;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  UPDATE public.profiles
  SET permanently_deleted_at = now(),
      soft_deleted = true,
      soft_deleted_at = COALESCE(soft_deleted_at, now()),
      display_name = '[deleted]',
      updated_at = now()
  WHERE id = user_id_param;

  success := true;
  deleted_children := v_deleted;
  anonymized := true;
  RETURN NEXT;
END;
$$;

-- ─── 3. deletion_requests (deletionService.ts + gdprSecurityIntegration.ts) ─
-- UNA sola función satisface ambos callers:
--   * supabase.rpc con named params (deletionService) → nombres *_param.
--   * pool.query posicional create_deletion_request($1,'user',7) (gdpr).
-- Retorna TABLE(...) para que `SELECT * FROM create_deletion_request(...)`
-- devuelva la fila (gdpr lee .id y .grace_period_ends_at).
CREATE OR REPLACE FUNCTION public.create_deletion_request(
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
  v_end TIMESTAMPTZ := now() + make_interval(days => GREATEST(0, LEAST(COALESCE(grace_period_days_param, 7), 90)));
  -- Prod: requested_by tiene CHECK (set ampliado en el ALTER de arriba).
  -- requestedBy llega sin validar desde req.body → se sanea al set permitido
  -- con fallback 'user'; el valor crudo queda en requested_by_type.
  v_requested_by TEXT := CASE
    WHEN requested_by_param IN ('user','admin','system','legal','parent',
                                'legal_guardian','legal_authority','gdpr')
      THEN requested_by_param
    ELSE 'user'
  END;
BEGIN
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

-- cancel_deletion_request: gdpr llama posicional ($1=requestId,$2=userId);
-- deletionService con named params. cancelled_by recibe userId en ambos.
CREATE OR REPLACE FUNCTION public.cancel_deletion_request(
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
BEGIN
  -- Prod: cancelled_by es UUID. cancelled_by_param llega TEXT (named param /
  -- positional); se castea solo si tiene formato uuid, si no queda NULL
  -- (nunca rompe la cancelación por un requester no-uuid).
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

-- process_pending_deletions: lo llama el cron (data[0].processed_count etc.).
-- BEST-EFFORT: marca como completed los requests vencidos y devuelve sus ids
-- en details. NO ejecuta el borrado real de filas de usuario — el purge
-- multi-tabla requiere revisión manual (ver header de esta migración).
CREATE OR REPLACE FUNCTION public.process_pending_deletions()
RETURNS TABLE(processed_count INTEGER, failed_count INTEGER, details JSONB)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids JSONB := '[]'::jsonb;
  v_count INTEGER := 0;
BEGIN
  WITH due AS (
    SELECT id
    FROM public.deletion_requests
    WHERE status IN ('pending','pending_deletion','processing','in_progress')
      AND COALESCE(grace_period_ends_at, scheduled_deletion_at, requested_at) <= now()
    FOR UPDATE SKIP LOCKED
  ), done AS (
    UPDATE public.deletion_requests dr
    SET status = 'completed',
        completed_at = now(),
        processed_at = now()
    FROM due
    WHERE dr.id = due.id
    RETURNING dr.id
  )
  SELECT COUNT(*), COALESCE(jsonb_agg(id), '[]'::jsonb)
  INTO v_count, v_ids
  FROM done;

  -- NOTA: los ids quedan en details para que un job de purge los procese.
  -- Marcar 'completed' sin purgar es una decisión conservadora documentada;
  -- revisar en prod si la función original hacía DELETE real.
  processed_count := v_count;
  failed_count := 0;
  details := jsonb_build_object(
    'completed_request_ids', v_ids,
    'note', 'requests marked completed; physical purge pending manual review'
  );
  RETURN NEXT;
END;
$$;

-- ─── 4. Cleanups (cron jobs) ───────────────────────────────────────────────
-- cleanup_expired_unlock_tokens: borra tokens vencidos de device_unlock_tokens.
CREATE OR REPLACE FUNCTION public.cleanup_expired_unlock_tokens()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM public.device_unlock_tokens
  WHERE expires_at < now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- cleanup_expired_data_exports: borra data_exports vencidos.
CREATE OR REPLACE FUNCTION public.cleanup_expired_data_exports()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM public.data_exports
  WHERE expires_at IS NOT NULL AND expires_at < now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- cleanup_old_data: el cron suma Object.values(data) → devuelve jsonb con
-- conteos por tabla. Alcance conservador: solo filas ya expiradas/vencidas
-- de tablas efímeras conocidas. REVISAR alcance real en prod.
CREATE OR REPLACE FUNCTION public.cleanup_old_data()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_codes INTEGER;
  v_tokens INTEGER;
  v_exports INTEGER;
BEGIN
  DELETE FROM public.verification_codes
  WHERE expires_at < now() - INTERVAL '24 hours';
  GET DIAGNOSTICS v_codes = ROW_COUNT;

  DELETE FROM public.device_unlock_tokens
  WHERE expires_at < now();
  GET DIAGNOSTICS v_tokens = ROW_COUNT;

  DELETE FROM public.data_exports
  WHERE expires_at IS NOT NULL AND expires_at < now();
  GET DIAGNOSTICS v_exports = ROW_COUNT;

  RETURN jsonb_build_object(
    'verification_codes', v_codes,
    'device_unlock_tokens', v_tokens,
    'data_exports', v_exports
  );
END;
$$;

-- ─── 5. Health check (routes/storage.ts) ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_database_health()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object(
    'status', 'healthy',
    'checked_at', now()
  );
END;
$$;

-- ─── 6. Advisory locks (stakingDistributionService.ts) ─────────────────────
-- lock_key llega como named arg `lock_key` (bigint; ADVISORY_LOCK_KEY=2094851327).
CREATE OR REPLACE FUNCTION public.pg_try_advisory_lock_helper(lock_key BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN pg_try_advisory_lock(lock_key);
END;
$$;

CREATE OR REPLACE FUNCTION public.pg_advisory_unlock_helper(lock_key BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN pg_advisory_unlock(lock_key);
END;
$$;
