import { Client } from 'pg';

// Direct connection to Supabase (session mode for migrations)
const connectionString =
  'postgresql://postgres.bcnlkieshcjseyyqnrwx:NWf8dq9KB:P_znN@aws-0-sa-east-1.pooler.supabase.com:5432/postgres';

const client = new Client({
  connectionString,
  ssl: {
    rejectUnauthorized: false,
  },
});

async function createPolicyIfNotExists(tableName, policyName, policySql) {
  const checkResult = await client.query(
    `
    SELECT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE tablename = $1 AND policyname = $2
    );
  `,
    [tableName, policyName]
  );

  if (!checkResult.rows[0].exists) {
    await client.query(policySql);
    console.log(`  ✅ Política ${policyName} creada`);
  } else {
    console.log(`  ✅ Política ${policyName} ya existe, saltando`);
  }
}

async function executeMigration() {
  try {
    console.log('🔌 Conectando a Supabase...');
    await client.connect();
    console.log('✅ Conectado exitosamente');

    // First, check if user_roles table exists
    console.log('\n🔍 Verificando tabla user_roles...');
    const checkTableResult = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'user_roles'
      );
    `);

    const userRolesExists = checkTableResult.rows[0].exists;
    console.log(`user_roles existe: ${userRolesExists}`);

    // If user_roles doesn't exist, create it first
    if (!userRolesExists) {
      console.log('\n🔨 Creando tabla user_roles...');
      await client.query(`
        CREATE TABLE IF NOT EXISTS user_roles (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK (role IN ('admin', 'moderator', 'user')),
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          UNIQUE(user_id, role)
        );
      `);
      console.log('✅ Tabla user_roles creada');

      // Create indexes
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
        CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role);
      `);
      console.log('✅ Índices de user_roles creados');

      // Enable RLS
      await client.query('ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY');
      console.log('✅ RLS habilitado en user_roles');

      // Create policies
      await createPolicyIfNotExists(
        'user_roles',
        'service_role_all',
        `
        CREATE POLICY "service_role_all" ON user_roles
          FOR ALL TO service_role USING (true) WITH CHECK (true);
      `
      );
    } else {
      console.log('✅ user_roles ya existe, saltando creación');
    }

    // Now execute the multi-model billing migrations
    console.log('\n🚀 Ejecutando migraciones de multi-model billing...');

    // Migration 1: Performance-Based Contracts
    console.log('\n📋 Migración 1: Performance-Based Contracts');
    await client.query(`
      CREATE TABLE IF NOT EXISTS performance_based_contracts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
        segment TEXT NOT NULL CHECK (segment IN ('casino', 'government', 'retail')),
        setup_fee_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
        monthly_base_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
        per_unit_usd NUMERIC(10,4) NOT NULL DEFAULT 0,
        unit_type TEXT NOT NULL CHECK (unit_type IN ('kwh', 'ton_co2')),
        baseline_value NUMERIC(15,2),
        current_value NUMERIC(15,2),
        minimum_savings_pct NUMERIC(5,2) DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'completed', 'cancelled')),
        contract_start TIMESTAMP WITH TIME ZONE NOT NULL,
        contract_end TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    console.log('✅ Tabla performance_based_contracts creada');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_performance_contracts_customer ON performance_based_contracts(customer_id);
      CREATE INDEX IF NOT EXISTS idx_performance_contracts_segment ON performance_based_contracts(segment);
      CREATE INDEX IF NOT EXISTS idx_performance_contracts_status ON performance_based_contracts(status);
      CREATE INDEX IF NOT EXISTS idx_performance_contracts_dates ON performance_based_contracts(contract_start, contract_end);
    `);
    console.log('✅ Índices de performance_based_contracts creados');

    await client.query('ALTER TABLE performance_based_contracts ENABLE ROW LEVEL SECURITY');
    await createPolicyIfNotExists(
      'performance_based_contracts',
      'service_role_all',
      `
      CREATE POLICY "service_role_all" ON performance_based_contracts
        FOR ALL TO service_role USING (true) WITH CHECK (true);
    `
    );
    await createPolicyIfNotExists(
      'performance_based_contracts',
      'users_read_own',
      `
      CREATE POLICY "users_read_own" ON performance_based_contracts
        FOR SELECT TO authenticated USING (auth.uid() = customer_id);
    `
    );
    await createPolicyIfNotExists(
      'performance_based_contracts',
      'admins_read_all',
      `
      CREATE POLICY "admins_read_all" ON performance_based_contracts
        FOR SELECT TO authenticated USING (
          EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'admin')
        );
    `
    );
    console.log('✅ RLS y políticas de performance_based_contracts creadas');

    // Migration 2: Performance Measurements
    console.log('\n📋 Migración 2: Performance Measurements');
    await client.query(`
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
    `);
    console.log('✅ Tabla performance_measurements creada');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_performance_measurements_contract ON performance_measurements(contract_id);
      CREATE INDEX IF NOT EXISTS idx_performance_measurements_date ON performance_measurements(measurement_date);
      CREATE INDEX IF NOT EXISTS idx_performance_measurements_contract_date ON performance_measurements(contract_id, measurement_date);
    `);
    console.log('✅ Índices de performance_measurements creados');

    await client.query('ALTER TABLE performance_measurements ENABLE ROW LEVEL SECURITY');
    await createPolicyIfNotExists(
      'performance_measurements',
      'service_role_all',
      `
      CREATE POLICY "service_role_all" ON performance_measurements
        FOR ALL TO service_role USING (true) WITH CHECK (true);
    `
    );
    await createPolicyIfNotExists(
      'performance_measurements',
      'users_read_own_contract',
      `
      CREATE POLICY "users_read_own_contract" ON performance_measurements
        FOR SELECT TO authenticated USING (
          EXISTS (
            SELECT 1 FROM performance_based_contracts
            WHERE id = performance_measurements.contract_id AND customer_id = auth.uid()
          )
        );
    `
    );
    await createPolicyIfNotExists(
      'performance_measurements',
      'admins_read_all',
      `
      CREATE POLICY "admins_read_all" ON performance_measurements
        FOR SELECT TO authenticated USING (
          EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'admin')
        );
    `
    );
    console.log('✅ RLS y políticas de performance_measurements creadas');

    // Migration 3: ESG Certifications
    console.log('\n📋 Migración 3: ESG Certifications');
    await client.query(`
      CREATE TABLE IF NOT EXISTS esg_certifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
        certification_type TEXT NOT NULL CHECK (certification_type IN ('basic', 'premium', 'enterprise')),
        certification_fee_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
        annual_savings_usd NUMERIC(15,2) NOT NULL DEFAULT 0,
        revenue_share_pct NUMERIC(5,2) NOT NULL DEFAULT 25.00,
        revenue_share_usd NUMERIC(15,2) GENERATED ALWAYS AS (annual_savings_usd * (revenue_share_pct / 100)) STORED,
        issue_date DATE NOT NULL,
        expiry_date DATE NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'revoked')),
        certificate_url TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    console.log('✅ Tabla esg_certifications creada');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_esg_certifications_customer ON esg_certifications(customer_id);
      CREATE INDEX IF NOT EXISTS idx_esg_certifications_organization ON esg_certifications(organization_id);
      CREATE INDEX IF NOT EXISTS idx_esg_certifications_type ON esg_certifications(certification_type);
      CREATE INDEX IF NOT EXISTS idx_esg_certifications_status ON esg_certifications(status);
      CREATE INDEX IF NOT EXISTS idx_esg_certifications_dates ON esg_certifications(issue_date, expiry_date);
    `);
    console.log('✅ Índices de esg_certifications creados');

    await client.query('ALTER TABLE esg_certifications ENABLE ROW LEVEL SECURITY');
    await createPolicyIfNotExists(
      'esg_certifications',
      'service_role_all',
      `
      CREATE POLICY "service_role_all" ON esg_certifications
        FOR ALL TO service_role USING (true) WITH CHECK (true);
    `
    );
    await createPolicyIfNotExists(
      'esg_certifications',
      'users_read_own',
      `
      CREATE POLICY "users_read_own" ON esg_certifications
        FOR SELECT TO authenticated USING (auth.uid() = customer_id);
    `
    );
    await createPolicyIfNotExists(
      'esg_certifications',
      'admins_read_all',
      `
      CREATE POLICY "admins_read_all" ON esg_certifications
        FOR SELECT TO authenticated USING (
          EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'admin')
        );
    `
    );
    console.log('✅ RLS y políticas de esg_certifications creadas');

    // Migration 4: Data Analytics Subscriptions
    console.log('\n📋 Migración 4: Data Analytics Subscriptions');
    await client.query(`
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
    `);
    console.log('✅ Tabla data_analytics_subscriptions creada');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_data_analytics_customer ON data_analytics_subscriptions(customer_id);
      CREATE INDEX IF NOT EXISTS idx_data_analytics_organization ON data_analytics_subscriptions(organization_id);
      CREATE INDEX IF NOT EXISTS idx_data_analytics_service_type ON data_analytics_subscriptions(service_type);
      CREATE INDEX IF NOT EXISTS idx_data_analytics_status ON data_analytics_subscriptions(status);
      CREATE INDEX IF NOT EXISTS idx_data_analytics_dates ON data_analytics_subscriptions(subscription_start, subscription_end);
    `);
    console.log('✅ Índices de data_analytics_subscriptions creados');

    await client.query('ALTER TABLE data_analytics_subscriptions ENABLE ROW LEVEL SECURITY');
    await createPolicyIfNotExists(
      'data_analytics_subscriptions',
      'service_role_all',
      `
      CREATE POLICY "service_role_all" ON data_analytics_subscriptions
        FOR ALL TO service_role USING (true) WITH CHECK (true);
    `
    );
    await createPolicyIfNotExists(
      'data_analytics_subscriptions',
      'users_read_own',
      `
      CREATE POLICY "users_read_own" ON data_analytics_subscriptions
        FOR SELECT TO authenticated USING (auth.uid() = customer_id);
    `
    );
    await createPolicyIfNotExists(
      'data_analytics_subscriptions',
      'admins_read_all',
      `
      CREATE POLICY "admins_read_all" ON data_analytics_subscriptions
        FOR SELECT TO authenticated USING (
          EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'admin')
        );
    `
    );
    console.log('✅ RLS y políticas de data_analytics_subscriptions creadas');

    // Migration 5: Consulting Projects
    console.log('\n📋 Migración 5: Consulting Projects');
    await client.query(`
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
    `);
    console.log('✅ Tabla consulting_projects creada');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_consulting_projects_customer ON consulting_projects(customer_id);
      CREATE INDEX IF NOT EXISTS idx_consulting_projects_organization ON consulting_projects(organization_id);
      CREATE INDEX IF NOT EXISTS idx_consulting_projects_type ON consulting_projects(project_type);
      CREATE INDEX IF NOT EXISTS idx_consulting_projects_status ON consulting_projects(status);
      CREATE INDEX IF NOT EXISTS idx_consulting_projects_dates ON consulting_projects(start_date, end_date);
    `);
    console.log('✅ Índices de consulting_projects creados');

    await client.query('ALTER TABLE consulting_projects ENABLE ROW LEVEL SECURITY');
    await createPolicyIfNotExists(
      'consulting_projects',
      'service_role_all',
      `
      CREATE POLICY "service_role_all" ON consulting_projects
        FOR ALL TO service_role USING (true) WITH CHECK (true);
    `
    );
    await createPolicyIfNotExists(
      'consulting_projects',
      'users_read_own',
      `
      CREATE POLICY "users_read_own" ON consulting_projects
        FOR SELECT TO authenticated USING (auth.uid() = customer_id);
    `
    );
    await createPolicyIfNotExists(
      'consulting_projects',
      'admins_read_all',
      `
      CREATE POLICY "admins_read_all" ON consulting_projects
        FOR SELECT TO authenticated USING (
          EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'admin')
        );
    `
    );
    console.log('✅ RLS y políticas de consulting_projects creadas');

    // Migration 6: Invoices
    console.log('\n📋 Migración 6: Invoices');
    await client.query(`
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
        total_usd NUMERIC(15,2) GENERATED ALWAYS AS (subtotal_usd + (subtotal_usd * (tax_pct / 100)) - discount_usd) STORED,
        due_date DATE NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'paid', 'overdue', 'cancelled')),
        reference_id TEXT,
        notes TEXT,
        paid_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    console.log('✅ Tabla invoices creada');

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
      CREATE INDEX IF NOT EXISTS idx_invoices_organization ON invoices(organization_id);
      CREATE INDEX IF NOT EXISTS idx_invoices_billing_model ON invoices(billing_model);
      CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
      CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);
      CREATE INDEX IF NOT EXISTS idx_invoices_reference ON invoices(reference_id);
    `);
    console.log('✅ Índices de invoices creados');

    await client.query('ALTER TABLE invoices ENABLE ROW LEVEL SECURITY');
    await createPolicyIfNotExists(
      'invoices',
      'service_role_all',
      `
      CREATE POLICY "service_role_all" ON invoices
        FOR ALL TO service_role USING (true) WITH CHECK (true);
    `
    );
    await createPolicyIfNotExists(
      'invoices',
      'users_read_own',
      `
      CREATE POLICY "users_read_own" ON invoices
        FOR SELECT TO authenticated USING (auth.uid() = customer_id);
    `
    );
    await createPolicyIfNotExists(
      'invoices',
      'admins_read_all',
      `
      CREATE POLICY "admins_read_all" ON invoices
        FOR SELECT TO authenticated USING (
          EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'admin')
        );
    `
    );
    console.log('✅ RLS y políticas de invoices creadas');

    // Create update triggers
    console.log('\n🔨 Creando triggers de updated_at...');

    await client.query(`
      CREATE OR REPLACE FUNCTION update_performance_contracts_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await client.query(`
      DROP TRIGGER IF EXISTS performance_contracts_updated_at_trigger ON performance_based_contracts;
      CREATE TRIGGER performance_contracts_updated_at_trigger
        BEFORE UPDATE ON performance_based_contracts
        FOR EACH ROW EXECUTE FUNCTION update_performance_contracts_updated_at();
    `);

    await client.query(`
      CREATE OR REPLACE FUNCTION update_esg_certifications_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await client.query(`
      DROP TRIGGER IF EXISTS esg_certifications_updated_at_trigger ON esg_certifications;
      CREATE TRIGGER esg_certifications_updated_at_trigger
        BEFORE UPDATE ON esg_certifications
        FOR EACH ROW EXECUTE FUNCTION update_esg_certifications_updated_at();
    `);

    await client.query(`
      CREATE OR REPLACE FUNCTION update_data_analytics_subscriptions_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await client.query(`
      DROP TRIGGER IF EXISTS data_analytics_subscriptions_updated_at_trigger ON data_analytics_subscriptions;
      CREATE TRIGGER data_analytics_subscriptions_updated_at_trigger
        BEFORE UPDATE ON data_analytics_subscriptions
        FOR EACH ROW EXECUTE FUNCTION update_data_analytics_subscriptions_updated_at();
    `);

    await client.query(`
      CREATE OR REPLACE FUNCTION update_consulting_projects_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await client.query(`
      DROP TRIGGER IF EXISTS consulting_projects_updated_at_trigger ON consulting_projects;
      CREATE TRIGGER consulting_projects_updated_at_trigger
        BEFORE UPDATE ON consulting_projects
        FOR EACH ROW EXECUTE FUNCTION update_consulting_projects_updated_at();
    `);

    await client.query(`
      CREATE OR REPLACE FUNCTION update_invoices_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await client.query(`
      DROP TRIGGER IF EXISTS invoices_updated_at_trigger ON invoices;
      CREATE TRIGGER invoices_updated_at_trigger
        BEFORE UPDATE ON invoices
        FOR EACH ROW EXECUTE FUNCTION update_invoices_updated_at();
    `);
    console.log('✅ Triggers de updated_at creados');

    // Verification
    console.log('\n✅ Verificando tablas creadas...');
    const tablesResult = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name IN (
        'user_roles',
        'performance_based_contracts',
        'performance_measurements',
        'esg_certifications',
        'data_analytics_subscriptions',
        'consulting_projects',
        'invoices'
      )
      ORDER BY table_name;
    `);

    console.log('\n📊 Tablas creadas/verificadas:');
    tablesResult.rows.forEach((row) => {
      console.log(`  ✅ ${row.table_name}`);
    });

    console.log('\n🎉 ¡Migraciones completadas exitosamente!');
    console.log(`📈 Total de tablas: ${tablesResult.rows.length}`);
  } catch (error) {
    console.error('\n❌ Error durante la migración:', error.message);
    console.error('Detalle:', error);
    process.exit(1);
  } finally {
    await client.end();
    console.log('\n🔌 Conexión cerrada');
  }
}

executeMigration();
