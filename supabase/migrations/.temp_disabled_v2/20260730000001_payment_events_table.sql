-- 20260730000001_payment_events_table.sql
-- Create payment_events table for webhook audit trail and reconciliation

CREATE TABLE IF NOT EXISTS payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id TEXT NOT NULL,
    payment_id TEXT,
    external_reference TEXT,
    status TEXT NOT NULL,
    amount DECIMAL(10,2),
    currency VARCHAR(3),
    topic TEXT NOT NULL,
    action TEXT,
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_payment_events_event_id ON payment_events(event_id);
CREATE INDEX IF NOT EXISTS idx_payment_events_payment_id ON payment_events(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_events_external_reference ON payment_events(external_reference);
CREATE INDEX IF NOT EXISTS idx_payment_events_status ON payment_events(status);
CREATE INDEX IF NOT EXISTS idx_payment_events_received_at ON payment_events(received_at);

-- Add comments
COMMENT ON TABLE payment_events IS 'Audit log of Mercado Pago webhook events for reconciliation';
COMMENT ON COLUMN payment_events.event_id IS 'Mercado Pago event ID';
COMMENT ON COLUMN payment_events.payment_id IS 'Mercado Pago payment ID';
COMMENT ON COLUMN payment_events.external_reference IS 'External reference for tracking';
COMMENT ON COLUMN payment_events.status IS 'Payment status (approved, rejected, etc.)';
COMMENT ON COLUMN payment_events.topic IS 'Webhook topic (payment, preapproval, etc.)';
COMMENT ON COLUMN payment_events.action IS 'Webhook action';
COMMENT ON COLUMN payment_events.received_at IS 'When the webhook was received';
COMMENT ON COLUMN payment_events.processed_at IS 'When the webhook was processed';

-- Enable RLS
ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;

-- Policy: Service role can do anything (for webhooks)
CREATE POLICY "Service role full access" ON payment_events
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Policy: Users can view their own payment events
-- CREATE POLICY "Users view own events" ON payment_events
--     FOR SELECT
--     TO authenticated
--     USING (
--         EXISTS (
--             SELECT 1 FROM subscriptions s
--             WHERE s.external_reference = payment_events.external_reference
--             AND s.user_id = auth.uid()
--         )
--     );
