-- Migration: Add Webhook Infrastructure for Mercado Pago IPN
-- Date: 2026-01-14
-- Description: Create webhook_events table and payment_state_transitions table for audit trail

-- ─── Create webhook_events table (immutable audit trail) ────────────────────

CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_event_id TEXT NOT NULL UNIQUE, -- x-request-id from Mercado Pago
  provider TEXT NOT NULL CHECK (provider IN ('mercadopago', 'stripe')),
  topic TEXT NOT NULL, -- 'payment', 'plan', 'invoice'
  resource_id TEXT NOT NULL, -- Payment ID, plan ID, etc.
  action TEXT NOT NULL, -- 'created', 'updated', 'payment.approved'
  raw_body JSONB NOT NULL, -- Full payload for audit trail
  source TEXT NOT NULL DEFAULT 'webhook' CHECK (source IN ('webhook', 'reconciliation', 'manual')),
  ip_address INET,
  signature_valid BOOLEAN NOT NULL DEFAULT TRUE,
  timestamp_valid BOOLEAN NOT NULL DEFAULT TRUE,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  processed_at TIMESTAMPTZ,
  processing_error TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indices for webhook_events
CREATE INDEX IF NOT EXISTS webhook_events_provider_topic_idx 
  ON webhook_events(provider, topic);

CREATE INDEX IF NOT EXISTS webhook_events_resource_id_idx 
  ON webhook_events(resource_id);

CREATE INDEX IF NOT EXISTS webhook_events_created_at_idx 
  ON webhook_events(created_at DESC);

CREATE INDEX IF NOT EXISTS webhook_events_received_at_idx 
  ON webhook_events(received_at DESC);

CREATE INDEX IF NOT EXISTS webhook_events_processed_idx 
  ON webhook_events(processed);

-- ─── Create payment_state_transitions table (audit trail of state changes) ───

CREATE TABLE IF NOT EXISTS payment_state_transitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  billing_ledger_id UUID NOT NULL REFERENCES billing_ledger(id) ON DELETE CASCADE,
  from_state TEXT NOT NULL,
  to_state TEXT NOT NULL,
  trigger TEXT NOT NULL, -- 'webhook:payment.approved', 'api:refund', 'cron:expiry'
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indices for payment_state_transitions
CREATE INDEX IF NOT EXISTS payment_state_transitions_billing_ledger_id_idx 
  ON payment_state_transitions(billing_ledger_id);

CREATE INDEX IF NOT EXISTS payment_state_transitions_created_at_idx 
  ON payment_state_transitions(created_at DESC);

-- ─── Enable RLS for webhook_events ────────────────────────────────────────

ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;

-- Only service_role can INSERT webhook events
CREATE POLICY IF NOT EXISTS "webhook_events_insert_service_role_only" 
  ON webhook_events FOR INSERT 
  WITH CHECK (auth.role() = 'service_role');

-- Only service_role can SELECT (admin access)
CREATE POLICY IF NOT EXISTS "webhook_events_select_admin_only" 
  ON webhook_events FOR SELECT 
  USING (auth.role() = 'service_role');

-- ─── Enable RLS for payment_state_transitions ────────────────────────────────

ALTER TABLE payment_state_transitions ENABLE ROW LEVEL SECURITY;

-- Only service_role can INSERT
CREATE POLICY IF NOT EXISTS "payment_state_transitions_insert_service_role_only" 
  ON payment_state_transitions FOR INSERT 
  WITH CHECK (auth.role() = 'service_role');

-- Only service_role can SELECT
CREATE POLICY IF NOT EXISTS "payment_state_transitions_select_admin_only" 
  ON payment_state_transitions FOR SELECT 
  USING (auth.role() = 'service_role');

-- Add SQL comments for documentation
COMMENT ON TABLE webhook_events IS 'Immutable audit trail of all incoming webhooks from payment providers. Used for debugging, idempotency checks, and compliance.';
COMMENT ON COLUMN webhook_events.webhook_event_id IS 'Unique identifier from payment provider (e.g., Mercado Pago x-request-id). PRIMARY KEY for idempotency.';
COMMENT ON COLUMN webhook_events.processed IS 'TRUE when this webhook has been fully processed and billing_ledger updated. Used to prevent double-processing.';

COMMENT ON TABLE payment_state_transitions IS 'Immutable audit trail of all payment state changes. Tracks legal transitions through state machine.';
COMMENT ON COLUMN payment_state_transitions.trigger IS 'What triggered the state change. Format: "source:event" (e.g., "webhook:payment.approved", "cron:expiry").';
