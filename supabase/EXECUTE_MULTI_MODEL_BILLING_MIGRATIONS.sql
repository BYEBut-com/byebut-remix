-- Multi-Model Billing Migrations
-- Migration: 20261009 - Performance, ESG, Data Analytics, Consulting, Invoices
-- Date: 2026-10-10
-- 
-- This script applies all 6 migrations for multi-model billing architecture
-- Order of execution matters due to dependencies
--
-- ⚠️ PRE-REQUISITES:
-- 1. Backup your database in Supabase Dashboard before running
-- 2. Verify auth.users and organizations tables exist
-- 3. Run in Supabase SQL Editor: https://app.supabase.com → SQL Editor
--
-- ✅ POST-EXECUTION:
-- 1. Verify all tables created: performance_based_contracts, performance_measurements, esg_certifications, data_analytics_subscriptions, consulting_projects, invoices
-- 2. Verify indexes created
-- 3. Verify RLS policies enabled
-- 4. Check for any errors in output

-- ============================================================================
-- MIGRATION 1: Performance-Based Contracts
-- ============================================================================
-- File: 20261009_performance_based_contracts.sql
-- Purpose: Contracts for pay-per-kWh/ton CO2 billing (Casino, Government, Retail)

CREATE TABLE IF NOT EXISTS performance_based_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  segment TEXT NOT NULL CHECK (segment IN ('casino', 'government', 'retail')),
  setup_fee_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  monthly_base_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  per_unit_usd NUMERIC(10,4) NOT NULL DEFAULT 0, -- Price per kWh or ton CO2
  unit_type TEXT NOT NULL CHECK (unit_type IN ('kwh', 'ton_co2')),
  baseline_value NUMERIC(15,2), -- Initial consumption/emissions value
  current_value NUMERIC(15,2), -- Current consumption/emissions value
  minimum_savings_pct NUMERIC(5,2) DEFAULT 0, -- Minimum savings guarantee percentage
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'completed', 'cancelled')),
  contract_start TIMESTAMP WITH TIME ZONE NOT NULL,
  contract_end TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_performance_contracts_customer ON performance_based_contracts(customer_id);
CREATE INDEX IF NOT EXISTS idx_performance_contracts_segment ON performance_based_contracts(segment);
CREATE INDEX IF NOT EXISTS idx_performance_contracts_status ON performance_based_contracts(status);
CREATE INDEX IF NOT EXISTS idx_performance_contracts_dates ON performance_based_contracts(contract_start, contract_end);

-- Row Level Security
ALTER TABLE performance_based_contracts ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON performance_based_contracts
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own contracts
CREATE POLICY "users_read_own" ON performance_based_contracts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON performance_based_contracts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE performance_based_contracts IS 'Contracts for performance-based billing (pay-per-kWh/ton CO2)';
COMMENT ON COLUMN performance_based_contracts.setup_fee_usd IS 'One-time setup fee in USD';
COMMENT ON COLUMN performance_based_contracts.per_unit_usd IS 'Price per unit saved (kWh or ton CO2)';
COMMENT ON COLUMN performance_based_contracts.baseline_value IS 'Initial consumption/emissions baseline';
COMMENT ON COLUMN performance_based_contracts.minimum_savings_pct IS 'Minimum savings guarantee percentage (e.g., 30 for 30%)';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_performance_contracts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS performance_contracts_updated_at_trigger ON performance_based_contracts;
CREATE TRIGGER performance_contracts_updated_at_trigger
  BEFORE UPDATE ON performance_based_contracts
  FOR EACH ROW
  EXECUTE FUNCTION update_performance_contracts_updated_at();

-- ============================================================================
-- MIGRATION 2: Performance Measurements
-- ============================================================================
-- File: 20261009_performance_measurements.sql
-- Purpose: Daily energy/carbon measurements for performance contracts

CREATE TABLE IF NOT EXISTS performance_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES performance_based_contracts(id) ON DELETE CASCADE,
  measurement_date DATE NOT NULL,
  measurement_value NUMERIC(15,2) NOT NULL,
  baseline_value NUMERIC(15,2) NOT NULL,
  savings_value NUMERIC(15,2) GENERATED ALWAYS AS (baseline_value - measurement_value) STORED,
  calculated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_performance_measurements_contract ON performance_measurements(contract_id);
CREATE INDEX IF NOT EXISTS idx_performance_measurements_date ON performance_measurements(measurement_date);
CREATE INDEX IF NOT EXISTS idx_performance_measurements_contract_date ON performance_measurements(contract_id, measurement_date);

-- Row Level Security
ALTER TABLE performance_measurements ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON performance_measurements
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read measurements for their contracts
CREATE POLICY "users_read_own_contract" ON performance_measurements
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM performance_based_contracts
      WHERE id = performance_measurements.contract_id
      AND customer_id = auth.uid()
    )
  );

-- Admins can read all
CREATE POLICY "admins_read_all" ON performance_measurements
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE performance_measurements IS 'Daily energy/carbon measurements for performance-based contracts';
COMMENT ON COLUMN performance_measurements.savings_value IS 'Calculated savings (baseline - current)';

-- ============================================================================
-- MIGRATION 3: ESG Certifications
-- ============================================================================
-- File: 20261009_esg_certifications.sql
-- Purpose: ESG certifications with revenue share model

CREATE TABLE IF NOT EXISTS esg_certifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  certification_type TEXT NOT NULL CHECK (certification_type IN ('basic', 'premium', 'enterprise')),
  certification_fee_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  annual_savings_usd NUMERIC(15,2) NOT NULL DEFAULT 0,
  revenue_share_pct NUMERIC(5,2) NOT NULL DEFAULT 25.00, -- Revenue share percentage (e.g., 25 for 25%)
  revenue_share_usd NUMERIC(15,2) GENERATED ALWAYS AS (annual_savings_usd * (revenue_share_pct / 100)) STORED,
  issue_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'revoked')),
  certificate_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_esg_certifications_customer ON esg_certifications(customer_id);
CREATE INDEX IF NOT EXISTS idx_esg_certifications_organization ON esg_certifications(organization_id);
CREATE INDEX IF NOT EXISTS idx_esg_certifications_type ON esg_certifications(certification_type);
CREATE INDEX IF NOT EXISTS idx_esg_certifications_status ON esg_certifications(status);
CREATE INDEX IF NOT EXISTS idx_esg_certifications_dates ON esg_certifications(issue_date, expiry_date);

-- Row Level Security
ALTER TABLE esg_certifications ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON esg_certifications
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own certifications
CREATE POLICY "users_read_own" ON esg_certifications
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON esg_certifications
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE esg_certifications IS 'ESG certifications with revenue share model';
COMMENT ON COLUMN esg_certifications.revenue_share_pct IS 'Revenue share percentage (e.g., 25 for 25%)';
COMMENT ON COLUMN esg_certifications.revenue_share_usd IS 'Calculated revenue share (annual_savings * share_pct / 100)';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_esg_certifications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS esg_certifications_updated_at_trigger ON esg_certifications;
CREATE TRIGGER esg_certifications_updated_at_trigger
  BEFORE UPDATE ON esg_certifications
  FOR EACH ROW
  EXECUTE FUNCTION update_esg_certifications_updated_at();

-- ============================================================================
-- MIGRATION 4: Data Analytics Subscriptions
-- ============================================================================
-- File: 20261009_data_analytics_subscriptions.sql
-- Purpose: Subscriptions for data analytics services (DaaS)

CREATE TABLE IF NOT EXISTS data_analytics_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  service_type TEXT NOT NULL CHECK (service_type IN ('analytics', 'benchmarking', 'insights', 'api')),
  monthly_fee_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  api_calls_included INTEGER NOT NULL DEFAULT 0,
  api_calls_used INTEGER NOT NULL DEFAULT 0,
  overage_per_call_usd NUMERIC(10,4) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'cancelled')),
  subscription_start TIMESTAMP WITH TIME ZONE NOT NULL,
  subscription_end TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_data_analytics_customer ON data_analytics_subscriptions(customer_id);
CREATE INDEX IF NOT EXISTS idx_data_analytics_organization ON data_analytics_subscriptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_data_analytics_service_type ON data_analytics_subscriptions(service_type);
CREATE INDEX IF NOT EXISTS idx_data_analytics_status ON data_analytics_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_data_analytics_dates ON data_analytics_subscriptions(subscription_start, subscription_end);

-- Row Level Security
ALTER TABLE data_analytics_subscriptions ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON data_analytics_subscriptions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own subscriptions
CREATE POLICY "users_read_own" ON data_analytics_subscriptions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON data_analytics_subscriptions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE data_analytics_subscriptions IS 'Subscriptions for data analytics services (DaaS)';
COMMENT ON COLUMN data_analytics_subscriptions.api_calls_included IS 'API calls included in monthly fee';
COMMENT ON COLUMN data_analytics_subscriptions.overage_per_call_usd IS 'Price per API call over included amount';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_data_analytics_subscriptions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS data_analytics_subscriptions_updated_at_trigger ON data_analytics_subscriptions;
CREATE TRIGGER data_analytics_subscriptions_updated_at_trigger
  BEFORE UPDATE ON data_analytics_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_data_analytics_subscriptions_updated_at();

-- ============================================================================
-- MIGRATION 5: Consulting Projects
-- ============================================================================
-- File: 20261009_consulting_projects.sql
-- Purpose: Professional services consulting projects

CREATE TABLE IF NOT EXISTS consulting_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  project_type TEXT NOT NULL CHECK (project_type IN ('implementation', 'optimization', 'esg', 'training')),
  agreed_fee_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  estimated_hours INTEGER NOT NULL DEFAULT 0,
  hourly_rate_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  hours_delivered INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  start_date DATE,
  end_date DATE,
  completion_date DATE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_consulting_projects_customer ON consulting_projects(customer_id);
CREATE INDEX IF NOT EXISTS idx_consulting_projects_organization ON consulting_projects(organization_id);
CREATE INDEX IF NOT EXISTS idx_consulting_projects_type ON consulting_projects(project_type);
CREATE INDEX IF NOT EXISTS idx_consulting_projects_status ON consulting_projects(status);
CREATE INDEX IF NOT EXISTS idx_consulting_projects_dates ON consulting_projects(start_date, end_date);

-- Row Level Security
ALTER TABLE consulting_projects ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON consulting_projects
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own projects
CREATE POLICY "users_read_own" ON consulting_projects
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON consulting_projects
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE consulting_projects IS 'Professional services consulting projects';
COMMENT ON COLUMN consulting_projects.agreed_fee_usd IS 'Agreed total fee for the project';
COMMENT ON COLUMN consulting_projects.hours_delivered IS 'Actual hours delivered to date';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_consulting_projects_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS consulting_projects_updated_at_trigger ON consulting_projects;
CREATE TRIGGER consulting_projects_updated_at_trigger
  BEFORE UPDATE ON consulting_projects
  FOR EACH ROW
  EXECUTE FUNCTION update_consulting_projects_updated_at();

-- ============================================================================
-- MIGRATION 6: Invoices
-- ============================================================================
-- File: 20261009_invoices.sql
-- Purpose: Multi-model invoice generation

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  billing_model TEXT NOT NULL CHECK (billing_model IN ('subscription', 'performance', 'one_time', 'revenue_share', 'data_analytics', 'consulting')),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'EUR', 'ARS', 'GBP', 'JPY')),
  line_items JSONB NOT NULL DEFAULT '[]',
  subtotal_usd NUMERIC(15,2) NOT NULL DEFAULT 0,
  tax_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_usd NUMERIC(15,2) GENERATED ALWAYS AS (subtotal_usd * (tax_pct / 100)) STORED,
  discount_usd NUMERIC(15,2) NOT NULL DEFAULT 0,
  total_usd NUMERIC(15,2) GENERATED ALWAYS AS (subtotal_usd + tax_usd - discount_usd) STORED,
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'paid', 'overdue', 'cancelled')),
  reference_id TEXT, -- Contract ID, Subscription ID, etc.
  notes TEXT,
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_organization ON invoices(organization_id);
CREATE INDEX IF NOT EXISTS idx_invoices_billing_model ON invoices(billing_model);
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
COMMENT ON TABLE invoices IS 'Multi-model invoice generation for all billing models';
COMMENT ON COLUMN invoices.billing_model IS 'Billing model: subscription, performance, one_time, revenue_share, data_analytics, consulting';
COMMENT ON COLUMN invoices.line_items IS 'JSON array of line items with description, quantity, unit_price, total';
COMMENT ON COLUMN invoices.tax_usd IS 'Calculated tax amount (subtotal * tax_pct / 100)';
COMMENT ON COLUMN invoices.total_usd IS 'Calculated total (subtotal + tax - discount)';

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

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Verify all tables created
DO $$
DECLARE
  table_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO table_count
  FROM information_schema.tables
  WHERE table_schema = 'public'
  AND table_name IN (
    'performance_based_contracts',
    'performance_measurements',
    'esg_certifications',
    'data_analytics_subscriptions',
    'consulting_projects',
    'invoices'
  );
  
  IF table_count = 6 THEN
    RAISE NOTICE '✅ SUCCESS: All 6 tables created';
  ELSE
    RAISE NOTICE '⚠️ WARNING: Only % tables created (expected 6)', table_count;
  END IF;
END $$;

-- Verify all indexes created
DO $$
DECLARE
  index_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO index_count
  FROM pg_indexes
  WHERE schemaname = 'public'
  AND indexname LIKE ANY(ARRAY[
    'idx_performance_%',
    'idx_esg_%',
    'idx_data_analytics_%',
    'idx_consulting_%',
    'idx_invoices_%'
  ]);
  
  IF index_count >= 20 THEN
    RAISE NOTICE '✅ SUCCESS: Indexes created (count: %)', index_count;
  ELSE
    RAISE NOTICE '⚠️ WARNING: Fewer indexes than expected (count: %)', index_count;
  END IF;
END $$;

-- Verify RLS enabled on all tables
DO $$
DECLARE
  rls_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO rls_count
  FROM pg_tables
  WHERE schemaname = 'public'
  AND tablename IN (
    'performance_based_contracts',
    'performance_measurements',
    'esg_certifications',
    'data_analytics_subscriptions',
    'consulting_projects',
    'invoices'
  )
  AND relrowsecurity = true;
  
  IF rls_count = 6 THEN
    RAISE NOTICE '✅ SUCCESS: RLS enabled on all 6 tables';
  ELSE
    RAISE NOTICE '⚠️ WARNING: RLS not enabled on all tables (count: %)', rls_count;
  END IF;
END $$;

-- ============================================================================
-- COMPLETION MESSAGE
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '════════════════════════════════════════════════════════════════════';
  RAISE NOTICE 'Multi-Model Billing Migrations - EXECUTION COMPLETE';
  RAISE NOTICE '════════════════════════════════════════════════════════════════════';
  RAISE NOTICE '';
  RAISE NOTICE '✅ Tables created:';
  RAISE NOTICE '   - performance_based_contracts';
  RAISE NOTICE '   - performance_measurements';
  RAISE NOTICE '   - esg_certifications';
  RAISE NOTICE '   - data_analytics_subscriptions';
  RAISE NOTICE '   - consulting_projects';
  RAISE NOTICE '   - invoices';
  RAISE NOTICE '';
  RAISE NOTICE '✅ Features:';
  RAISE NOTICE '   - Performance-based billing (pay-per-kWh/ton CO2)';
  RAISE NOTICE '   - ESG certifications with revenue share';
  RAISE NOTICE '   - Data analytics subscriptions (DaaS)';
  RAISE NOTICE '   - Consulting project tracking';
  RAISE NOTICE '   - Multi-model invoice generation';
  RAISE NOTICE '';
  RAISE NOTICE '⚠️ Next steps:';
  RAISE NOTICE '   1. Verify tables in Supabase Dashboard → Database';
  RAISE NOTICE '   2. Test services in development environment';
  RAISE NOTICE '   3. Update frontend to use new endpoints';
  RAISE NOTICE '   4. Monitor for any errors in logs';
  RAISE NOTICE '';
  RAISE NOTICE '════════════════════════════════════════════════════════════════════';
END $$;
