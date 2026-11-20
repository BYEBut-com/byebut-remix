-- Wallet ledger atómico (2026-11-17)
-- Cierra la condición de carrera del ledger off-chain: check de saldo +
-- escritura se ejecutan en UNA transacción con advisory lock por usuario.
-- Antes: leer balance → validar → insertar (3 roundtrips) permitía doble gasto
-- bajo requests concurrentes y dejaba estados parciales en subscription/pay.
--
-- Funciones (solo service_role — nunca exponibles a anon/authenticated):
--   wallet_ledger_totals(p_user_id)              → rewards/sent/received/staked
--   wallet_transfer_atomic(...)                  → transfer P2P validada
--   wallet_stake_atomic(...)                     → posición de staking validada
--   wallet_pay_subscription_atomic(...)          → débito + suscripción + billing en una tx

-- ─── Totales del ledger (fuente autoritativa, igual que byeTokenService) ────

CREATE OR REPLACE FUNCTION public.wallet_ledger_totals(p_user_id UUID)
RETURNS TABLE(rewards NUMERIC, sent NUMERIC, received NUMERIC, staked NUMERIC)
LANGUAGE sql STABLE AS $$
  SELECT
    COALESCE((SELECT SUM(amount_bye) FROM public.bye_token_transactions WHERE user_id = p_user_id), 0),
    COALESCE((SELECT SUM(amount_bye) FROM public.wallet_transfers
              WHERE user_id = p_user_id AND status = 'completed'), 0),
    COALESCE((SELECT SUM(amount_bye) FROM public.wallet_transfers
              WHERE to_user_id = p_user_id AND status = 'completed'), 0),
    COALESCE((SELECT SUM(staked_amount) FROM public.staking_positions
              WHERE user_id = p_user_id AND is_active), 0);
$$;

-- ─── Transferencia P2P atómica ────

CREATE OR REPLACE FUNCTION public.wallet_transfer_atomic(
  p_from_user   UUID,
  p_to_address  TEXT,
  p_to_user     UUID,
  p_amount      NUMERIC
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_from_address TEXT;
  v_rewards NUMERIC; v_sent NUMERIC; v_received NUMERIC; v_staked NUMERIC;
  v_available NUMERIC;
  v_tx TEXT := gen_random_uuid()::text;
BEGIN
  -- Serializa operaciones del mismo usuario (doble gasto imposible)
  PERFORM pg_advisory_xact_lock(hashtext(p_from_user::text));

  SELECT wallet_address INTO v_from_address
  FROM public.bye_wallets WHERE user_id = p_from_user;
  IF v_from_address IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'WALLET_NOT_FOUND');
  END IF;
  IF p_to_address = v_from_address THEN
    RETURN jsonb_build_object('ok', false, 'error', 'SELF_TRANSFER');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  END IF;

  SELECT rewards, sent, received, staked INTO v_rewards, v_sent, v_received, v_staked
  FROM public.wallet_ledger_totals(p_from_user);
  v_available := v_rewards + v_received - v_sent - v_staked;

  IF p_amount > v_available THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE',
                              'available', v_available);
  END IF;

  INSERT INTO public.wallet_transfers
    (user_id, from_address, to_address, to_user_id, amount_bye, tx_id, status, mode)
  VALUES
    (p_from_user, v_from_address, p_to_address, p_to_user, p_amount, v_tx, 'completed', 'offchain');

  RETURN jsonb_build_object('ok', true, 'tx_id', v_tx, 'from', v_from_address,
                            'available', v_available - p_amount);
END;
$$;

-- ─── Staking atómico ────

CREATE OR REPLACE FUNCTION public.wallet_stake_atomic(
  p_user_id UUID,
  p_amount  NUMERIC
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_rewards NUMERIC; v_sent NUMERIC; v_received NUMERIC; v_staked NUMERIC;
  v_available NUMERIC;
  v_position_id UUID;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::text));

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  END IF;

  SELECT rewards, sent, received, staked INTO v_rewards, v_sent, v_received, v_staked
  FROM public.wallet_ledger_totals(p_user_id);
  v_available := v_rewards + v_received - v_sent - v_staked;

  IF p_amount > v_available THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE',
                              'available', v_available);
  END IF;

  INSERT INTO public.staking_positions
    (user_id, staked_amount, apy_decimal, started_at, last_reward_at, is_active)
  VALUES
    (p_user_id, p_amount, 0.1, now(), NULL, true)
  RETURNING id INTO v_position_id;

  RETURN jsonb_build_object('ok', true, 'position_id', v_position_id,
                            'staked_amount', p_amount, 'available', v_available - p_amount);
END;
$$;

-- ─── Pago de suscripción con $BYE — TODO atómico ────
-- Antes eran 4 writes secuenciales (transfer → subscription → billing_ledger)
-- y el insert a billing_ledger usaba columnas inexistentes → fallaba en silencio.
-- Ahora: lock + validación + débito + upsert de suscripción + billing_ledger
-- (columnas reales) en una sola transacción. Cualquier fallo revierte todo.

CREATE OR REPLACE FUNCTION public.wallet_pay_subscription_atomic(
  p_user_id          UUID,
  p_amount_bye       NUMERIC,
  p_amount_usd       NUMERIC,
  p_plan_type        TEXT,
  p_period_end       TIMESTAMPTZ,
  p_max_devices      INTEGER,
  p_billing_cycle    TEXT,
  p_rate             NUMERIC,
  p_treasury_address TEXT
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_from_address TEXT;
  v_rewards NUMERIC; v_sent NUMERIC; v_received NUMERIC; v_staked NUMERIC;
  v_available NUMERIC;
  v_tx TEXT := gen_random_uuid()::text;
  v_sub_id UUID;
  v_existing RECORD;
  v_now TIMESTAMPTZ := now();
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::text));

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

  -- 1) Débito hacia Treasury (aparece como transferencia enviada en el historial)
  INSERT INTO public.wallet_transfers
    (user_id, from_address, to_address, to_user_id, amount_bye, tx_id, status, mode)
  VALUES
    (p_user_id, v_from_address, p_treasury_address, NULL, p_amount_bye, v_tx, 'completed', 'offchain');

  -- 2) Upsert de suscripción (extiende período si ya estaba vigente — calculado en TS)
  SELECT id, current_period_ends_at INTO v_existing
  FROM public.subscriptions WHERE user_id = p_user_id
  ORDER BY created_at DESC LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    UPDATE public.subscriptions SET
      plan_type = p_plan_type,
      status = 'active',
      current_period_ends_at = p_period_end,
      payment_provider = 'layer2_bye_token',
      external_reference = v_tx,
      max_devices = p_max_devices,
      updated_at = v_now
    WHERE id = v_existing.id
    RETURNING id INTO v_sub_id;
  ELSE
    INSERT INTO public.subscriptions
      (user_id, plan_type, status, started_at, current_period_ends_at,
       payment_provider, external_reference, max_devices)
    VALUES
      (p_user_id, p_plan_type, 'active', v_now, p_period_end,
       'layer2_bye_token', v_tx, p_max_devices)
    RETURNING id INTO v_sub_id;
  END IF;

  -- 3) Auditoría contable en billing_ledger (columnas reales de la tabla)
  INSERT INTO public.billing_ledger
    (provider, customer_id, subscription_id, provider_reference_id,
     amount_usd, amount_native, currency, billing_cycle, status,
     is_recurring, is_refunded, period_start, period_end, approved_at)
  VALUES
    ('layer2_bye_token', p_user_id::text, v_sub_id, v_tx,
     p_amount_usd, p_amount_bye, 'USD', p_billing_cycle, 'approved',
     (p_billing_cycle = 'monthly'), false, v_now, p_period_end, v_now);

  RETURN jsonb_build_object('ok', true, 'tx_id', v_tx, 'subscription_id', v_sub_id,
                            'new_available', v_available - p_amount_bye);
END;
$$;

-- ─── Permisos: solo service_role (PostgREST no las expone a clientes) ────

REVOKE ALL ON FUNCTION public.wallet_ledger_totals(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wallet_transfer_atomic(UUID, TEXT, UUID, NUMERIC) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wallet_stake_atomic(UUID, NUMERIC) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.wallet_pay_subscription_atomic(UUID, NUMERIC, NUMERIC, TEXT, TIMESTAMPTZ, INTEGER, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.wallet_ledger_totals(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_transfer_atomic(UUID, TEXT, UUID, NUMERIC) TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_stake_atomic(UUID, NUMERIC) TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_pay_subscription_atomic(UUID, NUMERIC, NUMERIC, TEXT, TIMESTAMPTZ, INTEGER, TEXT, NUMERIC, TEXT) TO service_role;
