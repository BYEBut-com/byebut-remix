-- Ad Network Tables
-- Campañas publicitarias, creativos e impresiones verificadas
-- Fecha: 2026-12-04

-- Tabla de campañas publicitarias
CREATE TABLE IF NOT EXISTS ad_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    budget_usd DECIMAL(10, 2) NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending_approval', 'live', 'paused', 'ended')),
    targeting_config JSONB,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de creativos publicitarios
CREATE TABLE IF NOT EXISTS ad_creatives (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('image', 'video')),
    media_url TEXT NOT NULL,
    cta_url TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de impresiones publicitarias (proof-of-play)
CREATE TABLE IF NOT EXISTS ad_impressions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
    creative_id UUID NOT NULL REFERENCES ad_creatives(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES devices_unified(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ NOT NULL,
    watch_time_seconds INTEGER NOT NULL,
    watts_consumed DECIMAL(10, 2),
    co2_grams DECIMAL(10, 2),
    dedup_key TEXT NOT NULL UNIQUE,
    session_hash TEXT NOT NULL,
    blockchain_tx_hash TEXT,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_org ON ad_campaigns(org_id);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_status ON ad_campaigns(status);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_dates ON ad_campaigns(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_campaign ON ad_creatives(campaign_id);
CREATE INDEX IF NOT EXISTS idx_ad_impressions_campaign ON ad_impressions(campaign_id);
CREATE INDEX IF NOT EXISTS idx_ad_impressions_device ON ad_impressions(device_id);
CREATE INDEX IF NOT EXISTS idx_ad_impressions_dedup ON ad_impressions(dedup_key);
CREATE INDEX IF NOT EXISTS idx_ad_impressions_dates ON ad_impressions(started_at, ended_at);

-- RLS (Row Level Security)
ALTER TABLE ad_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_creatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_impressions ENABLE ROW LEVEL SECURITY;

-- Políticas RLS: usando schema correcto de organization_members
CREATE POLICY "Org members can read campaigns" ON ad_campaigns
    FOR SELECT TO authenticated USING (org_id IN (
        SELECT org_id FROM public.organization_members
        WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
    ));

CREATE POLICY "Org members can insert campaigns" ON ad_campaigns
    FOR INSERT TO authenticated WITH CHECK (org_id IN (
        SELECT org_id FROM public.organization_members
        WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
        AND (role = 'owner' OR role = 'admin')
    ));

CREATE POLICY "Org members can update campaigns" ON ad_campaigns
    FOR UPDATE TO authenticated
    USING (org_id IN (
        SELECT org_id FROM public.organization_members
        WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
        AND (role = 'owner' OR role = 'admin')
    ))
    WITH CHECK (org_id IN (
        SELECT org_id FROM public.organization_members
        WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
        AND (role = 'owner' OR role = 'admin')
    ));

CREATE POLICY "Org members can read creatives" ON ad_creatives
    FOR SELECT TO authenticated USING (campaign_id IN (
        SELECT id FROM ad_campaigns WHERE org_id IN (
            SELECT org_id FROM public.organization_members
            WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
        )
    ));

CREATE POLICY "Org members can insert creatives" ON ad_creatives
    FOR INSERT TO authenticated WITH CHECK (campaign_id IN (
        SELECT id FROM ad_campaigns WHERE org_id IN (
            SELECT org_id FROM public.organization_members
            WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
            AND (role = 'owner' OR role = 'admin')
        )
    ));

CREATE POLICY "Org members can read impressions" ON ad_impressions
    FOR SELECT TO authenticated USING (campaign_id IN (
        SELECT id FROM ad_campaigns WHERE org_id IN (
            SELECT org_id FROM public.organization_members
            WHERE user_id = (SELECT auth.uid()) AND accepted_at IS NOT NULL
        )
    ));

-- Las impresiones se insertan via device-agent (no RLS para escritura de device-agent)
CREATE POLICY "Device agent can insert impressions" ON ad_impressions
    FOR INSERT TO authenticated WITH CHECK (true);

-- Función para atestar impresión en blockchain
CREATE OR REPLACE FUNCTION attest_ad_impression(impression_id UUID)
RETURNS TEXT AS $$
DECLARE
    tx_hash TEXT;
BEGIN
    -- Calcular hash de la impresión
    SELECT encode(
        digest(
            id::text || campaign_id::text || creative_id::text || 
            device_id::text || started_at::text || ended_at::text ||
            watch_time_seconds::text || watts_consumed::text || co2_grams::text
        ),
        'hex'
    ) INTO tx_hash
    FROM ad_impressions
    WHERE id = impression_id;
    
    -- Actualizar con el hash (en producción esto llama a la blockchain L1)
    UPDATE ad_impressions
    SET blockchain_tx_hash = tx_hash,
        verified_at = NOW()
    WHERE id = impression_id;
    
    RETURN tx_hash;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
