-- =====================================================
-- MIGRACIÓN DE REPARACIÓN MAESTRA - PROBLEMAS CRÍTICOS
-- Parte 1: Tablas duplicadas
-- =====================================================

-- Eliminar tablas duplicadas y recrear con estructura correcta

-- PROFILES: Usar versión unificada (más completa)
DROP TABLE IF EXISTS profiles CASCADE;
CREATE TABLE profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    display_name VARCHAR(100),
    full_name TEXT, -- Para compatibilidad con migraciones anteriores
    user_type TEXT CHECK (user_type IN ('family', 'corporate')) NOT NULL DEFAULT 'family',
    avatar_url TEXT,
    timezone VARCHAR(50) DEFAULT 'UTC',
    language VARCHAR(10) DEFAULT 'es',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ORGANIZATIONS: Usar versión más completa con columnas extra
DROP TABLE IF EXISTS organizations CASCADE;
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    created_by UUID REFERENCES profiles(id), -- Para compatibilidad
    name VARCHAR(255) NOT NULL,
    industry VARCHAR(100) DEFAULT 'other',
    size INTEGER DEFAULT 1,
    country VARCHAR(10) DEFAULT 'UY',
    timezone VARCHAR(50) DEFAULT 'America/Montevideo',
    settings JSONB DEFAULT '{}'::jsonb,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT org_name_length CHECK (char_length(name) >= 2)
);

-- XP_TRANSACTIONS: Usar versión más completa con reference_type, reference_id
DROP TABLE IF EXISTS xp_transactions CASCADE;
CREATE TABLE xp_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    transaction_type VARCHAR(50) NOT NULL,
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL DEFAULT 0,
    description TEXT,
    reference_type VARCHAR(50),
    reference_id UUID,
    reason VARCHAR(100), -- Para compatibilidad
    category VARCHAR(50) DEFAULT 'general',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb,
    CONSTRAINT positive_amount CHECK (amount > 0),
    CONSTRAINT valid_category CHECK (category IN ('general', 'habit', 'curfew', 'achievement', 'streak', 'bonus', 'penalty'))
);

-- Índices para las tablas recreadas
CREATE INDEX profiles_user_type_idx ON profiles(user_type);
CREATE INDEX organizations_owner_user_id_idx ON organizations(owner_user_id);
CREATE INDEX organizations_created_by_idx ON organizations(created_by);
CREATE INDEX xp_transactions_user_idx ON xp_transactions(user_id);
CREATE INDEX xp_transactions_type_idx ON xp_transactions(transaction_type);
CREATE INDEX xp_transactions_created_idx ON xp_transactions(created_at DESC);
