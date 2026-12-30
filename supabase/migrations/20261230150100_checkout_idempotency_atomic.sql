-- Checkout idempotency ledger + advisory lock RPCs (2026-12-30)
-- Replica el estándar de eco_points_transfer_atomic en endpoints de checkout
-- (tasacion-keys/checkout y tasacion-keys/mediaforge/checkout):
--   1. Evita doble débito / doble suscripción MP por clicks o retries concurrentes.
--   2. Persiste idempotency_key + respuesta en Postgres con advisory lock por
--      (scope, org_id).
--
-- Funciones solo service_role (PostgREST no las expone a clientes).

CREATE TABLE IF NOT EXISTS public.checkout_idempotency_keys (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope              TEXT NOT NULL,
  org_id             UUID NOT NULL,
  idempotency_key    TEXT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'failed')),
  external_reference TEXT,
  response_json      JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (scope, org_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_checkout_idempotency_org_scope
  ON public.checkout_idempotency_keys (scope, org_id, created_at DESC);

ALTER TABLE public.checkout_idempotency_keys ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.checkout_idempotency_keys FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.checkout_idempotency_keys TO service_role;

CREATE OR REPLACE FUNCTION public.checkout_acquire_idempotency_atomic(
  p_scope           TEXT,
  p_org_id          UUID,
  p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_row RECORD;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_IDEMPOTENCY_KEY');
  END IF;

  -- Serializa checkouts concurrentes de la misma org y scope
  PERFORM pg_advisory_xact_lock(hashtext(p_scope || ':' || p_org_id::text));

  SELECT * INTO v_row
  FROM public.checkout_idempotency_keys
  WHERE scope = p_scope
    AND org_id = p_org_id
    AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_row.id IS NOT NULL THEN
    IF v_row.status = 'completed' THEN
      RETURN jsonb_build_object(
        'ok', true,
        'action', 'replay',
        'response', v_row.response_json,
        'external_reference', v_row.external_reference
      );
    ELSIF v_row.status = 'in_progress' THEN
      RETURN jsonb_build_object(
        'ok', true,
        'action', 'in_progress',
        'external_reference', v_row.external_reference
      );
    ELSE
      -- failed → permite reintentar
      UPDATE public.checkout_idempotency_keys
      SET status = 'in_progress',
          updated_at = v_now
      WHERE id = v_row.id;

      RETURN jsonb_build_object('ok', true, 'action', 'acquired', 'id', v_row.id);
    END IF;
  END IF;

  INSERT INTO public.checkout_idempotency_keys (
    scope, org_id, idempotency_key, status, created_at, updated_at
  ) VALUES (
    p_scope, p_org_id, p_idempotency_key, 'in_progress', v_now, v_now
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('ok', true, 'action', 'acquired', 'id', v_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.checkout_complete_idempotency_atomic(
  p_scope              TEXT,
  p_org_id             UUID,
  p_idempotency_key    TEXT,
  p_status             TEXT,
  p_external_reference TEXT DEFAULT NULL,
  p_response_json      JSONB DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql AS $$
BEGIN
  IF p_status NOT IN ('completed', 'failed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_STATUS');
  END IF;

  UPDATE public.checkout_idempotency_keys
  SET status = p_status,
      external_reference = COALESCE(p_external_reference, external_reference),
      response_json = COALESCE(p_response_json, response_json),
      updated_at = now()
  WHERE scope = p_scope
    AND org_id = p_org_id
    AND idempotency_key = p_idempotency_key;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.checkout_acquire_idempotency_atomic(TEXT, UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.checkout_acquire_idempotency_atomic(TEXT, UUID, TEXT)
  TO service_role;

REVOKE ALL ON FUNCTION public.checkout_complete_idempotency_atomic(TEXT, UUID, TEXT, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.checkout_complete_idempotency_atomic(TEXT, UUID, TEXT, TEXT, TEXT, JSONB)
  TO service_role;
