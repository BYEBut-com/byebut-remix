-- =============================================================================
-- MIGRATION: Create invoices table
-- Date: 2026-10-03
-- Description: Table for storing invoice data for payments
-- =============================================================================

CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    payment_id TEXT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    generated_at TIMESTAMP WITH TIME ZONE,
    pdf_url TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT status_valid CHECK (status IN ('pending', 'generated', 'failed'))
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_invoices_user_id ON invoices(user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_payment_id ON invoices(payment_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at DESC);

-- RLS
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own invoices
CREATE POLICY "Users can view own invoices" ON invoices
    FOR SELECT
    USING (user_id = auth.uid());

-- Policy: Users can insert their own invoices (usually handled by backend)
CREATE POLICY "Users can insert own invoices" ON invoices
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Updated at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_invoices_updated_at ON invoices;
CREATE TRIGGER update_invoices_updated_at
    BEFORE UPDATE ON invoices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE invoices IS 'Invoice records for payments';
COMMENT ON COLUMN invoices.payment_id IS 'External payment ID from Mercado Pago';
COMMENT ON COLUMN invoices.pdf_url IS 'URL to generated PDF invoice';
COMMENT ON COLUMN invoices.metadata IS 'Additional payment metadata';
