-- Migración: top-up de $BYE con dinero real (Mercado Pago) — Modelo A
--
-- 1) Ampliar CHECK de reason en bye_token_transactions con 'purchase'
--    (la compra de BYE es una nueva fuente de saldo, igual que referral/staking).
-- 2) Tabla bye_topup_orders: una fila por intento de carga, con idempotencia
--    por mp_payment_id (UNIQUE) y estado pending|credited|failed|refunded.
-- 3) RPC wallet_topup_credit_atomic: marca la orden como credited y acredita
--    el ledger en UNA transacción (advisory lock + FOR UPDATE). Idempotente:
--    reintentos del webhook devuelven ok sin duplicar.
-- 4) Fijar precio $BYE = USD 0.10 (10 BYE por USD) como nueva fila vigente en
--    bye_token_pricing — la tabla es inmutable, se cierra la anterior.

-- ─── 1) CHECK constraint de reason ────

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.bye_token_transactions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%reason%'
  LOOP
    EXECUTE format('ALTER TABLE public.bye_token_transactions DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.bye_token_transactions
  ADD CONSTRAINT bye_token_transactions_reason_check
  CHECK (reason IN (
    'data_opt_in',
    'wellness_achievement',
    'staking_reward',
    'referral',
    'b2b_distribution',
    'purchase'
  ));

COMMENT ON COLUMN public.bye_token_transactions.reason IS
  'Clasificación del motivo: data_opt_in, wellness_achievement, staking_reward, referral, b2b_distribution, purchase';

-- ─── 2) Órdenes de top-up ────

CREATE TABLE IF NOT EXISTS public.bye_topup_orders (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pack_id          TEXT NOT NULL,
  amount_bye       NUMERIC(18,6) NOT NULL CHECK (amount_bye > 0),
  amount_usd       NUMERIC(10,2)  NOT NULL CHECK (amount_usd > 0),
  mp_preference_id TEXT,
  mp_payment_id    TEXT UNIQUE,
  status           TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'credited', 'failed', 'refunded')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  credited_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS bye_topup_orders_user_id_idx
  ON public.bye_topup_orders(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS bye_topup_orders_status_idx
  ON public.bye_topup_orders(status) WHERE status = 'pending';

ALTER TABLE public.bye_topup_orders ENABLE ROW LEVEL SECURITY;

-- El usuario solo puede leer sus propias órdenes
CREATE POLICY bye_topup_orders_select_own ON public.bye_topup_orders
  FOR SELECT
  USING (auth.uid() = user_id);

-- Inserts/updates solo service_role (el servidor usa supabaseAdmin)
CREATE POLICY bye_topup_orders_service_role_all ON public.bye_topup_orders
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

COMMENT ON TABLE public.bye_topup_orders IS
  'Órdenes de carga de $BYE pagadas con Mercado Pago (Modelo A, circuito cerrado). '
  'mp_payment_id es UNIQUE para idempotencia del webhook; status credited confirma '
  'la acreditación en bye_token_transactions con reason=''purchase''.';

-- ─── 3) RPC atómica de acreditación ────

CREATE OR REPLACE FUNCTION public.wallet_topup_credit_atomic(
  p_order_id     UUID,
  p_mp_payment_id TEXT,
  p_amount_usd   NUMERIC,
  p_currency     TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_order RECORD;
  v_tx TEXT := gen_random_uuid()::text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('topup:' || p_order_id::text));

  SELECT id, user_id, amount_bye, amount_usd, status, mp_payment_id
    INTO v_order
    FROM public.bye_topup_orders
    WHERE id = p_order_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ORDER_NOT_FOUND');
  END IF;

  -- Idempotencia: si ya está credited con el mismo pago, éxito silencioso.
  IF v_order.status = 'credited' THEN
    IF v_order.mp_payment_id IS NOT DISTINCT FROM p_mp_payment_id THEN
      RETURN jsonb_build_object('ok', true, 'already_credited', true,
                                'tx_id', v_tx);
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', 'ALREADY_CREDITED',
                              'mp_payment_id', v_order.mp_payment_id);
  END IF;

  IF v_order.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ORDER_NOT_PENDING',
                              'status', v_order.status);
  END IF;

  -- Verificación de monto/moneda contra lo que MP reporta (nunca confiar
  -- solo en el webhook: el pago pudo ser parcial o en otra moneda).
  IF p_currency IS NULL OR upper(p_currency) <> 'USD' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'CURRENCY_MISMATCH',
                              'currency', p_currency);
  END IF;
  IF p_amount_usd IS NULL OR abs(p_amount_usd - v_order.amount_usd) > 0.02 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'AMOUNT_MISMATCH',
                              'expected', v_order.amount_usd,
                              'got', p_amount_usd);
  END IF;

  UPDATE public.bye_topup_orders
    SET status = 'credited',
        mp_payment_id = p_mp_payment_id,
        credited_at = now()
    WHERE id = p_order_id;

  -- Acreditación en el ledger de recompensas (inmutable, visible en /tokens/balance)
  INSERT INTO public.bye_token_transactions (user_id, amount_bye, reason, reference_id)
  VALUES (v_order.user_id, v_order.amount_bye, 'purchase', p_mp_payment_id);

  RETURN jsonb_build_object('ok', true, 'already_credited', false,
                            'tx_id', v_tx,
                            'user_id', v_order.user_id,
                            'amount_bye', v_order.amount_bye);
END;
$$;

REVOKE ALL ON FUNCTION public.wallet_topup_credit_atomic(UUID, TEXT, NUMERIC, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_topup_credit_atomic(UUID, TEXT, NUMERIC, TEXT)
  TO service_role;

-- ─── 4) Precio $BYE vigente: USD 0.10 por BYE (10 BYE = 1 USD) ────
-- La tabla es inmutable (no UPDATE/DELETE por RLS): se cierra la fila
-- vigente anterior y se inserta la nueva. get_current_bye_price() ordena
-- por effective_from DESC, así que la nueva gana aunque quede solapada.

UPDATE public.bye_token_pricing
  SET effective_to = now()
  WHERE effective_to IS NULL;

INSERT INTO public.bye_token_pricing (price_usd, effective_from, source)
VALUES (0.10, now(), 'manual');
