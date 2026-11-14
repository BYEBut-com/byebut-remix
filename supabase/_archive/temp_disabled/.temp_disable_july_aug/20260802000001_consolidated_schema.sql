-- =============================================================================
-- MIGRACIÓN CONSOLIDADA: Esquema completo ByeBut Remix
-- Fecha: 2026-08-02
-- Descripción: Consolida 66 migraciones en un esquema canónico único
-- 
-- DECISIÓN ARQUITECTÓNICA: profiles es la tabla principal
-- - auth.users (Supabase Auth) maneja autenticación
-- - profiles extiende auth.users con datos de aplicación
-- - NO existe tabla "users" separada (fue respaldada como users_backup)
-- =============================================================================

-- =============================================================================
-- SECCIÓN 1: Extensiones y funciones base
-- =============================================================================

-- Usar gen_random_uuid() nativo (PostgreSQL 13+, Supabase compatible)
-- NO crear uuid-ossp para evitar dependencias

-- Función helper para updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- SECCIÓN 2: Tabla PROFILES (extiende auth.users)
-- =============================================================================

CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    display_name VARCHAR(100),
    full_name TEXT,
    avatar_url TEXT,
    user_type TEXT CHECK (user_type IN ('family', 'corporate')) NOT NULL DEFAULT 'family',
    timezone VARCHAR(50) DEFAULT 'UTC',
    language VARCHAR(10) DEFAULT 'es',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_user_type ON profiles(user_type);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON profiles(is_active) WHERE is_active = TRUE;

COMMENT ON TABLE profiles IS 'Parent/guardian/corporate user accounts. Extends auth.users. Does NOT store minor data.';

-- Trigger: Auto-create profile on auth.users insert
CREATE OR REPLACE FUNCTION handle_new_user_profiles()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO profiles (id, email, display_name, created_at, updated_at)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(
            NEW.raw_user_meta_data->>'displayName',
            NEW.raw_user_meta_data->>'display_name',
            split_part(NEW.email, '@', 1)
        ),
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
        updated_at = NOW();

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT OR UPDATE ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION handle_new_user_profiles();

-- Trigger: Auto-update updated_at
CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 3: CHILDREN (solo para segmento familiar)
-- =============================================================================

CREATE TABLE IF NOT EXISTS children (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    name TEXT NOT NULL,
    age INTEGER,
    device_type TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_children_parent_id ON children(parent_id);

COMMENT ON TABLE children IS 'Child profiles for family segment. Minimal metadata only.';

CREATE TRIGGER update_children_updated_at
    BEFORE UPDATE ON children
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 4: ORGANIZATIONS (enterprise/corporate)
-- =============================================================================

CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    owner_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'enterprise')),
    industry VARCHAR(100),
    size INTEGER DEFAULT 1,
    country VARCHAR(10) DEFAULT 'UY',
    timezone VARCHAR(50) DEFAULT 'America/Montevideo',
    settings JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT org_name_length CHECK (char_length(name) >= 2)
);

CREATE INDEX IF NOT EXISTS idx_organizations_owner ON organizations(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_organizations_plan_tier ON organizations(plan_tier);
CREATE INDEX IF NOT EXISTS idx_organizations_active ON organizations(is_active) WHERE is_active = TRUE;

COMMENT ON TABLE organizations IS 'Enterprise/B2B organizations for multi-tenancy';
COMMENT ON COLUMN organizations.settings IS 'JSON config: allowed_domains, features, compliance_settings';

DROP TRIGGER IF EXISTS update_organizations_updated_at ON organizations;
CREATE TRIGGER update_organizations_updated_at
    BEFORE UPDATE ON organizations
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 5: ORGANIZATION_MEMBERS (enterprise membership)
-- =============================================================================

CREATE TABLE IF NOT EXISTS organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    role TEXT CHECK (role IN ('owner', 'admin', 'viewer')) DEFAULT 'admin',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_organization_members_org_id ON organization_members(organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_members_user_id ON organization_members(user_id);

COMMENT ON TABLE organization_members IS 'Organization membership and roles';

DROP TRIGGER IF EXISTS update_organization_members_updated_at ON organization_members;
CREATE TRIGGER update_organization_members_updated_at
    BEFORE UPDATE ON organization_members
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 6: DEVICES (familia y corporativo)
-- =============================================================================

CREATE TABLE IF NOT EXISTS devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Identificación del dispositivo
    device_id VARCHAR(255) NOT NULL UNIQUE,
    device_name VARCHAR(100),
    name TEXT,
    device_type VARCHAR(50),
    status TEXT DEFAULT 'active',
    
    -- Relaciones (familia)
    owner_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    child_id UUID REFERENCES children(id) ON DELETE SET NULL,
    
    -- Relaciones (corporativo)
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Seguridad y encriptación
    public_key TEXT,
    device_fingerprint TEXT,
    
    -- Metadata de conexión
    last_seen_at TIMESTAMP WITH TIME ZONE,
    ip_address INET,
    user_agent TEXT,
    
    -- Enforcement status
    enforcement_status TEXT DEFAULT 'pending' CHECK (enforcement_status IN ('pending', 'active', 'disabled', 'error')),
    enforcement_enabled BOOLEAN DEFAULT FALSE,
    last_enforcement_check TIMESTAMP WITH TIME ZONE,
    
    -- Timestamps
    registered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE,
    
    CONSTRAINT device_type_valid CHECK (device_type IN ('android', 'ios', 'web', 'desktop', 'windows', 'macos', 'linux'))
);

CREATE INDEX IF NOT EXISTS idx_devices_owner ON devices(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_devices_owner_id ON devices(owner_id);
CREATE INDEX IF NOT EXISTS idx_devices_organization_id ON devices(organization_id);
CREATE INDEX IF NOT EXISTS idx_devices_child_id ON devices(child_id);
CREATE INDEX IF NOT EXISTS idx_devices_active ON devices(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_devices_created_at ON devices(registered_at DESC);
CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);

COMMENT ON TABLE devices IS 'Family and enterprise devices. Does NOT store device activity data.';
COMMENT ON COLUMN devices.device_id IS 'Client-generated stable identifier';
COMMENT ON COLUMN devices.public_key IS 'Device public key for E2EE';

CREATE TRIGGER update_devices_updated_at
    BEFORE UPDATE ON devices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 7: CHILD_DEVICES (tabla específica para dispositivos de menores)
-- =============================================================================

CREATE TABLE IF NOT EXISTS child_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id TEXT NOT NULL UNIQUE,
    parent_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    child_name TEXT,
    device_name TEXT,
    os_type TEXT CHECK (os_type IN ('windows', 'macos', 'linux', 'android', 'ios')),
    public_key TEXT,
    last_heartbeat TIMESTAMP WITH TIME ZONE,
    enforcement_status TEXT DEFAULT 'pending' CHECK (enforcement_status IN ('pending', 'active', 'disabled', 'error')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_child_devices_parent ON child_devices(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_child_devices_device_id ON child_devices(device_id);
CREATE INDEX IF NOT EXISTS idx_child_devices_heartbeat ON child_devices(last_heartbeat DESC);

COMMENT ON TABLE child_devices IS 'Devices registered for minor tracking (family segment)';

CREATE TRIGGER update_child_devices_updated_at
    BEFORE UPDATE ON child_devices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 8: DEVICE_COMMANDS (cola de comandos padre → agente)
-- =============================================================================

CREATE TABLE IF NOT EXISTS device_commands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('pause', 'resume', 'set_curfew', 'unlock')),
    params JSONB NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'acked', 'failed', 'expired')),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    delivered_at TIMESTAMP WITH TIME ZONE,
    acked_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
    error TEXT
);

CREATE INDEX IF NOT EXISTS idx_device_commands_pending ON device_commands (device_id, status, created_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_device_commands_device_id ON device_commands (device_id, created_at DESC);

COMMENT ON TABLE device_commands IS 'Command queue for parent → child device agent communication';

-- =============================================================================
-- SECCIÓN 9: DEVICE_UNLOCK_TOKENS (desbloqueo temporal de dispositivos)
-- =============================================================================

CREATE TABLE IF NOT EXISTS device_unlock_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID REFERENCES devices(id) ON DELETE CASCADE NOT NULL,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_device ON device_unlock_tokens(device_id);
CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_token ON device_unlock_tokens(token);
CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_expires ON device_unlock_tokens(expires_at);

COMMENT ON TABLE device_unlock_tokens IS 'Temporary unlock tokens for device emergency access';

-- =============================================================================
-- SECCIÓN 10: RELAY_SESSIONS (blind relay para E2EE)
-- =============================================================================

CREATE TABLE IF NOT EXISTS relay_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id VARCHAR(255) NOT NULL UNIQUE,
    owner_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    device_ids JSONB NOT NULL,
    messages_relayed BIGINT DEFAULT 0,
    bytes_transferred BIGINT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    closed_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT device_ids_array CHECK (jsonb_typeof(device_ids) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_relay_sessions_owner ON relay_sessions(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_relay_sessions_active ON relay_sessions(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_relay_sessions_expires ON relay_sessions(expires_at) WHERE expires_at IS NOT NULL AND is_active = TRUE;

COMMENT ON TABLE relay_sessions IS 'Blind relay sessions for E2E encrypted sync. Does NOT store message content.';

-- =============================================================================
-- SECCIÓN 11: CURFEW_CONFIGS (configuración de toques de queda)
-- =============================================================================

CREATE TABLE IF NOT EXISTS curfew_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
    weekday_start TIME NOT NULL DEFAULT '22:00',
    weekday_end TIME NOT NULL DEFAULT '07:00',
    weekend_start TIME NOT NULL DEFAULT '23:00',
    weekend_end TIME NOT NULL DEFAULT '09:00',
    is_active BOOLEAN DEFAULT TRUE,
    strict_mode BOOLEAN DEFAULT FALSE,
    grace_period_minutes INTEGER DEFAULT 5,
    allowed_apps JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_time_range CHECK (weekday_start != weekday_end)
);

CREATE INDEX IF NOT EXISTS idx_curfew_user ON curfew_configs(user_id);
CREATE INDEX IF NOT EXISTS idx_curfew_device ON curfew_configs(device_id);
CREATE INDEX IF NOT EXISTS idx_curfew_active ON curfew_configs(is_active) WHERE is_active = TRUE;

COMMENT ON TABLE curfew_configs IS 'Curfew schedules per user/device';

CREATE TRIGGER update_curfew_configs_updated_at
    BEFORE UPDATE ON curfew_configs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 12: RULES (políticas y reglas)
-- =============================================================================

CREATE TABLE IF NOT EXISTS rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    config JSONB,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rules_owner_id ON rules(owner_id);
CREATE INDEX IF NOT EXISTS idx_rules_organization_id ON rules(organization_id);

COMMENT ON TABLE rules IS 'Content filtering and enforcement rules';

CREATE TRIGGER update_rules_updated_at
    BEFORE UPDATE ON rules
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SECCIÓN 13: XP_TRANSACTIONS (gamificación)
-- =============================================================================

CREATE TABLE IF NOT EXISTS xp_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reason VARCHAR(100) NOT NULL,
    category VARCHAR(50) DEFAULT 'general',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    
    CONSTRAINT positive_amount CHECK (amount > 0),
    CONSTRAINT valid_category CHECK (category IN ('general', 'habit', 'curfew', 'achievement', 'streak', 'bonus', 'penalty'))
);

CREATE INDEX IF NOT EXISTS idx_xp_user ON xp_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_xp_created ON xp_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_xp_category ON xp_transactions(category);

COMMENT ON TABLE xp_transactions IS 'Gamification XP points ledger (immutable log)';

-- Continuar en siguiente archivo por límite de tamaño...
