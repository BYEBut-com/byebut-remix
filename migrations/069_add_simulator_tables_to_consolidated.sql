-- =============================================================================
-- MIGRACIÓN: AGREGAR TABLAS SIMULATOR_* AL SCHEMA CONSOLIDADO
-- Fecha: 2026-08-05
-- Propósito: Integrar tablas de gamificación del simulador al schema de producción
-- 
-- Decisiones de diseño:
-- - Cambiar referencias de users → profiles (auth.users no tiene tabla users separada)
-- - Mantener compatibilidad con xp_transactions existente
-- - Agregar RLS policies apropiadas
-- - Usar gen_random_uuid() en lugar de uuid_generate_v4()
-- =============================================================================

-- =============================================================================
-- SECCIÓN 1: FAMILY CHALLENGES TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS family_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_family_challenges_user ON family_challenges(user_id);
CREATE INDEX IF NOT EXISTS idx_family_challenges_status ON family_challenges(status);
CREATE INDEX IF NOT EXISTS idx_family_challenges_category ON family_challenges(category);

COMMENT ON TABLE family_challenges IS 'Co-created family challenges/pacts for digital wellness';

-- =============================================================================
-- SECCIÓN 2: KID HABITS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS kid_habits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'Lectura', -- 'Lectura', 'Responsabilidad', 'Salud', 'Naturaleza', 'Estudio'
    xp INTEGER NOT NULL DEFAULT 30,
    claimed_today BOOLEAN DEFAULT FALSE,
    last_claimed_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kid_habits_user ON kid_habits(user_id);

COMMENT ON TABLE kid_habits IS 'Trackable healthy offline habits for kids';

-- =============================================================================
-- SECCIÓN 3: REWARD REQUESTS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS reward_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    
    title VARCHAR(255) NOT NULL,
    cost INTEGER NOT NULL DEFAULT 50, -- Cost in ByeBut Coins
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'declined'
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_reward_status CHECK (status IN ('pending', 'approved', 'declined'))
);

CREATE INDEX IF NOT EXISTS idx_reward_requests_user ON reward_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_reward_requests_status ON reward_requests(status);

COMMENT ON TABLE reward_requests IS 'Kids reward redemption requests';

-- =============================================================================
-- SECCIÓN 4: FAMILY MESSAGES TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS family_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, -- sender
    recipient_id UUID REFERENCES profiles(id) ON DELETE CASCADE, -- recipient (nullable: all kids)
    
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

CREATE INDEX IF NOT EXISTS idx_family_messages_user ON family_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_family_messages_claimed ON family_messages(claimed) WHERE claimed = FALSE;

COMMENT ON TABLE family_messages IS 'Parent-to-child encouragement notes. Content is stored locally only.';

-- =============================================================================
-- SECCIÓN 5: WEEKEND QUESTS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS weekend_quests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    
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

CREATE INDEX IF NOT EXISTS idx_weekend_quests_user ON weekend_quests(user_id);
CREATE INDEX IF NOT EXISTS idx_weekend_quests_status ON weekend_quests(status);

COMMENT ON TABLE weekend_quests IS 'Co-created weekend family adventures';

-- =============================================================================
-- SECCIÓN 6: MEDALS OF HONOR TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS medals_of_honor (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    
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

CREATE INDEX IF NOT EXISTS idx_medals_of_honor_user ON medals_of_honor(user_id);

COMMENT ON TABLE medals_of_honor IS 'Achievement medals for gamification';

-- =============================================================================
-- SECCIÓN 7: FAMILY MEMBERS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS family_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    
    name VARCHAR(255) NOT NULL,
    relation VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'hijo', -- 'padre', 'hijo', 'escuela'
    avatar VARCHAR(50) NOT NULL DEFAULT '👤',
    avatar_label VARCHAR(100),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_role CHECK (role IN ('padre', 'hijo', 'escuela'))
);

CREATE INDEX IF NOT EXISTS idx_family_members_user ON family_members(user_id);

COMMENT ON TABLE family_members IS 'Family member profiles for gamification';

-- =============================================================================
-- SECCIÓN 8: FAMILY STATE TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS family_state (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,

    family_xp INTEGER NOT NULL DEFAULT 0,
    kid_coins INTEGER NOT NULL DEFAULT 0,
    synchrony_history INTEGER[] DEFAULT '{}',
    weight_pactar INTEGER DEFAULT 25,
    weight_habits INTEGER DEFAULT 25,
    weight_school INTEGER DEFAULT 25,
    weight_sleep INTEGER DEFAULT 25,
    curfew_active BOOLEAN DEFAULT FALSE,
    curfew_start VARCHAR(10) DEFAULT '22:00',
    curfew_end VARCHAR(10) DEFAULT '07:00',
    curfew_nudge_message TEXT DEFAULT '¡Hora de desconectar!',
    avatar_preset VARCHAR(50) DEFAULT 'default',
    school_teacher_certified BOOLEAN DEFAULT FALSE,
    teacher_approval_pending BOOLEAN DEFAULT FALSE,
    focus_completed_count INTEGER DEFAULT 0,
    school_tokens INTEGER DEFAULT 0,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_family_state_user ON family_state(user_id);

COMMENT ON TABLE family_state IS 'Aggregate family gamification state';

-- =============================================================================
-- SECCIÓN 9: TRIGGERS PARA updated_at
-- =============================================================================
CREATE OR REPLACE FUNCTION update_simulator_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Aplicar triggers a todas las tablas simulator_*
DROP TRIGGER IF EXISTS update_family_challenges_updated_at ON family_challenges;
CREATE TRIGGER update_family_challenges_updated_at
    BEFORE UPDATE ON family_challenges
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

DROP TRIGGER IF EXISTS update_kid_habits_updated_at ON kid_habits;
CREATE TRIGGER update_kid_habits_updated_at
    BEFORE UPDATE ON kid_habits
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

DROP TRIGGER IF EXISTS update_reward_requests_updated_at ON reward_requests;
CREATE TRIGGER update_reward_requests_updated_at
    BEFORE UPDATE ON reward_requests
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

DROP TRIGGER IF EXISTS update_family_messages_updated_at ON family_messages;
CREATE TRIGGER update_family_messages_updated_at
    BEFORE UPDATE ON family_messages
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

DROP TRIGGER IF EXISTS update_weekend_quests_updated_at ON weekend_quests;
CREATE TRIGGER update_weekend_quests_updated_at
    BEFORE UPDATE ON weekend_quests
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

DROP TRIGGER IF EXISTS update_medals_of_honor_updated_at ON medals_of_honor;
CREATE TRIGGER update_medals_of_honor_updated_at
    BEFORE UPDATE ON medals_of_honor
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

DROP TRIGGER IF EXISTS update_family_members_updated_at ON family_members;
CREATE TRIGGER update_family_members_updated_at
    BEFORE UPDATE ON family_members
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

DROP TRIGGER IF EXISTS update_family_state_updated_at ON family_state;
CREATE TRIGGER update_family_state_updated_at
    BEFORE UPDATE ON family_state
    FOR EACH ROW EXECUTE FUNCTION update_simulator_updated_at();

-- =============================================================================
-- SECCIÓN 10: ROW LEVEL SECURITY (RLS)
-- =============================================================================

-- Habilitar RLS en todas las tablas
ALTER TABLE family_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE kid_habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE reward_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekend_quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE medals_of_honor ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_state ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para family_challenges
DROP POLICY IF EXISTS simulator_select_own ON family_challenges;
CREATE POLICY simulator_select_own ON family_challenges
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS simulator_insert_own ON family_challenges;
CREATE POLICY simulator_insert_own ON family_challenges
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS simulator_update_own ON family_challenges;
CREATE POLICY simulator_update_own ON family_challenges
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS simulator_delete_own ON family_challenges;
CREATE POLICY simulator_delete_own ON family_challenges
    FOR DELETE USING (auth.uid() = user_id);

-- Políticas RLS para kid_habits
DROP POLICY IF EXISTS habits_select_own ON kid_habits;
CREATE POLICY habits_select_own ON kid_habits
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS habits_insert_own ON kid_habits;
CREATE POLICY habits_insert_own ON kid_habits
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS habits_update_own ON kid_habits;
CREATE POLICY habits_update_own ON kid_habits
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS habits_delete_own ON kid_habits;
CREATE POLICY habits_delete_own ON kid_habits
    FOR DELETE USING (auth.uid() = user_id);

-- Políticas RLS para reward_requests
DROP POLICY IF EXISTS rewards_select_own ON reward_requests;
CREATE POLICY rewards_select_own ON reward_requests
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS rewards_insert_own ON reward_requests;
CREATE POLICY rewards_insert_own ON reward_requests
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS rewards_update_own ON reward_requests;
CREATE POLICY rewards_update_own ON reward_requests
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS rewards_delete_own ON reward_requests;
CREATE POLICY rewards_delete_own ON reward_requests
    FOR DELETE USING (auth.uid() = user_id);

-- Políticas RLS para family_messages
DROP POLICY IF EXISTS messages_select_own ON family_messages;
CREATE POLICY messages_select_own ON family_messages
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS messages_insert_own ON family_messages;
CREATE POLICY messages_insert_own ON family_messages
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS messages_update_own ON family_messages;
CREATE POLICY messages_update_own ON family_messages
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS messages_delete_own ON family_messages;
CREATE POLICY messages_delete_own ON family_messages
    FOR DELETE USING (auth.uid() = user_id);

-- Políticas RLS para weekend_quests
DROP POLICY IF EXISTS quests_select_own ON weekend_quests;
CREATE POLICY quests_select_own ON weekend_quests
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS quests_insert_own ON weekend_quests;
CREATE POLICY quests_insert_own ON weekend_quests
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS quests_update_own ON weekend_quests;
CREATE POLICY quests_update_own ON weekend_quests
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS quests_delete_own ON weekend_quests;
CREATE POLICY quests_delete_own ON weekend_quests
    FOR DELETE USING (auth.uid() = user_id);

-- Políticas RLS para medals_of_honor
DROP POLICY IF EXISTS medals_select_own ON medals_of_honor;
CREATE POLICY medals_select_own ON medals_of_honor
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS medals_insert_own ON medals_of_honor;
CREATE POLICY medals_insert_own ON medals_of_honor
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS medals_update_own ON medals_of_honor;
CREATE POLICY medals_update_own ON medals_of_honor
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS medals_delete_own ON medals_of_honor;
CREATE POLICY medals_delete_own ON medals_of_honor
    FOR DELETE USING (auth.uid() = user_id);

-- Políticas RLS para family_members
DROP POLICY IF EXISTS members_select_own ON family_members;
CREATE POLICY members_select_own ON family_members
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS members_insert_own ON family_members;
CREATE POLICY members_insert_own ON family_members
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS members_update_own ON family_members;
CREATE POLICY members_update_own ON family_members
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS members_delete_own ON family_members;
CREATE POLICY members_delete_own ON family_members
    FOR DELETE USING (auth.uid() = user_id);

-- Políticas RLS para family_state
DROP POLICY IF EXISTS state_select_own ON family_state;
CREATE POLICY state_select_own ON family_state
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS state_insert_own ON family_state;
CREATE POLICY state_insert_own ON family_state
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS state_update_own ON family_state;
CREATE POLICY state_update_own ON family_state
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS state_delete_own ON family_state;
CREATE POLICY state_delete_own ON family_state
    FOR DELETE USING (auth.uid() = user_id);

-- =============================================================================
-- SECCIÓN 11: VERIFICACIÓN FINAL
-- =============================================================================
DO $$
DECLARE
    table_name TEXT;
    all_created BOOLEAN := TRUE;
BEGIN
    RAISE NOTICE '=== VERIFICACIÓN DE CREACIÓN DE TABLAS SIMULATOR_* ===';
    
    FOREACH table_name IN ARRAY ARRAY[
        'family_challenges',
        'kid_habits', 
        'reward_requests',
        'family_messages',
        'weekend_quests',
        'medals_of_honor',
        'family_members',
        'family_state'
    ]
    LOOP
        BEGIN
            EXECUTE format('SELECT COUNT(*) FROM %I', table_name);
            RAISE NOTICE '✓ Tabla % creada exitosamente', table_name;
        EXCEPTION
            WHEN undefined_table THEN
                RAISE NOTICE '✗ Tabla % NO fue creada', table_name;
                all_created := FALSE;
        END;
    END LOOP;
    
    IF all_created THEN
        RAISE NOTICE '=== EXITO: Todas las tablas simulator_* fueron creadas ===';
    ELSE
        RAISE NOTICE '=== ERROR: Algunas tablas no fueron creadas ===';
    END IF;
END $$;
