-- Migration: Extend billing_ledger with webhook tracking columns
-- Date: 2026-01-14
-- Description: Add webhook_event_id, webhook_attempt_count, and last_webhook_error columns to billing_ledger

-- ─── Extend billing_ledger table with webhook tracking columns ───────────────

ALTER TABLE billing_ledger 
  ADD COLUMN IF NOT EXISTS webhook_event_id TEXT;

ALTER TABLE billing_ledger 
  ADD COLUMN IF NOT EXISTS webhook_attempt_count INT NOT NULL DEFAULT 0;

ALTER TABLE billing_ledger 
  ADD COLUMN IF NOT EXISTS last_webhook_error TEXT;

-- ─── Create UNIQUE index to prevent duplicate webhooks ────────────────────────

CREATE UNIQUE INDEX IF NOT EXISTS billing_ledger_webhook_event_id_idx 
  ON billing_ledger(webhook_event_id) 
  WHERE webhook_event_id IS NOT NULL;

-- ─── Add FK constraint (implicit) ─────────────────────────────────────────────
-- webhook_event_id links to webhook_events.webhook_event_id (not enforced in DB, but documented)

-- Add SQL comments for documentation
COMMENT ON COLUMN billing_ledger.webhook_event_id IS 'Links to webhook_events.webhook_event_id for audit trail. UNIQUE to ensure 1:1 mapping between webhook event and billing entry.';
COMMENT ON COLUMN billing_ledger.webhook_attempt_count IS 'Number of webhook processing attempts for this payment. Used for diagnostics and retry logic.';
COMMENT ON COLUMN billing_ledger.last_webhook_error IS 'Last error message from webhook processing. Used for debugging and ops alerts.';
