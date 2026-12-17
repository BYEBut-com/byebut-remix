-- Migración: reembolso de top-up $BYE no consumido (ByeBut Pay)
--
-- Spec: docs/PAYMENTS_INTERNAL_SPEC.md §6.1 — "reembolso al valor pagado,
-- una sola vez, solo por la parte nunca consumida (nunca por rewards/BYE
-- ganados)".
--
-- 1) Columnas de auditoría en bye_topup_orders (refunded_at, refund_tx_id).
-- 2) RPC wallet_topup_refund_atomic: clawback del BYE acreditado + marca
--    la orden 'refunded' en UNA transacción.
--
-- Regla "nunca consumido" (implementada en el RPC, fuente autoritativa):
--   - Cero eventos en bye_spend_events (consumos de features).
--   - Cero wallet_transfers salientes completados (spend a Treasury,
--     pagos de suscripción con BYE y transfers P2P — todos debitan vía
--     'sent'; si sent=0 no hubo consumo de ningún tipo).
--   - available >= amount_bye (el clawback no puede sobregirar; BYE
--     staked queda bloqueado hasta que el usuario lo retire).
--   - El clawback es un wallet_transfers 'sent' hacia Treasury — misma
--     convención que wallet_bye_spend_atomic (el débdito baja el
--     disponible del ledger sin tocar el reason CHECK de
--     bye_token_transactions).
--
-- El refund de dinero real (MP POST /v1/payments/{id}/refunds) lo hace
-- Express ANTES de llamar este RPC; el RPC re-verifica las condiciones
-- dentro de la tx por si el estado cambió entre ambos pasos.

-- ─── 1) Columnas de auditoría ────

ALTER TABLE public.bye_topup_orders
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_tx_id TEXT;

-- ─── 2) RPC atómica de reembolso ────

CREATE OR REPLACE FUNCTION public.wallet_topup_refund_atomic(
  p_order_id          UUID,
  p_treasury_address  TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_order RECORD;
  v_from_address TEXT;
  v_rewards NUMERIC; v_sent NUMERIC; v_received NUMERIC; v_staked NUMERIC;
  v_available NUMERIC;
  v_tx TEXT := gen_random_uuid()::text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('topup-refund:' || p_order_id::text));

  SELECT id, user_id, amount_bye, amount_usd, status, mp_payment_id
    INTO v_order
    FROM public.bye_topup_orders
    WHERE id = p_order_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ORDER_NOT_FOUND');
  END IF;

  -- Idempotente: un refund ya procesado responde éxito sin re-debitar.
  IF v_order.status = 'refunded' THEN
    RETURN jsonb_build_object('ok', true, 'already_refunded', true,
                              'amount_usd', v_order.amount_usd,
                              'amount_bye', v_order.amount_bye);
  END IF;

  IF v_order.status <> 'credited' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'NOT_REFUNDABLE',
                              'status', v_order.status);
  END IF;

  -- Regla "nunca consumido": ningún gasto de features ni débito saliente
  -- de ningún tipo (spend a Treasury, suscripción pagada con BYE, P2P).
  IF EXISTS (SELECT 1 FROM public.bye_spend_events WHERE user_id = v_order.user_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'CONSUMED');
  END IF;
  IF EXISTS (SELECT 1 FROM public.wallet_transfers
             WHERE user_id = v_order.user_id AND status = 'completed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'CONSUMED_OUTBOUND');
  END IF;

  -- El clawback no puede sobregirar el disponible (BYE staked queda
  -- comprometido; con sent=0 el disponible = rewards+received-staked).
  SELECT rewards, sent, received, staked INTO v_rewards, v_sent, v_received, v_staked
  FROM public.wallet_ledger_totals(v_order.user_id);
  v_available := v_rewards + v_received - v_sent - v_staked;

  IF v_order.amount_bye > v_available THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_AVAILABLE',
                              'available', v_available,
                              'required', v_order.amount_bye);
  END IF;

  SELECT wallet_address INTO v_from_address
  FROM public.bye_wallets WHERE user_id = v_order.user_id;
  IF v_from_address IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'WALLET_NOT_FOUND');
  END IF;
  IF p_treasury_address IS NULL OR length(trim(p_treasury_address)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'MISSING_TREASURY');
  END IF;

  -- 1) Clawback: el BYE acreditado vuelve a Treasury como débito 'sent'
  --    (misma convención que spend/suscripción — baja el ledger).
  INSERT INTO public.wallet_transfers
    (user_id, from_address, to_address, to_user_id, amount_bye, tx_id, status, mode)
  VALUES
    (v_order.user_id, v_from_address, p_treasury_address, NULL,
     v_order.amount_bye, v_tx, 'completed', 'offchain');

  -- 2) Orden marcada como refunded (una sola vez — status ya no es
  --    'credited' y mp_payment_id queda para auditoría del refund MP).
  UPDATE public.bye_topup_orders
    SET status = 'refunded',
        refunded_at = now(),
        refund_tx_id = v_tx
    WHERE id = p_order_id;

  RETURN jsonb_build_object('ok', true, 'already_refunded', false,
                            'tx_id', v_tx,
                            'amount_usd', v_order.amount_usd,
                            'amount_bye', v_order.amount_bye,
                            'new_available', v_available - v_order.amount_bye);
END;
$$;

REVOKE ALL ON FUNCTION public.wallet_topup_refund_atomic(UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_topup_refund_atomic(UUID, TEXT)
  TO service_role;

COMMENT ON FUNCTION public.wallet_topup_refund_atomic(UUID, TEXT) IS
  'Reembolso de top-up no consumido: clawback del BYE acreditado a Treasury '
  '+ status refunded, en una tx. Solo si nunca hubo consumo (spec '
  'PAYMENTS_INTERNAL_SPEC §6.1). El refund de dinero MP lo ejecuta Express '
  'antes de llamar este RPC.';
