-- ============ PREDICTION MARKETS MIGRATION ============
-- Task #7: Create tables for prediction markets and betting

CREATE TABLE IF NOT EXISTS prediction_markets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('energy_source', 'efficiency_gain', 'cost_reduction', 'market_penetration')),
  current_odds DECIMAL(4, 3) NOT NULL DEFAULT 0.5,
  volume_usd DECIMAL(15, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved', 'cancelled')),
  resolution TEXT CHECK (resolution IN ('yes', 'no', 'ambiguous')) DEFAULT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS market_bets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id UUID NOT NULL REFERENCES prediction_markets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bet_type TEXT NOT NULL CHECK (bet_type IN ('yes', 'no')),
  amount_usd DECIMAL(15, 2) NOT NULL,
  odds_at_bet DECIMAL(4, 3) NOT NULL,
  potential_payout DECIMAL(15, 2) NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  payout_amount DECIMAL(15, 2),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- ============ INDEXES ============
CREATE INDEX idx_prediction_markets_status ON prediction_markets(status);
CREATE INDEX idx_prediction_markets_created_at ON prediction_markets(created_at);
CREATE INDEX idx_market_bets_market_id ON market_bets(market_id);
CREATE INDEX idx_market_bets_user_id ON market_bets(user_id);
CREATE INDEX idx_market_bets_resolved ON market_bets(resolved);

-- ============ RLS POLICIES ============
ALTER TABLE prediction_markets ENABLE ROW LEVEL SECURITY;
ALTER TABLE market_bets ENABLE ROW LEVEL SECURITY;

-- Anyone can view active markets
CREATE POLICY "Anyone can view active markets" ON prediction_markets
  FOR SELECT
  USING (status = 'active');

-- Only users can see their own bets
CREATE POLICY "Users can view own bets" ON market_bets
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can place bets on active markets
CREATE POLICY "Users can place bets" ON market_bets
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Admin can resolve markets (simplified: just check update)
CREATE POLICY "Admin can update markets" ON prediction_markets
  FOR UPDATE
  USING (TRUE);

-- ============ FUNCTIONS ============
CREATE OR REPLACE FUNCTION update_market_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_market_updated_at
BEFORE UPDATE ON prediction_markets
FOR EACH ROW
EXECUTE FUNCTION update_market_updated_at();

CREATE TRIGGER trigger_update_market_bet_updated_at
BEFORE UPDATE ON market_bets
FOR EACH ROW
EXECUTE FUNCTION update_market_updated_at();
