-- Eco points transfer atómico + autorización por membresía (2026-12-30)
-- Cierra dos problemas de server/routes/ecoPoints.ts:
--   1. IDOR: cualquier usuario autenticado podía leer/transferir eco-points
--      de member_id/account_id ajenos (service_role bypasea RLS y el handler
--      nunca verificaba membresía).
--   2. Race condition: check de saldo + 2 inserts separados permitían doble
--      gasto y estados parciales (débito sin crédito si fallaba el segundo insert).
--
-- Modelo: member_id = account_members.id; el actor se identifica por user_id
-- (auth.users). Reglas:
--   - Lectura/escritura requieren membresía ACTIVA del actor en la cuenta
--     (account_members.status='active') o ser owner de la cuenta (accounts.owner_id).
--   - Transferir DESDE un member ajeno exige rol de gestor
--     (owner/admin/parent/manager/teacher) — un 'child' solo mueve los suyos.
--
-- Función solo service_role (PostgREST no la expone a clientes).

CREATE OR REPLACE FUNCTION public.eco_points_transfer_atomic(
  p_account_id    UUID,
  p_from_member   UUID,
  p_to_member     UUID,
  p_amount        NUMERIC,
  p_description   TEXT,
  p_actor_user_id UUID
) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE
  v_from       RECORD;
  v_to         RECORD;
  v_actor_role TEXT;
  v_actor_id   UUID;
  v_sender_bal NUMERIC;
  v_receiver_bal NUMERIC;
  v_now        TIMESTAMPTZ := now();
  v_manager_roles TEXT[] := ARRAY['owner','admin','parent','manager','teacher'];
BEGIN
  IF p_from_member = p_to_member THEN
    RETURN jsonb_build_object('ok', false, 'error', 'SELF_TRANSFER');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> trunc(p_amount) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_AMOUNT');
  END IF;

  -- Serializa transferencias de la misma cuenta (doble gasto imposible)
  PERFORM pg_advisory_xact_lock(hashtext(p_account_id::text));

  -- Actor: membresía activa en la cuenta, u owner de la cuenta
  SELECT am.id, am.member_role INTO v_actor_id, v_actor_role
  FROM public.account_members am
  WHERE am.account_id = p_account_id
    AND am.user_id = p_actor_user_id
    AND am.status = 'active'
  LIMIT 1;

  IF v_actor_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.accounts a
               WHERE a.id = p_account_id AND a.owner_id = p_actor_user_id) THEN
      v_actor_role := 'owner';
    ELSE
      RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN',
                                'message', 'No sos miembro activo de la cuenta');
    END IF;
  END IF;

  -- Miembros origen/destino: existen, activos y de la misma cuenta
  SELECT id, user_id, member_role, status INTO v_from
  FROM public.account_members
  WHERE id = p_from_member AND account_id = p_account_id;
  IF v_from.id IS NULL OR v_from.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND',
                              'message', 'Member origen no encontrado en la cuenta');
  END IF;

  SELECT id, user_id, member_role, status INTO v_to
  FROM public.account_members
  WHERE id = p_to_member AND account_id = p_account_id;
  IF v_to.id IS NULL OR v_to.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'NOT_FOUND',
                              'message', 'Member destino no encontrado en la cuenta');
  END IF;

  -- Gastar puntos de otro member exige rol de gestor
  IF v_from.user_id IS DISTINCT FROM p_actor_user_id
     AND NOT (v_actor_role = ANY (v_manager_roles)) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN',
                              'message', 'Solo un gestor puede transferir puntos de otro miembro');
  END IF;

  -- Saldos actuales (misma semántica que el endpoint: último balance_after)
  SELECT balance_after INTO v_sender_bal
  FROM public.eco_points_transactions
  WHERE member_id = p_from_member AND account_id = p_account_id
  ORDER BY created_at DESC
  LIMIT 1;
  v_sender_bal := COALESCE(v_sender_bal, 0);

  IF v_sender_bal < p_amount THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_BALANCE',
                              'available', v_sender_bal);
  END IF;

  SELECT balance_after INTO v_receiver_bal
  FROM public.eco_points_transactions
  WHERE member_id = p_to_member AND account_id = p_account_id
  ORDER BY created_at DESC
  LIMIT 1;
  v_receiver_bal := COALESCE(v_receiver_bal, 0);

  INSERT INTO public.eco_points_transactions
    (account_id, member_id, transaction_type, amount, balance_after, description, created_at)
  VALUES
    (p_account_id, p_from_member, 'transfer_out', -p_amount,
     v_sender_bal - p_amount, p_description, v_now);

  INSERT INTO public.eco_points_transactions
    (account_id, member_id, transaction_type, amount, balance_after, description, created_at)
  VALUES
    (p_account_id, p_to_member, 'transfer_in', p_amount,
     v_receiver_bal + p_amount, p_description, v_now);

  RETURN jsonb_build_object('ok', true,
                            'from_balance', v_sender_bal - p_amount,
                            'to_balance', v_receiver_bal + p_amount);
END;
$$;

REVOKE ALL ON FUNCTION public.eco_points_transfer_atomic(UUID, UUID, UUID, NUMERIC, TEXT, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eco_points_transfer_atomic(UUID, UUID, UUID, NUMERIC, TEXT, UUID)
  TO service_role;
