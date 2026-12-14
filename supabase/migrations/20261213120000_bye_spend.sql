-- Migración: spend genérico de $BYE (ByeBut Pay — consumo de features)
--
-- 1) Tabla bye_spend_events: registro de cada consumo (item_id del catálogo
--    server-side, cantidad, precio unitario congelado, tx_id del débito).
--    Idempotente por (user_id, reference_id) cuando reference_id no es NULL.
-- 2) RPC wallet_bye_spend_atomic: débito atómico = transfer a Treasury
--    (misma convención que wallet_pay_subscription_atomic: el gasto aparece
--    como 'sent' en wallet_transfers y baja el disponible del ledger).
--    Advisory lock por usuario → doble gasto imposible.
--
-- Reglas del modelo (docs/PAYMENTS_INTERNAL_SPEC.md §6):
--   - BYE es utility token de circuito cerrado: se gana/gasta DENTRO de la
--     plataforma, nunca canjeable por dinero ni transferible como valor.
--   - El débito va a la Treasury de ByeBut (no a otro usuario).
--   - Solo service_role ejecuta el RPC (PostgREST no lo expone a clientes).

-- ─── 1) Eventos de consumo ────

CREATE TABLE IF NOT EXISTS public.bye_spend_events (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id          TEXT NOT NULL,
  quantity         NUMERIC(18,6) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_bye   NUMERIC(18,6) NOT NULL CHECK (unit_price_bye > 0),
  amount_bye       NUMERIC(18,6) NOT NULL CHECK (amount_bye > 0),
  tx_id            TEXT NOT NULL,
  reference_id     TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Idempotencia de consumo: un reference_id solo puede gastarse una vez por usuario.
CREATE UNIQUE INDEX IF NOT EXISTS bye_spend_events_user_ref_uniq
  ON public.bye_spend_events(user_id, reference_id)
  WHERE reference_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS bye_spend_events_user_id_idx
  ON public.bye_spend_events(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS bye_spend_events_item_id_idx
  ON public.bye_spend_events(item_id, created_at DESC);

ALTER TABLE public.bye_spend_events ENABLE ROW LEVEL SECURITY;

-- El usuario solo lee sus propios consumos.
CREATE POLICY bye_spend_events_select_own ON public.bye_spend_events
  FOR SELECT
  USING (auth.uid() = user_id);

-- Inserts solo service_role (Express usa supabaseAdmin).
CREATE POLICY bye_spend_events_service_role_all ON public.bye_spend_events
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

COMMENT ON TABLE public.bye_spend_events IS
  'Consumos de $BYE por features de la plataforma (catálogo server-side en '
  'server/services/byeSpend.ts). tx_id referencia el débito en wallet_transfers '
  'hacia Treasury. reference_id da idempotencia por (user_id, reference_id).';

-- ─── 2) RPC atómica de consumo ────

CREATE OR REPLACE FUNCTION public.wallet_bye_spend_atomic(
  p_user_id          UUID,
  p_amount_bye       NUMERIC,
  p_item_id          TEXT,
  p_quantity         NUMERIC,
  p_unit_price_bye   NUMERIC,
  p_reference_id     TEXT,
  p_treasury_address TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_from_address TEXT;
  v_rewards NUMERIC; v_sent NUMERIC; v_received NUMERIC; v_staked NUMERIC;
  v_available NUMERIC;
  v_tx TEXT := gen_random_uuid()::text;
  v_spend_id UUID;
BEGIN
  -- Serializa operaciones del mismo usuario (doble gasto imposible)
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::text));

  IF p_amount_bye IS NULL OR p_amount_bye <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  END IF;
  IF p_item_id IS NULL OR length(trim(p_item_id)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_ITEM');
  END IF;
  IF p_treasury_address IS NULL OR length(trim(p_treasury_address)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'MISSING_TREASURY');
  END IF;

  -- Idempotencia: mismo reference_id → devuelve el gasto ya registrado.
  IF p_reference_id IS NOT NULL THEN
    SELECT id INTO v_spend_id
    FROM public.bye_spend_events
    WHERE user_id = p_user_id AND reference_id = p_reference_id;
    IF v_spend_id IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'already_spent', true,
                                'spend_id', v_spend_id, 'tx_id', v_tx);
    END IF;
  END IF;

  SELECT wallet_address INTO v_from_address
  FROM public.bye_wallets WHERE user_id = p_user_id;
  IF v_from_address IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'WALLET_NOT_FOUND');
  END IF;

  SELECT rewards, sent, received, staked INTO v_rewards, v_sent, v_received, v_staked
  FROM public.wallet_ledger_totals(p_user_id);
  v_available := v_rewards + v_received - v_sent - v_staked;

  IF p_amount_bye > v_available THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE',
                              'available', v_available, 'required', p_amount_bye);
  END IF;

  -- 1) Débito hacia Treasury (convención existente: el gasto es una
  --    transferencia 'sent' — baja el disponible del ledger).
  INSERT INTO public.wallet_transfers
    (user_id, from_address, to_address, to_user_id, amount_bye, tx_id, status, mode)
  VALUES
    (p_user_id, v_from_address, p_treasury_address, NULL, p_amount_bye, v_tx, 'completed', 'offchain');

  -- 2) Evento de consumo con precio congelado (auditoría + metering).
  INSERT INTO public.bye_spend_events
    (user_id, item_id, quantity, unit_price_bye, amount_bye, tx_id, reference_id)
  VALUES
    (p_user_id, p_item_id, COALESCE(p_quantity, 1), COALESCE(p_unit_price_bye, p_amount_bye),
     p_amount_bye, v_tx, p_reference_id)
  RETURNING id INTO v_spend_id;

  RETURN jsonb_build_object('ok', true, 'already_spent', false,
                            'spend_id', v_spend_id, 'tx_id', v_tx,
                            'new_available', v_available - p_amount_bye);
END;
$$;

REVOKE ALL ON FUNCTION public.wallet_bye_spend_atomic(UUID, NUMERIC, TEXT, NUMERIC, NUMERIC, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_bye_spend_atomic(UUID, NUMERIC, TEXT, NUMERIC, NUMERIC, TEXT, TEXT)
  TO service_role;
