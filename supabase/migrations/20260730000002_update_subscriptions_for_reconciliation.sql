-- 20260730000002_update_subscriptions_for_reconciliation.sql
-- Update subscriptions table with additional fields needed for reconciliation

-- Add columns if they don't exist
-- ALTER TABLE subscriptions 
-- ADD COLUMN IF NOT EXISTS external_reference TEXT UNIQUE,
-- ADD COLUMN IF NOT EXISTS mp_payment_id TEXT,
-- ADD COLUMN IF NOT EXISTS mp_preapproval_id TEXT,
-- ADD COLUMN IF NOT EXISTS amount DECIMAL(10,2),
-- ADD COLUMN IF NOT EXISTS currency VARCHAR(3) DEFAULT 'ARS',
-- ADD COLUMN IF NOT EXISTS payer_email TEXT,
-- ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50),
-- ADD COLUMN IF NOT EXISTS activated_at TIMESTAMP WITH TIME ZONE,
-- ADD COLUMN IF NOT EXISTS current_period_ends_at TIMESTAMP WITH TIME ZONE,
-- ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP WITH TIME ZONE,
-- ADD COLUMN IF NOT EXISTS max_devices INTEGER DEFAULT 5;

-- Create unique index on external_reference for idempotency
-- CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_external_reference_unique 
-- ON subscriptions(external_reference) 
-- WHERE external_reference IS NOT NULL;

-- Create indexes for common queries
-- CREATE INDEX IF NOT EXISTS idx_subscriptions_mp_payment_id ON subscriptions(mp_payment_id);
-- CREATE INDEX IF NOT EXISTS idx_subscriptions_mp_preapproval_id ON subscriptions(mp_preapproval_id);
-- CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
-- CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_type ON subscriptions(plan_type);

-- Add comments
-- COMMENT ON COLUMN subscriptions.external_reference IS 'External reference from Mercado Pago for tracking';
-- COMMENT ON COLUMN subscriptions.mp_payment_id IS 'Mercado Pago payment ID';
-- COMMENT ON COLUMN subscriptions.mp_preapproval_id IS 'Mercado Pago preapproval plan ID';
-- COMMENT ON COLUMN subscriptions.amount IS 'Subscription amount';
-- COMMENT ON COLUMN subscriptions.currency IS 'Currency code (ARS, USD, etc.)';
-- COMMENT ON COLUMN subscriptions.payer_email IS 'Payer email from Mercado Pago';
-- COMMENT ON COLUMN subscriptions.payment_method IS 'Payment method (credit_card, debit_card, etc.)';
-- COMMENT ON COLUMN subscriptions.activated_at IS 'When subscription was activated';
-- COMMENT ON COLUMN subscriptions.current_period_ends_at IS 'Current billing period end date';
-- COMMENT ON COLUMN subscriptions.cancelled_at IS 'When subscription was cancelled';
-- COMMENT ON COLUMN subscriptions.max_devices IS 'Maximum number of devices allowed';

-- Create a function to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_subscriptions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically update updated_at
-- DROP TRIGGER IF EXISTS update_subscriptions_updated_at_trigger ON subscriptions;
-- CREATE TRIGGER update_subscriptions_updated_at_trigger
--     BEFORE UPDATE ON subscriptions
--     FOR EACH ROW
--     EXECUTE FUNCTION update_subscriptions_updated_at();

-- RLS Policies for subscriptions
-- Drop existing policies if they exist
-- DROP POLICY IF EXISTS "subscriptions_select_own" ON subscriptions;
-- DROP POLICY IF EXISTS "subscriptions_insert_own" ON subscriptions;
-- DROP POLICY IF EXISTS "subscriptions_update_own" ON subscriptions;

-- Policy: Users can view their own subscriptions
-- CREATE POLICY "subscriptions_select_own" ON subscriptions
--     FOR SELECT
--     TO authenticated
--     USING (user_id = auth.uid());

-- Policy: Users can insert their own subscriptions
-- CREATE POLICY "subscriptions_insert_own" ON subscriptions
--     FOR INSERT
--     TO authenticated
--     WITH CHECK (user_id = auth.uid());

-- Policy: Users can update their own subscriptions
-- CREATE POLICY "subscriptions_update_own" ON subscriptions
--     FOR UPDATE
--     TO authenticated
--     USING (user_id = auth.uid())
--     WITH CHECK (user_id = auth.uid());

-- Policy: Service role can do anything (for webhooks)
-- CREATE POLICY "subscriptions_service_role_full" ON subscriptions
--     FOR ALL
--     TO service_role
--     USING (true)
--     WITH CHECK (true);
