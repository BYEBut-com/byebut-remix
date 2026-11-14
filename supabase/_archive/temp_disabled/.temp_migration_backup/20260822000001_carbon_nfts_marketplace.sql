-- ==============================================================================
-- Carbon NFT Marketplace Schema & Migrations
-- Migration: 20260822000001_carbon_nfts_marketplace.sql
-- Description: Creates tables for Carbon NFT Miners, Marketplace Listings,
--              Yield Distributions, and ESG Retirement Certificates.
-- ==============================================================================

-- 1. CARBON NFTS (MINERS)
CREATE TABLE IF NOT EXISTS carbon_nfts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    token_id TEXT UNIQUE NOT NULL,
    owner_id TEXT NOT NULL,
    organization_id TEXT NOT NULL,
    name TEXT NOT NULL,
    rarity TEXT NOT NULL CHECK (rarity IN ('Starter', 'Standard', 'Premium', 'Genesis')),
    certification_level TEXT NOT NULL CHECK (certification_level IN ('Basic', 'Silver', 'Gold', 'Platinum')),
    
    -- Metrics
    co2_kg DECIMAL(12, 4) NOT NULL DEFAULT 0,
    energy_saved_kwh DECIMAL(12, 4) NOT NULL DEFAULT 0,
    hours_disconnected DECIMAL(12, 2) NOT NULL DEFAULT 0,
    
    -- Financials & Yield
    daily_yield_kg DECIMAL(12, 6) NOT NULL DEFAULT 0,
    daily_yield_usd DECIMAL(12, 6) NOT NULL DEFAULT 0,
    estimated_roi INTEGER NOT NULL DEFAULT 0,
    purchase_price_usd DECIMAL(12, 2) NOT NULL DEFAULT 0,
    current_value_usd DECIMAL(12, 2) NOT NULL DEFAULT 0,
    
    -- Status & Blockchain
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'listed', 'retired', 'staked')),
    is_retired BOOLEAN NOT NULL DEFAULT FALSE,
    token_uri TEXT NOT NULL,
    image_url TEXT,
    blockchain_tx_hash TEXT,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    retired_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT fk_carbon_nfts_user FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_carbon_nfts_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_carbon_nfts_owner ON carbon_nfts(owner_id);
CREATE INDEX IF NOT EXISTS idx_carbon_nfts_org ON carbon_nfts(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_nfts_status ON carbon_nfts(status);
CREATE INDEX IF NOT EXISTS idx_carbon_nfts_rarity ON carbon_nfts(rarity);

-- 2. MARKETPLACE LISTINGS
CREATE TABLE IF NOT EXISTS carbon_nft_listings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    token_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    creator_id TEXT NOT NULL,
    price_usd DECIMAL(12, 2) NOT NULL,
    price_wei TEXT,
    listing_type TEXT NOT NULL DEFAULT 'direct' CHECK (listing_type IN ('direct', 'auction')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    
    -- Auction fields
    auction_end_time TIMESTAMP WITH TIME ZONE,
    highest_bidder_id TEXT,
    highest_bid_usd DECIMAL(12, 2),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    sold_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT fk_nft_listings_token FOREIGN KEY (token_id) REFERENCES carbon_nfts(token_id) ON DELETE CASCADE,
    CONSTRAINT fk_nft_listings_seller FOREIGN KEY (seller_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_nft_listings_active ON carbon_nft_listings(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_nft_listings_type ON carbon_nft_listings(listing_type);

-- 3. YIELD DISTRIBUTION LOGS
CREATE TABLE IF NOT EXISTS carbon_nft_yield_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_id TEXT NOT NULL,
    yield_co2_kg DECIMAL(12, 6) NOT NULL,
    yield_usd DECIMAL(12, 6) NOT NULL,
    claimed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    tx_hash TEXT,
    
    CONSTRAINT fk_yield_logs_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_yield_logs_user ON carbon_nft_yield_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_yield_logs_token ON carbon_nft_yield_logs(token_id);

-- 4. ESG RETIREMENT CERTIFICATES
CREATE TABLE IF NOT EXISTS carbon_nft_certificates (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    certificate_id TEXT UNIQUE NOT NULL,
    token_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    organization_id TEXT NOT NULL,
    co2_offset_kg DECIMAL(12, 4) NOT NULL,
    verification_url TEXT NOT NULL,
    issued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_nft_cert_user ON carbon_nft_certificates(user_id);
CREATE INDEX IF NOT EXISTS idx_nft_cert_org ON carbon_nft_certificates(organization_id);

-- 5. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE carbon_nfts ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_nft_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_nft_yield_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_nft_certificates ENABLE ROW LEVEL SECURITY;

-- Read policies
CREATE POLICY "Public read active listings" ON carbon_nft_listings FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Users can view their own NFTs" ON carbon_nfts FOR SELECT USING (auth.uid()::text = owner_id);
CREATE POLICY "Users can view public listed NFTs" ON carbon_nfts FOR SELECT USING (status = 'listed');
CREATE POLICY "Users can view their yield logs" ON carbon_nft_yield_logs FOR SELECT USING (auth.uid()::text = user_id);
CREATE POLICY "Users can view their certificates" ON carbon_nft_certificates FOR SELECT USING (auth.uid()::text = user_id);
