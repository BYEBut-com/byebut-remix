// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

import { Client } from 'pg';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const dbPassword = process.env.SUPABASE_DB_PASSWORD;
if (!dbPassword) {
  console.error('SUPABASE_DB_PASSWORD no está seteada. Abortando.');
  process.exit(1);
}

const clientConfig = {
  host: 'aws-0-sa-east-1.pooler.supabase.com',
  port: 5432,
  user: 'postgres.bcnlkieshcjseyyqnrwx',
  password: dbPassword,
  database: 'postgres',
  ssl: {
    rejectUnauthorized: false,
  },
};

const sqlScript = `
-- 1. SMART TV ECOSYSTEM
CREATE TABLE IF NOT EXISTS public.smart_tv_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    device_name TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT 'Generic',
    model TEXT,
    os_type TEXT NOT NULL DEFAULT 'WebPWA',
    ip_address TEXT,
    mac_address TEXT,
    pairing_code TEXT,
    is_paired BOOLEAN DEFAULT false,
    status TEXT NOT NULL DEFAULT 'online',
    daily_limit_minutes INTEGER NOT NULL DEFAULT 90,
    bedtime_start TEXT NOT NULL DEFAULT '21:00',
    bedtime_end TEXT NOT NULL DEFAULT '07:00',
    pin_hash TEXT,
    cloud_adapter_type TEXT,
    cloud_device_id TEXT,
    cloud_access_token TEXT,
    last_heartbeat TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.smart_tv_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    smart_tv_id UUID NOT NULL REFERENCES public.smart_tv_devices(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_time TIMESTAMPTZ,
    duration_minutes NUMERIC(10, 2) NOT NULL DEFAULT 0,
    app_name TEXT DEFAULT 'TV Screen',
    co2_grams_avoided NUMERIC(10, 2) NOT NULL DEFAULT 0,
    mode TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.smart_tv_commands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    smart_tv_id UUID NOT NULL REFERENCES public.smart_tv_devices(id) ON DELETE CASCADE,
    command TEXT NOT NULL,
    payload JSONB DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT now(),
    executed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_smart_tv_devices_user_id ON public.smart_tv_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_smart_tv_devices_org_id ON public.smart_tv_devices(organization_id);
CREATE INDEX IF NOT EXISTS idx_smart_tv_devices_pairing ON public.smart_tv_devices(pairing_code) WHERE is_paired = false;
CREATE INDEX IF NOT EXISTS idx_smart_tv_sessions_tv_id ON public.smart_tv_sessions(smart_tv_id);
CREATE INDEX IF NOT EXISTS idx_smart_tv_sessions_created ON public.smart_tv_sessions(created_at);
CREATE INDEX IF NOT EXISTS idx_smart_tv_commands_tv_status ON public.smart_tv_commands(smart_tv_id, status);

ALTER TABLE public.smart_tv_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_tv_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_tv_commands ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    DROP POLICY IF EXISTS "Users can view and manage their own smart TVs" ON public.smart_tv_devices;
    CREATE POLICY "Users can view and manage their own smart TVs"
        ON public.smart_tv_devices FOR ALL TO authenticated
        USING (auth.uid() = user_id)
        WITH CHECK (auth.uid() = user_id);

    DROP POLICY IF EXISTS "Users can view smart TV sessions for their devices" ON public.smart_tv_sessions;
    CREATE POLICY "Users can view smart TV sessions for their devices"
        ON public.smart_tv_sessions FOR ALL TO authenticated
        USING (EXISTS (SELECT 1 FROM public.smart_tv_devices d WHERE d.id = smart_tv_sessions.smart_tv_id AND d.user_id = auth.uid()));

    DROP POLICY IF EXISTS "Users can dispatch commands to their smart TVs" ON public.smart_tv_commands;
    CREATE POLICY "Users can dispatch commands to their smart TVs"
        ON public.smart_tv_commands FOR ALL TO authenticated
        USING (EXISTS (SELECT 1 FROM public.smart_tv_devices d WHERE d.id = smart_tv_commands.smart_tv_id AND d.user_id = auth.uid()))
        WITH CHECK (EXISTS (SELECT 1 FROM public.smart_tv_devices d WHERE d.id = smart_tv_commands.smart_tv_id AND d.user_id = auth.uid()));
END $$;


-- 2. CARBON ENGINE & ESG SCORING TABLES
CREATE TABLE IF NOT EXISTS public.carbon_metrics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    device_id TEXT NOT NULL,
    user_id TEXT,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    screen_time_reduction_kwh DECIMAL(10, 4) DEFAULT 0,
    battery_optimization_kwh DECIMAL(10, 4) DEFAULT 0,
    network_efficiency_kwh DECIMAL(10, 4) DEFAULT 0,
    total_energy_saved_kwh DECIMAL(10, 4) DEFAULT 0,
    co2_saved_grams DECIMAL(10, 2) DEFAULT 0,
    co2_equivalent_tonnes DECIMAL(10, 6) DEFAULT 0,
    device_lifetime_extended_days INTEGER DEFAULT 0,
    e_waste_reduced_kg DECIMAL(10, 4) DEFAULT 0,
    productivity_hours_saved DECIMAL(10, 2) DEFAULT 0,
    productivity_value_usd DECIMAL(10, 2) DEFAULT 0,
    metadata JSONB DEFAULT '{}',
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.carbon_credits (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    credit_id TEXT UNIQUE NOT NULL,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    co2_grams DECIMAL(10, 2) NOT NULL,
    co2_tonnes DECIMAL(10, 6) NOT NULL,
    energy_saved_kwh DECIMAL(10, 4) NOT NULL,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'used', 'expired', 'revoked')),
    issued_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    certification_id TEXT,
    certification_level TEXT DEFAULT 'bronze' CHECK (certification_level IN ('bronze', 'silver', 'gold', 'platinum')),
    verification_data JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.carbon_credit_transactions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    transaction_id TEXT UNIQUE NOT NULL,
    from_credit_id TEXT,
    to_credit_id TEXT,
    from_organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    to_organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('issued', 'transferred', 'used', 'expired', 'revoked')),
    co2_grams DECIMAL(10, 2) NOT NULL,
    co2_tonnes DECIMAL(10, 6) NOT NULL,
    transaction_date TIMESTAMPTZ DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_carbon_metrics_device_id ON public.carbon_metrics(device_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_user_id ON public.carbon_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_org_id ON public.carbon_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_org_id ON public.carbon_credits(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_status ON public.carbon_credits(status);

ALTER TABLE public.carbon_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carbon_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carbon_credit_transactions ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    DROP POLICY IF EXISTS "Users can view their own carbon metrics" ON public.carbon_metrics;
    CREATE POLICY "Users can view their own carbon metrics"
        ON public.carbon_metrics FOR SELECT TO authenticated
        USING (auth.uid()::text = user_id);

    DROP POLICY IF EXISTS "Users can view their own carbon credits" ON public.carbon_credits;
    CREATE POLICY "Users can view their own carbon credits"
        ON public.carbon_credits FOR SELECT TO authenticated
        USING (auth.uid() IN (SELECT owner_user_id FROM public.organizations WHERE id = organization_id));
END $$;


-- 3. CARBON NFTS (MINERS) & MARKETPLACE
CREATE TABLE IF NOT EXISTS public.carbon_nfts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    token_id TEXT UNIQUE NOT NULL,
    owner_id TEXT NOT NULL,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    rarity TEXT NOT NULL CHECK (rarity IN ('Starter', 'Standard', 'Premium', 'Genesis')),
    certification_level TEXT NOT NULL CHECK (certification_level IN ('Basic', 'Silver', 'Gold', 'Platinum')),
    co2_kg DECIMAL(12, 4) NOT NULL DEFAULT 0,
    energy_saved_kwh DECIMAL(12, 4) NOT NULL DEFAULT 0,
    hours_disconnected DECIMAL(12, 2) NOT NULL DEFAULT 0,
    daily_yield_kg DECIMAL(12, 6) NOT NULL DEFAULT 0,
    daily_yield_usd DECIMAL(12, 6) NOT NULL DEFAULT 0,
    estimated_roi INTEGER NOT NULL DEFAULT 0,
    purchase_price_usd DECIMAL(12, 2) NOT NULL DEFAULT 0,
    current_value_usd DECIMAL(12, 2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'listed', 'retired', 'staked')),
    is_retired BOOLEAN NOT NULL DEFAULT FALSE,
    token_uri TEXT NOT NULL,
    image_url TEXT,
    blockchain_tx_hash TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    retired_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.carbon_nft_listings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    token_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    creator_id TEXT,
    price_usd DECIMAL(12, 2) NOT NULL,
    price_wei TEXT,
    listing_type TEXT NOT NULL DEFAULT 'direct' CHECK (listing_type IN ('direct', 'auction')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    auction_end_time TIMESTAMPTZ,
    highest_bidder_id TEXT,
    highest_bid_usd DECIMAL(12, 2),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    sold_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.carbon_nft_yield_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_id TEXT NOT NULL,
    yield_co2_kg DECIMAL(12, 6) NOT NULL,
    yield_usd DECIMAL(12, 6) NOT NULL,
    claimed_at TIMESTAMPTZ DEFAULT NOW(),
    tx_hash TEXT
);

CREATE TABLE IF NOT EXISTS public.carbon_nft_certificates (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    certificate_id TEXT UNIQUE NOT NULL,
    token_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    co2_offset_kg DECIMAL(12, 4) NOT NULL,
    energy_saved_kwh DECIMAL(12, 4) NOT NULL,
    issued_at TIMESTAMPTZ DEFAULT NOW(),
    pdf_url TEXT,
    certificate_hash TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_carbon_nfts_owner ON public.carbon_nfts(owner_id);
CREATE INDEX IF NOT EXISTS idx_carbon_nfts_status ON public.carbon_nfts(status);
CREATE INDEX IF NOT EXISTS idx_nft_listings_active ON public.carbon_nft_listings(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_yield_logs_user ON public.carbon_nft_yield_logs(user_id);

ALTER TABLE public.carbon_nfts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carbon_nft_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carbon_nft_yield_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carbon_nft_certificates ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    DROP POLICY IF EXISTS "Users can view all listed or active NFTs" ON public.carbon_nfts;
    CREATE POLICY "Users can view all listed or active NFTs"
        ON public.carbon_nfts FOR SELECT TO authenticated, anon
        USING (status IN ('active', 'listed') OR auth.uid()::text = owner_id);

    DROP POLICY IF EXISTS "Users can view active marketplace listings" ON public.carbon_nft_listings;
    CREATE POLICY "Users can view active marketplace listings"
        ON public.carbon_nft_listings FOR SELECT TO authenticated, anon
        USING (is_active = TRUE OR auth.uid()::text = seller_id);

    DROP POLICY IF EXISTS "Users can view their yield logs" ON public.carbon_nft_yield_logs;
    CREATE POLICY "Users can view their yield logs"
        ON public.carbon_nft_yield_logs FOR SELECT TO authenticated
        USING (auth.uid()::text = user_id);

    DROP POLICY IF EXISTS "Users can view their ESG certificates" ON public.carbon_nft_certificates;
    CREATE POLICY "Users can view their ESG certificates"
        ON public.carbon_nft_certificates FOR SELECT TO authenticated, anon
        USING (TRUE);
END $$;


-- 4. ESG REPORTS & ENTERPRISE NFT ASSIGNMENTS
CREATE TABLE IF NOT EXISTS public.esg_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    period_start TIMESTAMPTZ,
    period_end TIMESTAMPTZ,
    period_label TEXT,
    report_type TEXT NOT NULL DEFAULT 'monthly',
    co2_kg NUMERIC(12, 4) NOT NULL DEFAULT 0,
    energy_kwh NUMERIC(12, 4) NOT NULL DEFAULT 0,
    miners_count INTEGER NOT NULL DEFAULT 0,
    yield_usd NUMERIC(12, 4) NOT NULL DEFAULT 0,
    report_hash TEXT,
    verification_url TEXT,
    pdf_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Asegurar columnas si la tabla ya existía previamente
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS period_label TEXT;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS report_type TEXT NOT NULL DEFAULT 'monthly';
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS co2_kg NUMERIC(12, 4) NOT NULL DEFAULT 0;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS energy_kwh NUMERIC(12, 4) NOT NULL DEFAULT 0;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS miners_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS yield_usd NUMERIC(12, 4) NOT NULL DEFAULT 0;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS report_hash TEXT;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS verification_url TEXT;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS pdf_url TEXT;
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.esg_reports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.enterprise_nft_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    employee_name TEXT NOT NULL,
    employee_email TEXT,
    wallet_address TEXT NOT NULL,
    token_id TEXT NOT NULL,
    co2_grams NUMERIC(12, 2) NOT NULL DEFAULT 0,
    minted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_esg_reports_org_id ON public.esg_reports(org_id);
CREATE INDEX IF NOT EXISTS idx_enterprise_nft_org_id ON public.enterprise_nft_assignments(org_id);

ALTER TABLE public.esg_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_nft_assignments ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    DROP POLICY IF EXISTS "esg_reports_owner_select" ON public.esg_reports;
    CREATE POLICY "esg_reports_owner_select" ON public.esg_reports
        FOR SELECT USING (auth.uid() = user_id OR auth.uid() IN (SELECT owner_user_id FROM public.organizations WHERE id = org_id));

    DROP POLICY IF EXISTS "enterprise_nft_org_select" ON public.enterprise_nft_assignments;
    CREATE POLICY "enterprise_nft_org_select" ON public.enterprise_nft_assignments
        FOR SELECT USING (auth.uid() IN (SELECT owner_user_id FROM public.organizations WHERE id = org_id));
END $$;
`;

async function run() {
  const client = new Client(clientConfig);

  console.log('🔄 Conectando a Supabase PostgreSQL...');
  await client.connect();
  console.log('✅ Conexión establecida con éxito.');

  console.log('🚀 Ejecutando script de migración...');
  await client.query(sqlScript);
  console.log('🎉 Migraciones ejecutadas con éxito.');

  console.log('🔍 Verificando tablas creadas...');
  const res = await client.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_name IN (
        'smart_tv_devices',
        'smart_tv_sessions',
        'smart_tv_commands',
        'carbon_metrics',
        'carbon_credits',
        'carbon_credit_transactions',
        'carbon_nfts',
        'carbon_nft_listings',
        'carbon_nft_yield_logs',
        'carbon_nft_certificates',
        'esg_reports',
        'enterprise_nft_assignments'
      )
    ORDER BY table_name;
  `);

  console.log('\n📊 TABLAS VERIFICADAS EN SUPABASE:');
  res.rows.forEach((r) => console.log(` - ✅ ${r.table_name}`));

  await client.end();
}

run().catch((err) => {
  console.error('❌ Error aplicando migraciones:', err);
  process.exit(1);
});
