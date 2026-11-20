-- Migration: bye_wallets — billeteras $BYE off-chain por usuario
-- El address es un identificador determinista de 64 hex chars generado por Express
-- (sha256 de "byebut-wallet:{user_id}"). El balance real se deriva del ledger
-- (bye_token_transactions + wallet_transfers); las columnas balance/staked quedan
-- como espejo informativo para compatibilidad con código existente.

CREATE TABLE IF NOT EXISTS bye_wallets (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  wallet_address TEXT NOT NULL UNIQUE,           -- 64 chars hex (sin 0x)
  balance        NUMERIC(18,6) NOT NULL DEFAULT 0,
  staked         NUMERIC(18,6) NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bye_wallets_address_idx ON bye_wallets(wallet_address);

ALTER TABLE bye_wallets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bye_wallets_select_own ON bye_wallets;
CREATE POLICY bye_wallets_select_own ON bye_wallets
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS bye_wallets_insert_service_role ON bye_wallets;
CREATE POLICY bye_wallets_insert_service_role ON bye_wallets
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS bye_wallets_update_service_role ON bye_wallets;
CREATE POLICY bye_wallets_update_service_role ON bye_wallets
  FOR UPDATE
  USING (auth.role() = 'service_role');

COMMENT ON TABLE bye_wallets IS
  'Billeteras $BYE off-chain. wallet_address es un identificador determinista de 64 hex '
  'generado por el backend; el balance autoritativo se calcula desde el ledger.';
