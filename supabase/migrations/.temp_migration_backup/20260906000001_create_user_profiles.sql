-- Migration: Create user_profiles table for onboarding tracking
-- Purpose: Track whether users have completed the onboarding wizard
-- Used in: Production MVP Blockers - Onboarding flow (Tasks 19-25)
-- Date: 2026-09-06

-- Create user_profiles table
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  onboarding_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Add comment for documentation
COMMENT ON TABLE user_profiles IS 'Tracks user onboarding completion status and related profile metadata';
COMMENT ON COLUMN user_profiles.user_id IS 'Foreign key to auth.users, one profile per user';
COMMENT ON COLUMN user_profiles.onboarding_completed_at IS 'Timestamp when user completed onboarding wizard (NULL if not completed)';
COMMENT ON COLUMN user_profiles.created_at IS 'Profile creation timestamp';

-- Enable Row Level Security
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can view their own profile
CREATE POLICY "Users can view own profile"
  ON user_profiles FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policy: Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON user_profiles FOR UPDATE
  USING (auth.uid() = user_id);

-- RLS Policy: Users can insert their own profile
CREATE POLICY "Users can insert own profile"
  ON user_profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Create index for faster lookups by user_id (implicit via PRIMARY KEY)
-- No additional index needed - PRIMARY KEY constraint creates index automatically

-- Grant permissions (following existing pattern from consolidated_schema migrations)
-- Note: RLS policies will enforce access control, these grants enable the queries
GRANT SELECT, INSERT, UPDATE ON user_profiles TO authenticated;
GRANT SELECT ON user_profiles TO service_role;
