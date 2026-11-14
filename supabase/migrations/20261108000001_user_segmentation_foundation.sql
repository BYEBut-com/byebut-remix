-- ============================================================================
-- MIGRATION: User Segmentation Foundation (2026-11-08)
-- ============================================================================
-- Purpose: Create user_segment_profiles and platform_connections tables
--          to enable segment-aware referral programs and marketing campaigns.
--
-- Tables:
-- 1. user_segment_profiles — User demographic segmentation
-- 2. platform_connections — OAuth token management per platform
--
-- Triggers:
-- - on auth.users INSERT → auto-create user_segment_profiles row
-- - auto-detect segment from email domain
-- ============================================================================

-- ============================================================================
-- 1. USER_SEGMENT_PROFILES — User demographic segmentation
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_segment_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Primary segment enum
  primary_segment TEXT NOT NULL CHECK (primary_segment IN (
    'families', 'enterprise', 'schools', 'government', 'healthcare',
    'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg'
  )) DEFAULT 'families',
  
  -- Secondary segments (array of same enum values)
  secondary_segments TEXT[] DEFAULT ARRAY[]::TEXT[],
  
  -- User role within segment
  user_role TEXT NOT NULL CHECK (user_role IN (
    'individual', 'docente', 'gerente', 'cio', 'director', 'founder', 'community_champion'
  )) DEFAULT 'individual',
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_secondary_segments CHECK (
    NOT secondary_segments @> ARRAY[''] AND
    secondary_segments IS NOT NULL
  )
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_segment_profiles_user_id 
  ON user_segment_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_segment_profiles_primary_segment 
  ON user_segment_profiles(primary_segment);
CREATE INDEX IF NOT EXISTS idx_user_segment_profiles_user_role 
  ON user_segment_profiles(user_role);

COMMENT ON TABLE user_segment_profiles IS 
  'User demographic and role segmentation. Auto-created on auth.users signup. Segment auto-detected from email domain.';

-- ============================================================================
-- 2. PLATFORM_CONNECTIONS — OAuth token management
-- ============================================================================

CREATE TABLE IF NOT EXISTS platform_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Platform enum
  platform TEXT NOT NULL CHECK (platform IN (
    'x', 'linkedin', 'instagram', 'tiktok', 'youtube', 'facebook',
    'discord', 'telegram', 'reddit', 'email'
  )),
  
  -- OAuth tokens (encrypted bytea)
  oauth_token BYTEA NOT NULL,
  refresh_token BYTEA,
  expires_at TIMESTAMP WITH TIME ZONE,
  
  -- Rate limiting config per platform
  rate_limit_config JSONB DEFAULT '{
    "requests_per_hour": 100,
    "requests_per_day": 1000,
    "burst_limit": 10
  }'::JSONB,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_user_platform UNIQUE (user_id, platform),
  CONSTRAINT valid_rate_config CHECK (
    rate_limit_config->>'requests_per_hour' IS NOT NULL
  )
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_platform_connections_user_id 
  ON platform_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_platform_connections_user_platform 
  ON platform_connections(user_id, platform);
CREATE INDEX IF NOT EXISTS idx_platform_connections_platform 
  ON platform_connections(platform);
CREATE INDEX IF NOT EXISTS idx_platform_connections_expires_at 
  ON platform_connections(expires_at) WHERE expires_at IS NOT NULL;

COMMENT ON TABLE platform_connections IS 
  'OAuth token storage (encrypted bytea) for social platform integrations. Includes rate limit configuration per platform.';

-- ============================================================================
-- 3. RLS (Row-Level Security) Policies
-- ============================================================================

ALTER TABLE user_segment_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_connections ENABLE ROW LEVEL SECURITY;

-- user_segment_profiles RLS
CREATE POLICY "Users can view own segment profile"
  ON user_segment_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update own segment profile"
  ON user_segment_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Service role full access to segments"
  ON user_segment_profiles FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- platform_connections RLS
CREATE POLICY "Users can view own platform connections"
  ON platform_connections FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own platform connections"
  ON platform_connections FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own platform connections"
  ON platform_connections FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own platform connections"
  ON platform_connections FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Service role full access to platforms"
  ON platform_connections FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- ============================================================================
-- 4. TRIGGER: Auto-create user_segment_profiles on auth.users INSERT
-- ============================================================================

CREATE OR REPLACE FUNCTION public.auto_create_user_segment_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _primary_segment TEXT;
  _email_domain TEXT;
BEGIN
  -- Extract email domain
  _email_domain := LOWER(split_part(NEW.email, '@', 2));
  
  -- Auto-detect segment from email domain
  _primary_segment := CASE
    WHEN _email_domain LIKE '%.gov.uy' THEN 'government'
    WHEN _email_domain LIKE '%.edu.uy' OR _email_domain LIKE '%.school.uy' THEN 'schools'
    WHEN _email_domain IN ('company.co', 'corp.com', 'ltd.com', 'inc.com') 
         OR _email_domain ~ '(co|ltd|inc)\.com\$' THEN 'enterprise'
    ELSE 'families'
  END;
  
  -- Insert into user_segment_profiles with detected segment
  INSERT INTO public.user_segment_profiles (
    user_id,
    primary_segment,
    secondary_segments,
    user_role,
    created_at,
    updated_at
  ) VALUES (
    NEW.id,
    _primary_segment,
    ARRAY[]::TEXT[],
    'individual',
    NOW(),
    NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    primary_segment = _primary_segment,
    updated_at = NOW();
  
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Log error but do not block signup
  RAISE WARNING 'auto_create_user_segment_profile failed for user %: % - %', 
    NEW.id, SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS on_auth_user_created_segment_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_segment_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_create_user_segment_profile();

COMMENT ON FUNCTION public.auto_create_user_segment_profile() IS
  'Auto-creates user_segment_profiles row on signup. Auto-detects segment from email domain (gov.uy→government, school.uy→schools, corporate domains→enterprise, else families).';

-- ============================================================================
-- 5. GRANTS
-- ============================================================================

REVOKE ALL ON public.user_segment_profiles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.user_segment_profiles TO authenticated;
GRANT ALL ON public.user_segment_profiles TO service_role;

REVOKE ALL ON public.platform_connections FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_connections TO authenticated;
GRANT ALL ON public.platform_connections TO service_role;

GRANT EXECUTE ON FUNCTION public.auto_create_user_segment_profile() TO service_role;
