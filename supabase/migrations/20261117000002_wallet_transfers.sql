-- Migration: wallet_transfers — P2P $BYE transfer log (off-chain mode)
-- Registra transferencias entre billeteras de usuarios para historial y auditoría.
-- El saldo contable sigue viviendo en bye_token_transactions; esta tabla es el
-- registro de movimiento P2P (quién envió, a quién, cuánto, tx_id del layer2).

CREATE TABLE IF NOT EXISTS wallet_transfers (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, -- sender
  from_address  TEXT NOT NULL,
  to_address    TEXT NOT NULL,
  to_user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,         -- resuelto via bye_wallets, nullable
  amount_bye    NUMERIC(18,6) NOT NULL CHECK (amount_bye > 0),
  tx_id         TEXT,                                                      -- tx_id del layer2 si existe
  status        TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
  mode          TEXT NOT NULL DEFAULT 'offchain' CHECK (mode IN ('offchain', 'layer2')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wallet_transfers_user_id_idx ON wallet_transfers(user_id);
CREATE INDEX IF NOT EXISTS wallet_transfers_to_user_id_idx ON wallet_transfers(to_user_id);
CREATE INDEX IF NOT EXISTS wallet_transfers_created_at_idx ON wallet_transfers(created_at);

ALTER TABLE wallet_transfers ENABLE ROW LEVEL SECURITY;

-- Los usuarios solo leen transferencias donde son sender o recipient.
-- INSERT/UPDATE solo vía service_role (Express usa supabaseAdmin).
DROP POLICY IF EXISTS wallet_transfers_select_own ON wallet_transfers;
CREATE POLICY wallet_transfers_select_own ON wallet_transfers
  FOR SELECT
  USING (auth.uid() = user_id OR auth.uid() = to_user_id);

DROP POLICY IF EXISTS wallet_transfers_insert_service_role ON wallet_transfers;
CREATE POLICY wallet_transfers_insert_service_role ON wallet_transfers
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS wallet_transfers_no_update ON wallet_transfers;
CREATE POLICY wallet_transfers_no_update ON wallet_transfers
  FOR UPDATE
  USING (false);

DROP POLICY IF EXISTS wallet_transfers_no_delete ON wallet_transfers;
CREATE POLICY wallet_transfers_no_delete ON wallet_transfers
  FOR DELETE
  USING (false);

COMMENT ON TABLE wallet_transfers IS
  'Registro de transferencias P2P de $BYE entre billeteras. Complementa bye_token_transactions '
  '(rewards/staking) con el historial de movimientos entre usuarios.';
