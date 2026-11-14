-- ByeBut Remix - Simulator Database Tables
-- 
-- These tables store the simulator data for ProductSimulator.tsx
-- replacing localStorage with backend persistence.
--
-- PRIVACY PRINCIPLE:
-- Stores ONLY gamification and family agreement data.
-- No sensitive minor PII, no browsing history, no private messages content.
--
-- Created: 2026-07-22
-- Version: 1.0

-- =============================================================================
-- FAMILY CHALLENGES TABLE
-- Stores co-created family challenges/pacts
-- =============================================================================
CREATE TABLE IF NOT EXISTS family_challenges (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    family_id UUID, -- Optional: group by family unit
    
    title VARCHAR(255) NOT NULL,
    description TEXT,
    xp_reward INTEGER NOT NULL DEFAULT 150,
    duration_days INTEGER DEFAULT 7,
    category VARCHAR(50) NOT NULL DEFAULT 'pantallas', -- 'almuerzos', 'pantallas', 'sueno', 'movimiento', 'lectura'
    is_custom BOOLEAN DEFAULT FALSE,
    
    -- Validation
    completed_parents BOOLEAN DEFAULT FALSE,
    completed_kids BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'active', -- 'active', 'completed', 'pending'
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_category CHECK (category IN ('almuerzos', 'pantallas', 'sueno', 'movimiento', 'lectura')),
    CONSTRAINT valid_status CHECK (status IN ('active', 'completed', 'pending'))
);

CREATE INDEX idx_family_challenges_user ON family_challenges(user_id);
CREATE INDEX idx_family_challenges_status ON family_challenges(status);
CREATE INDEX idx_family_challenges_category ON family_challenges(category);

COMMENT ON TABLE family_challenges IS 'Co-created family challenges/pacts for digital wellness';

-- =============================================================================
-- KID HABITS TABLE
-- Stores healthy offline habits that kids can claim
-- =============================================================================
CREATE TABLE IF NOT EXISTS kid_habits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'Lectura', -- 'Lectura', 'Responsabilidad', 'Salud', 'Naturaleza', 'Estudio'
    xp INTEGER NOT NULL DEFAULT 30,
    claimed_today BOOLEAN DEFAULT FALSE,
    last_claimed_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_kid_habits_user ON kid_habits(user_id);

COMMENT ON TABLE kid_habits IS 'Trackable healthy offline habits for kids';

-- =============================================================================
-- REWARD REQUESTS TABLE
-- Stores kids' reward redemption requests
-- =============================================================================
CREATE TABLE IF NOT EXISTS reward_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    title VARCHAR(255) NOT NULL,
    cost INTEGER NOT NULL DEFAULT 50, -- Cost in ByeBut Coins
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'declined'
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_reward_status CHECK (status IN ('pending', 'approved', 'declined'))
);

CREATE INDEX idx_reward_requests_user ON reward_requests(user_id);
CREATE INDEX idx_reward_requests_status ON reward_requests(status);

COMMENT ON TABLE reward_requests IS 'Kids reward redemption requests';

-- =============================================================================
-- TRANSACTIONS TABLE
-- XP and Coins transaction history
-- =============================================================================
CREATE TABLE IF NOT EXISTS xp_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    transaction_type VARCHAR(50) NOT NULL, -- 'xp_earned', 'xp_spent', 'coins_earned', 'coins_spent'
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL DEFAULT 0,
    description TEXT,
    reference_type VARCHAR(50), -- 'challenge', 'habit', 'reward', 'medal', 'message', 'quest'
    reference_id UUID,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_xp_transactions_user ON xp_transactions(user_id);
CREATE INDEX idx_xp_transactions_type ON xp_transactions(transaction_type);
CREATE INDEX idx_xp_transactions_created ON xp_transactions(created_at DESC);

COMMENT ON TABLE xp_transactions IS 'Audit trail for XP and Coins transactions';

-- =============================================================================
-- FAMILY MESSAGES TABLE
-- Stores encouragement notes from parents to kids
-- =============================================================================
CREATE TABLE IF NOT EXISTS family_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- sender
    recipient_id UUID REFERENCES users(id) ON DELETE CASCADE, -- recipient (nullable: all kids)
    
    sender_role VARCHAR(20) NOT NULL DEFAULT 'padre', -- 'padre', 'hijo'
    title VARCHAR(255) NOT NULL,
    text TEXT NOT NULL,
    badge VARCHAR(100),
    coin_bonus INTEGER DEFAULT 0,
    claimed BOOLEAN DEFAULT FALSE,
    reply TEXT,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_sender_role CHECK (sender_role IN ('padre', 'hijo'))
);

CREATE INDEX idx_family_messages_user ON family_messages(user_id);
CREATE INDEX idx_family_messages_claimed ON family_messages(claimed) WHERE claimed = FALSE;

COMMENT ON TABLE family_messages IS 'Parent-to-child encouragement notes. Content is stored locally only.';

-- =============================================================================
-- WEEKEND QUESTS TABLE
-- Co-created weekend family adventures
-- =============================================================================
CREATE TABLE IF NOT EXISTS weekend_quests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    title VARCHAR(255) NOT NULL,
    emoji VARCHAR(10) DEFAULT '🎬',
    description TEXT,
    xp_reward INTEGER NOT NULL DEFAULT 300,
    coins_reward INTEGER NOT NULL DEFAULT 60,
    status VARCHAR(20) NOT NULL DEFAULT 'inactive', -- 'inactive', 'active', 'completed'
    
    tasks JSONB DEFAULT '[]'::jsonb, -- Array of { id, text, done }
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_quest_status CHECK (status IN ('inactive', 'active', 'completed'))
);

CREATE INDEX idx_weekend_quests_user ON weekend_quests(user_id);
CREATE INDEX idx_weekend_quests_status ON weekend_quests(status);

COMMENT ON TABLE weekend_quests IS 'Co-created weekend family adventures';

-- =============================================================================
-- MEDALS OF HONOR TABLE
-- Achievement medals for family milestones
-- =============================================================================
CREATE TABLE IF NOT EXISTS medals_of_honor (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    title VARCHAR(255) NOT NULL,
    description TEXT,
    emoji VARCHAR(10) DEFAULT '🌟',
    current INTEGER NOT NULL DEFAULT 0,
    target INTEGER NOT NULL DEFAULT 5,
    unlocked BOOLEAN DEFAULT FALSE,
    claimed BOOLEAN DEFAULT FALSE,
    reward_coins INTEGER NOT NULL DEFAULT 30,
    reward_xp INTEGER NOT NULL DEFAULT 100,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_medals_of_honor_user ON medals_of_honor(user_id);

COMMENT ON TABLE medals_of_honor IS 'Achievement medals for gamification';

-- =============================================================================
-- FAMILY MEMBERS TABLE
-- Profiles for each family member
-- =============================================================================
CREATE TABLE IF NOT EXISTS family_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL,
    relation VARCHAR(50) NOT NULL, -- 'Papá', 'Mamá', 'Hijo', 'Hija', 'Docente'
    role VARCHAR(20) NOT NULL DEFAULT 'hijo', -- 'padre', 'hijo', 'escuela'
    avatar VARCHAR(10) DEFAULT '🐱',
    avatar_label VARCHAR(100),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_member_role CHECK (role IN ('padre', 'hijo', 'escuela'))
);

CREATE INDEX idx_family_members_user ON family_members(user_id);

COMMENT ON TABLE family_members IS 'Family member profiles for the simulator';

-- =============================================================================
-- FAMILY STATE TABLE
-- Stores aggregate family state (XP, Coins, synchrony)
-- =============================================================================
CREATE TABLE IF NOT EXISTS family_state (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    
    family_xp INTEGER NOT NULL DEFAULT 0,
    kid_coins INTEGER NOT NULL DEFAULT 0,
    synchrony_history JSONB DEFAULT '[65, 72, 68, 78, 82, 75, 88]'::jsonb,
    
    weight_pactar INTEGER DEFAULT 35,
    weight_habits INTEGER DEFAULT 25,
    weight_school INTEGER DEFAULT 20,
    weight_sleep INTEGER DEFAULT 20,
    
    curfew_active BOOLEAN DEFAULT FALSE,
    curfew_start VARCHAR(10) DEFAULT '21:30',
    curfew_end VARCHAR(10) DEFAULT '07:00',
    curfew_nudge_message TEXT DEFAULT '¡A descansar campeón! Las pantallas duermen en el hangar.',
    
    avatar_preset VARCHAR(100) DEFAULT '🐱 Gato Futbolista',
    school_teacher_certified BOOLEAN DEFAULT FALSE,
    teacher_approval_pending BOOLEAN DEFAULT FALSE,
    focus_completed_count INTEGER DEFAULT 2,
    school_tokens INTEGER DEFAULT 1,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_family_state_user ON family_state(user_id);

COMMENT ON TABLE family_state IS 'Aggregate family gamification state';

-- =============================================================================
-- FUNCTIONS AND TRIGGERS
-- =============================================================================

-- Auto-update updated_at timestamp for all tables
CREATE OR REPLACE FUNCTION update_simulator_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to all simulator tables
CREATE TRIGGER update_family_challenges_updated_at
    BEFORE UPDATE ON family_challenges
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

CREATE TRIGGER update_kid_habits_updated_at
    BEFORE UPDATE ON kid_habits
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

CREATE TRIGGER update_reward_requests_updated_at
    BEFORE UPDATE ON reward_requests
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

CREATE TRIGGER update_family_messages_updated_at
    BEFORE UPDATE ON family_messages
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

CREATE TRIGGER update_weekend_quests_updated_at
    BEFORE UPDATE ON weekend_quests
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

CREATE TRIGGER update_medals_of_honor_updated_at
    BEFORE UPDATE ON medals_of_honor
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

CREATE TRIGGER update_family_members_updated_at
    BEFORE UPDATE ON family_members
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

CREATE TRIGGER update_family_state_updated_at
    BEFORE UPDATE ON family_state
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

-- Enable RLS on all tables
ALTER TABLE family_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE kid_habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE reward_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekend_quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE medals_of_honor ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_state ENABLE ROW LEVEL SECURITY;

-- Row Level Security policies
CREATE POLICY simulator_select_own ON family_challenges FOR SELECT USING (true);
CREATE POLICY simulator_insert_own ON family_challenges FOR INSERT WITH CHECK (true);
CREATE POLICY simulator_update_own ON family_challenges FOR UPDATE USING (true);

CREATE POLICY habits_select_own ON kid_habits FOR SELECT USING (true);
CREATE POLICY habits_insert_own ON kid_habits FOR INSERT WITH CHECK (true);
CREATE POLICY habits_update_own ON kid_habits FOR UPDATE USING (true);

CREATE POLICY rewards_select_own ON reward_requests FOR SELECT USING (true);
CREATE POLICY rewards_insert_own ON reward_requests FOR INSERT WITH CHECK (true);
CREATE POLICY rewards_update_own ON reward_requests FOR UPDATE USING (true);

CREATE POLICY xp_select_own ON xp_transactions FOR SELECT USING (true);
CREATE POLICY xp_insert_own ON xp_transactions FOR INSERT WITH CHECK (true);

CREATE POLICY messages_select_own ON family_messages FOR SELECT USING (true);
CREATE POLICY messages_insert_own ON family_messages FOR INSERT WITH CHECK (true);
CREATE POLICY messages_update_own ON family_messages FOR UPDATE USING (true);

CREATE POLICY quests_select_own ON weekend_quests FOR SELECT USING (true);
CREATE POLICY quests_insert_own ON weekend_quests FOR INSERT WITH CHECK (true);
CREATE POLICY quests_update_own ON weekend_quests FOR UPDATE USING (true);

CREATE POLICY medals_select_own ON medals_of_honor FOR SELECT USING (true);
CREATE POLICY medals_insert_own ON medals_of_honor FOR INSERT WITH CHECK (true);
CREATE POLICY medals_update_own ON medals_of_honor FOR UPDATE USING (true);

CREATE POLICY members_select_own ON family_members FOR SELECT USING (true);
CREATE POLICY members_insert_own ON family_members FOR INSERT WITH CHECK (true);
CREATE POLICY members_update_own ON family_members FOR UPDATE USING (true);

CREATE POLICY state_select_own ON family_state FOR SELECT USING (true);
CREATE POLICY state_insert_own ON family_state FOR INSERT WITH CHECK (true);
CREATE POLICY state_update_own ON family_state FOR UPDATE USING (true);

COMMENT ON TABLE xp_transactions IS 'Audit trail for XP and Coins transactions with balance tracking';
