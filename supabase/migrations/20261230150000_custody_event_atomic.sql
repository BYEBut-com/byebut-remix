-- Custody scan-chain event & custody-transfer atómico + idempotency_key (2026-12-30)
-- Replica el estándar de eco_points_transfer_atomic en server/routes/custody.ts:
--   1. Race condition / seq conflict: advisory lock por shipment_id serializa
--      inserts concurrentes.
--   2. Estado parcial: insert en custody_events + update shipments (status, head_hash)
--      + insert en custody_flags (anomalías + custody_transfer_recipient) corren
--      en una sola transacción.
--   3. Idempotencia: idempotency_key persistida con índice único parcial por
--      (shipment_id, idempotency_key). Reintentos devuelven el evento original
--      sin duplicar ni romper la cadena.
--
-- Función solo service_role (PostgREST no la expone a clientes).

ALTER TABLE public.custody_events
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_custody_events_shipment_idempotency
  ON public.custody_events (shipment_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.custody_ingest_event_atomic(
  p_shipment_id     UUID,
  p_seq             INTEGER,
  p_event_type      TEXT,
  p_actor_type      TEXT,
  p_actor_id        TEXT,
  p_location        JSONB,
  p_section         TEXT,
  p_quantity        NUMERIC,
  p_condition       TEXT,
  p_notes           TEXT,
  p_payload_hash    TEXT,
  p_prev_hash       TEXT,
  p_event_hash      TEXT,
  p_anomalies       JSONB,
  p_occurred_at     TIMESTAMPTZ,
  p_new_status      TEXT,
  p_flags           JSONB DEFAULT '[]'::JSONB,
  p_to_actor_id     TEXT DEFAULT NULL,
  p_to_actor_type   TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_existing RECORD;
  v_event    RECORD;
  v_now      TIMESTAMPTZ := now();
  v_flag     JSONB;
  v_shipment_status TEXT;
BEGIN
  -- Serializa eventos/traspasos del mismo shipment
  PERFORM pg_advisory_xact_lock(hashtext(p_shipment_id::text));

  -- Replay idempotente si ya existe la clave para este shipment
  IF p_idempotency_key IS NOT NULL AND length(p_idempotency_key) > 0 THEN
    SELECT ce.* INTO v_existing
    FROM public.custody_events ce
    WHERE ce.shipment_id = p_shipment_id
      AND ce.idempotency_key = p_idempotency_key
    LIMIT 1;

    IF v_existing.id IS NOT NULL THEN
      SELECT s.status INTO v_shipment_status
      FROM public.shipments s
      WHERE s.id = p_shipment_id;

      RETURN jsonb_build_object(
        'ok', true,
        'idempotent', true,
        'event', to_jsonb(v_existing),
        'shipment_status', COALESCE(v_shipment_status, p_new_status),
        'seq', v_existing.seq,
        'event_hash', v_existing.event_hash
      );
    END IF;
  END IF;

  -- Evita conflicto de secuencia antes de insertar
  IF EXISTS (
    SELECT 1 FROM public.custody_events
    WHERE shipment_id = p_shipment_id AND seq = p_seq
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'seq_conflict_retry');
  END IF;

  INSERT INTO public.custody_events (
    shipment_id,
    seq,
    event_type,
    actor_type,
    actor_id,
    location,
    section,
    quantity,
    condition,
    notes,
    payload_hash,
    prev_hash,
    event_hash,
    anomalies,
    occurred_at,
    created_at,
    idempotency_key
  ) VALUES (
    p_shipment_id,
    p_seq,
    p_event_type,
    p_actor_type,
    p_actor_id,
    p_location,
    p_section,
    p_quantity,
    p_condition,
    p_notes,
    p_payload_hash,
    p_prev_hash,
    p_event_hash,
    COALESCE(p_anomalies, '[]'::JSONB),
    p_occurred_at,
    v_now,
    NULLIF(p_idempotency_key, '')
  )
  RETURNING * INTO v_event;

  UPDATE public.shipments
  SET status = p_new_status,
      head_hash = p_event_hash,
      updated_at = v_now
  WHERE id = p_shipment_id;

  -- Flags warn/crit del evento
  IF p_flags IS NOT NULL AND jsonb_typeof(p_flags) = 'array' THEN
    FOR v_flag IN SELECT * FROM jsonb_array_elements(p_flags)
    LOOP
      INSERT INTO public.custody_flags (shipment_id, event_id, rule, severity, detail)
      VALUES (
        p_shipment_id,
        v_event.id,
        v_flag->>'rule',
        v_flag->>'severity',
        COALESCE(v_flag->'detail', '{}'::JSONB)
      );
    END LOOP;
  END IF;

  -- Metadata de destinatario para custody_transfer
  IF p_to_actor_id IS NOT NULL AND length(p_to_actor_id) > 0 THEN
    INSERT INTO public.custody_flags (shipment_id, event_id, rule, severity, detail)
    VALUES (
      p_shipment_id,
      v_event.id,
      'custody_transfer_recipient',
      'info',
      jsonb_build_object(
        'to_actor_id', p_to_actor_id,
        'to_actor_type', p_to_actor_type
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'idempotent', false,
    'event', to_jsonb(v_event),
    'shipment_status', p_new_status,
    'seq', v_event.seq,
    'event_hash', v_event.event_hash
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'seq_conflict_retry');
END;
$$;

REVOKE ALL ON FUNCTION public.custody_ingest_event_atomic(
  UUID, INTEGER, TEXT, TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT, TEXT,
  TEXT, TEXT, TEXT, JSONB, TIMESTAMPTZ, TEXT, JSONB, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.custody_ingest_event_atomic(
  UUID, INTEGER, TEXT, TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT, TEXT,
  TEXT, TEXT, TEXT, JSONB, TIMESTAMPTZ, TEXT, JSONB, TEXT, TEXT, TEXT
) TO service_role;
