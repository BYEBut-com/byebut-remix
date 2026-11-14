-- Invoices Table
-- Supports multi-model billing invoice generation
-- Migration: 20261009_invoices.sql

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  billing_model TEXT NOT NULL CHECK (billing_model IN ('subscription', 'performance', 'one_time', 'revenue_share', 'data_analytics', 'consulting')),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'EUR', 'ARS', 'GBP', 'JPY')),
  line_items JSONB NOT NULL DEFAULT '[]',
  subtotal_usd NUMERIC(15,2) NOT NULL DEFAULT 0,
  tax_usd NUMERIC(15,2) NOT NULL DEFAULT 0,
  discount_usd NUMERIC(15,2) NOT NULL DEFAULT 0,
  total_usd NUMERIC(15,2) NOT NULL DEFAULT 0,
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'paid', 'overdue', 'cancelled')),
  reference_id TEXT, -- Contract ID, Subscription ID, Certification ID, Project ID
  payment_provider TEXT, -- 'mercadopago', 'stripe', 'manual'
  payment_reference_id TEXT, -- Provider's payment ID
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_org ON invoices(organization_id);
CREATE INDEX IF NOT EXISTS idx_invoices_model ON invoices(billing_model);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);
CREATE INDEX IF NOT EXISTS idx_invoices_reference ON invoices(reference_id);

-- Row Level Security
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON invoices
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own invoices
CREATE POLICY "users_read_own" ON invoices
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON invoices
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE invoices IS 'Multi-model billing invoices supporting subscription, performance, one-time, revenue share, data analytics, and consulting models';
COMMENT ON COLUMN invoices.line_items IS 'JSON array of line items with description, quantity, unit_price, total, metadata';
COMMENT ON COLUMN invoices.billing_model IS 'Billing model type: subscription, performance, one_time, revenue_share, data_analytics, consulting';
COMMENT ON COLUMN invoices.reference_id IS 'Reference to related entity (contract_id, subscription_id, certification_id, project_id)';
COMMENT ON COLUMN invoices.payment_reference_id IS 'Payment provider transaction ID when invoice is paid';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_invoices_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS invoices_updated_at_trigger ON invoices;
CREATE TRIGGER invoices_updated_at_trigger
  BEFORE UPDATE ON invoices
  FOR EACH ROW
  EXECUTE FUNCTION update_invoices_updated_at();
