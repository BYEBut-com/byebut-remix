-- Code Clone Army - License & Purchase Tables
-- Supports $49 lifetime license sales via Mercado Pago
-- Migration: 20261108_code_clone_army_licenses.sql

-- Pending/fulfilled purchases created at checkout time.
-- external_reference is sent to Mercado Pago and echoed back in webhooks.
CREATE TABLE IF NOT EXISTS cca_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  external_reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'refunded', 'cancelled')),
  mp_payment_id TEXT,
  amount_usd NUMERIC(10,2) NOT NULL DEFAULT 49.00,
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cca_purchases_email ON cca_purchases(email);
CREATE INDEX IF NOT EXISTS idx_cca_purchases_status ON cca_purchases(status);
CREATE INDEX IF NOT EXISTS idx_cca_purchases_mp_payment ON cca_purchases(mp_payment_id);

-- Issued licenses. The raw key is NEVER stored — only its SHA-256 hash.
-- key_prefix (first 8 chars) is kept for support lookups.
CREATE TABLE IF NOT EXISTS cca_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES cca_purchases(id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE,
  key_prefix TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  activated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  revoked_at TIMESTAMP WITH TIME ZONE,
  revoke_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cca_licenses_key_hash ON cca_licenses(key_hash);
CREATE INDEX IF NOT EXISTS idx_cca_licenses_email ON cca_licenses(email);
CREATE INDEX IF NOT EXISTS idx_cca_licenses_purchase ON cca_licenses(purchase_id);

-- One active license per purchase (idempotent fulfillment)
CREATE UNIQUE INDEX IF NOT EXISTS idx_cca_licenses_one_per_purchase
  ON cca_licenses(purchase_id)
  WHERE status = 'active';

-- Row Level Security: service role only (backend manages all access)
ALTER TABLE cca_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE cca_licenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_purchases" ON cca_purchases
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_licenses" ON cca_licenses
  FOR ALL TO service_role USING (true) WITH CHECK (true);
