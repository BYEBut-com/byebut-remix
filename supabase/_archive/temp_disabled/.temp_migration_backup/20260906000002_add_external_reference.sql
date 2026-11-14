-- Migration: Add external_reference column to subscriptions table
-- Purpose: Mercado Pago payment ID for webhook idempotency (prevents duplicate charges)
-- Used in: Production MVP Blockers - Payment Flow (Tasks 4-7)
-- Date: 2026-09-06
-- Status: IDEMPOTENT - Column already exists from migration 20260730000002, this migration ensures consistency

-- Add external_reference column with UNIQUE constraint (idempotent)
-- This column stores Mercado Pago payment ID to prevent duplicate webhook processing
ALTER TABLE subscriptions 
ADD COLUMN IF NOT EXISTS external_reference TEXT;

-- Add UNIQUE constraint if not exists (requires conditional logic)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'subscriptions_external_reference_key' 
    AND conrelid = 'subscriptions'::regclass
  ) THEN
    -- Only add constraint if column doesn't already have one
    -- Note: Column may have constraint from previous migration
    ALTER TABLE subscriptions 
    ADD CONSTRAINT subscriptions_external_reference_key UNIQUE (external_reference);
  END IF;
END $$;

-- Add comment for documentation
COMMENT ON COLUMN subscriptions.external_reference IS 'Mercado Pago payment ID for webhook idempotency (prevents duplicate charges)';

-- Create partial index for fast lookup (only non-NULL values need indexing)
-- Using IF NOT EXISTS pattern for idempotency
CREATE INDEX IF NOT EXISTS idx_subscriptions_external_reference 
ON subscriptions(external_reference) 
WHERE external_reference IS NOT NULL;

-- Verification: Column should now exist with proper constraints
-- Run this query to verify:
-- SELECT column_name, data_type, is_nullable 
-- FROM information_schema.columns 
-- WHERE table_name='subscriptions' AND column_name='external_reference';

