-- Sustainability Excellence Tables
-- Innovation: Advanced ESG, Deep Environmental Gamification, Carbon Credit Marketplace,
-- Impact Tokenization, Certifier Partnerships, Automated Regulatory Reporting

-- Eco-Hero Gamification System
CREATE TABLE IF NOT EXISTS eco_hero_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    eco_hero_level INTEGER DEFAULT 0,
    total_xp NUMERIC DEFAULT 0.0,
    xp_to_next_level NUMERIC DEFAULT 1000.0,
    streak_days INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id)
);

-- Eco Badges
CREATE TABLE IF NOT EXISTS eco_badges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    badge_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    icon_url TEXT,
    rarity TEXT NOT NULL CHECK (rarity IN ('Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic')),
    tier TEXT NOT NULL CHECK (tier IN ('Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Earned Badges
CREATE TABLE IF NOT EXISTS user_badges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    badge_id UUID NOT NULL REFERENCES eco_badges(id) ON DELETE CASCADE,
    earned_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, badge_id)
);

-- Eco Achievements
CREATE TABLE IF NOT EXISTS eco_achievements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    achievement_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    criteria TEXT,
    reward_xp NUMERIC DEFAULT 0.0,
    impact_kg_co2 NUMERIC DEFAULT 0.0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Achievements
CREATE TABLE IF NOT EXISTS user_achievements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    achievement_id UUID NOT NULL REFERENCES eco_achievements(id) ON DELETE CASCADE,
    achieved_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, achievement_id)
);

-- Eco Challenges
CREATE TABLE IF NOT EXISTS eco_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challenge_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    target_co2_kg NUMERIC NOT NULL,
    deadline TIMESTAMPTZ NOT NULL,
    reward_xp NUMERIC DEFAULT 0.0,
    reward_credits NUMERIC DEFAULT 0.0,
    status TEXT NOT NULL DEFAULT 'NotStarted' CHECK (status IN ('NotStarted', 'InProgress', 'Completed', 'Expired')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Challenge Progress
CREATE TABLE IF NOT EXISTS user_challenge_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    challenge_id UUID NOT NULL REFERENCES eco_challenges(id) ON DELETE CASCADE,
    current_progress_kg NUMERIC DEFAULT 0.0,
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, challenge_id)
);

-- Carbon Credit Marketplace Listings
CREATE TABLE IF NOT EXISTS carbon_credit_listings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id TEXT NOT NULL UNIQUE,
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    amount_kg NUMERIC NOT NULL,
    price_per_kg_usd NUMERIC NOT NULL,
    total_price_usd NUMERIC NOT NULL,
    vintage_year INTEGER NOT NULL,
    certification TEXT NOT NULL,
    quality_rating TEXT NOT NULL CHECK (quality_rating IN ('TripleA', 'DoubleA', 'SingleA', 'TripleB', 'DoubleB', 'SingleB', 'Speculative')),
    seller_reputation NUMERIC DEFAULT 0.0,
    listing_date TIMESTAMPTZ DEFAULT NOW(),
    expiry_date TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Sold', 'Expired', 'Cancelled'))
);

-- Carbon Credit Transactions
CREATE TABLE IF NOT EXISTS carbon_credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id TEXT NOT NULL UNIQUE,
    buyer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    amount_kg NUMERIC NOT NULL,
    price_per_kg_usd NUMERIC NOT NULL,
    total_usd NUMERIC NOT NULL,
    executed_at TIMESTAMPTZ DEFAULT NOW(),
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('Buy', 'Sell', 'Mint', 'Burn', 'Transfer')),
    blockchain_tx_hash TEXT
);

-- Impact Tokens
CREATE TABLE IF NOT EXISTS impact_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_id TEXT NOT NULL UNIQUE,
    token_type TEXT NOT NULL CHECK (token_type IN ('CarbonCreditToken', 'EsgNft', 'ReputationToken', 'GovernanceToken')),
    backing_co2_kg NUMERIC NOT NULL,
    minted_at TIMESTAMPTZ DEFAULT NOW(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    blockchain_address TEXT NOT NULL,
    current_value_usd NUMERIC NOT NULL,
    staking_apy NUMERIC DEFAULT 0.0,
    is_staked BOOLEAN DEFAULT FALSE,
    staking_rewards NUMERIC DEFAULT 0.0
);

-- ESG NFTs
CREATE TABLE IF NOT EXISTS esg_nfts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nft_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    esg_score NUMERIC NOT NULL,
    co2_impact_kg NUMERIC NOT NULL,
    metadata JSONB,
    collection TEXT,
    creator UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    minted_at TIMESTAMPTZ DEFAULT NOW(),
    current_owner UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

-- NFT Sale History
CREATE TABLE IF NOT EXISTS nft_sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nft_id UUID NOT NULL REFERENCES esg_nfts(id) ON DELETE CASCADE,
    from_user UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    to_user UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    price_usd NUMERIC NOT NULL,
    sold_at TIMESTAMPTZ DEFAULT NOW()
);

-- Certifier Partnerships
CREATE TABLE IF NOT EXISTS certifier_partnerships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partnership_id TEXT NOT NULL UNIQUE,
    certifier_name TEXT NOT NULL,
    certification_standards TEXT[] NOT NULL,
    partnership_tier TEXT NOT NULL CHECK (partnership_tier IN ('Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond')),
    verification_capacity_kg_per_month NUMERIC NOT NULL,
    verification_fee_percent NUMERIC NOT NULL,
    reputation_score NUMERIC DEFAULT 0.0,
    verified_credits_count INTEGER DEFAULT 0,
    partnership_start TIMESTAMPTZ DEFAULT NOW(),
    partnership_status TEXT NOT NULL DEFAULT 'Active' CHECK (partnership_status IN ('Active', 'Pending', 'Suspended', 'Terminated'))
);

-- Credit Verifications
CREATE TABLE IF NOT EXISTS credit_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    verification_id TEXT NOT NULL UNIQUE,
    credit_id TEXT NOT NULL,
    certifier_id UUID NOT NULL REFERENCES certifier_partnerships(id) ON DELETE CASCADE,
    verification_status TEXT NOT NULL DEFAULT 'Pending' CHECK (verification_status IN ('Pending', 'InProgress', 'Approved', 'Rejected', 'RequiresDocumentation')),
    verified_at TIMESTAMPTZ,
    verification_notes TEXT,
    confidence_score NUMERIC DEFAULT 0.0,
    blockchain_proof TEXT
);

-- Regulatory Reports
CREATE TABLE IF NOT EXISTS regulatory_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id TEXT NOT NULL UNIQUE,
    organization_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    report_type TEXT NOT NULL CHECK (report_type IN ('GRI', 'SASB', 'TCFD', 'CSRD', 'GHGProtocol')),
    start_date TIMESTAMPTZ NOT NULL,
    end_date TIMESTAMPTZ NOT NULL,
    period_type TEXT NOT NULL CHECK (period_type IN ('Annual', 'Quarterly', 'Monthly', 'Custom')),
    scope_1_emissions NUMERIC DEFAULT 0.0,
    scope_2_emissions NUMERIC DEFAULT 0.0,
    scope_3_emissions NUMERIC DEFAULT 0.0,
    total_footprint_kg NUMERIC DEFAULT 0.0,
    carbon_credits_held NUMERIC DEFAULT 0.0,
    carbon_credits_issued NUMERIC DEFAULT 0.0,
    esg_score NUMERIC DEFAULT 0.0,
    compliance_status TEXT NOT NULL CHECK (compliance_status IN ('Compliant', 'PartiallyCompliant', 'NonCompliant', 'UnderReview')),
    generated_at TIMESTAMPTZ DEFAULT NOW(),
    report_hash TEXT NOT NULL,
    signature TEXT NOT NULL,
    blockchain_certificate TEXT
);

-- ESG Scope Classifications
CREATE TABLE IF NOT EXISTS esg_scope_classifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    region TEXT NOT NULL,
    scope_1_direct_emissions NUMERIC DEFAULT 0.0,
    scope_2_indirect_emissions NUMERIC DEFAULT 0.0,
    scope_3_other_indirect NUMERIC DEFAULT 0.0,
    total_footprint_kg NUMERIC DEFAULT 0.0,
    verification_date TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, region, verification_date)
);

-- RLS Policies
ALTER TABLE eco_hero_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own profile" ON eco_hero_profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON eco_hero_profiles FOR UPDATE USING (auth.uid() = user_id);

ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own badges" ON user_badges FOR SELECT USING (auth.uid() = user_id);

ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own achievements" ON user_achievements FOR SELECT USING (auth.uid() = user_id);

ALTER TABLE user_challenge_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own challenge progress" ON user_challenge_progress FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update own challenge progress" ON user_challenge_progress FOR UPDATE USING (auth.uid() = user_id);

ALTER TABLE carbon_credit_listings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "All users can view listings" ON carbon_credit_listings FOR SELECT USING (true);
CREATE POLICY "Users can create own listings" ON carbon_credit_listings FOR INSERT WITH CHECK (auth.uid() = seller_id);
CREATE POLICY "Users can update own listings" ON carbon_credit_listings FOR UPDATE USING (auth.uid() = seller_id);

ALTER TABLE carbon_credit_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own transactions" ON carbon_credit_transactions FOR SELECT USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

ALTER TABLE impact_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own tokens" ON impact_tokens FOR SELECT USING (auth.uid() = owner_id);
CREATE POLICY "Users can update own tokens" ON impact_tokens FOR UPDATE USING (auth.uid() = owner_id);

ALTER TABLE esg_nfts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "All users can view NFTs" ON esg_nfts FOR SELECT USING (true);
CREATE POLICY "Users can create own NFTs" ON esg_nfts FOR INSERT WITH CHECK (auth.uid() = creator);
CREATE POLICY "Users can transfer own NFTs" ON esg_nfts FOR UPDATE USING (auth.uid() = current_owner);

ALTER TABLE regulatory_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own reports" ON regulatory_reports FOR SELECT USING (auth.uid() = organization_id);

ALTER TABLE esg_scope_classifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own classifications" ON esg_scope_classifications FOR SELECT USING (auth.uid() = user_id);

-- Indexes for performance
CREATE INDEX idx_user_badges_user_id ON user_badges(user_id);
CREATE INDEX idx_user_achievements_user_id ON user_achievements(user_id);
CREATE INDEX idx_user_challenge_progress_user_id ON user_challenge_progress(user_id);
CREATE INDEX idx_carbon_credit_listings_seller ON carbon_credit_listings(seller_id);
CREATE INDEX idx_carbon_credit_transactions_buyer ON carbon_credit_transactions(buyer_id);
CREATE INDEX idx_carbon_credit_transactions_seller ON carbon_credit_transactions(seller_id);
CREATE INDEX idx_impact_tokens_owner ON impact_tokens(owner_id);
CREATE INDEX idx_esg_nfts_creator ON esg_nfts(creator);
CREATE INDEX idx_esg_nfts_current_owner ON esg_nfts(current_owner);
CREATE INDEX idx_regulatory_reports_organization ON regulatory_reports(organization_id);
CREATE INDEX idx_esg_scope_classifications_user ON esg_scope_classifications(user_id);
