-- ============================================================================
-- BYEBUT LOCAL-FIRST - SEED DATA
-- PostgreSQL 13+ Compatible
-- ============================================================================
-- Description:
--   Initial seed data for local development and testing
--   Includes test users, organizations, and demo data
-- ============================================================================

-- ============================================================================
-- TEST USERS (Development only - REMOVE IN PRODUCTION)
-- ============================================================================

-- Test parent user 1
INSERT INTO users (email, password_hash, display_name, timezone, language, is_active)
VALUES (
    'parent@byebut.local',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5GyYwz5tF5HHm', -- bcrypt hash for 'TestPassword123!'
    'Test Parent',
    'America/Montevideo',
    'es',
    true
) ON CONFLICT (email) DO NOTHING;

-- Test parent user 2
INSERT INTO users (email, password_hash, display_name, timezone, language, is_active)
VALUES (
    'admin@byebut.local',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5GyYwz5tF5HHm', -- bcrypt hash for 'TestPassword123!'
    'Admin User',
    'America/Montevideo',
    'es',
    true
) ON CONFLICT (email) DO NOTHING;

-- ============================================================================
-- TEST ORGANIZATIONS
-- ============================================================================

-- Test organization 1
INSERT INTO organizations (name, slug, plan_tier, industry, size, country, timezone, is_active)
VALUES (
    'Test Organization',
    'test-org',
    'enterprise',
    'Education',
    50,
    'Uruguay',
    'America/Montevideo',
    true
) ON CONFLICT (slug) DO NOTHING;

-- Test organization 2 (Free tier)
INSERT INTO organizations (name, slug, plan_tier, industry, size, country, timezone, is_active)
VALUES (
    'Family Test',
    'family-test',
    'free',
    'Family',
    4,
    'Uruguay',
    'America/Montevideo',
    true
) ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- ORGANIZATION MEMBERS
-- ============================================================================

-- Add admin user to test organization as owner
INSERT INTO organization_members (org_id, user_id, role, accepted_at)
SELECT 
    o.id,
    u.id,
    'owner',
    NOW()
FROM organizations o, users u
WHERE o.slug = 'test-org' AND u.email = 'admin@byebut.local'
ON CONFLICT (org_id, user_id) DO NOTHING;

-- Add parent user to family test organization
INSERT INTO organization_members (org_id, user_id, role, accepted_at)
SELECT 
    o.id,
    u.id,
    'owner',
    NOW()
FROM organizations o, users u
WHERE o.slug = 'family-test' AND u.email = 'parent@byebut.local'
ON CONFLICT (org_id, user_id) DO NOTHING;

-- ============================================================================
-- TEST SUBSCRIPTIONS
-- ============================================================================

-- Free subscription for test parent
INSERT INTO subscriptions (user_id, plan_type, status, max_devices)
SELECT 
    u.id,
    'free',
    'active',
    5
FROM users u
WHERE u.email = 'parent@byebut.local'
ON CONFLICT (user_id) DO NOTHING;

-- Enterprise subscription for admin
INSERT INTO subscriptions (user_id, plan_type, status, max_devices)
SELECT 
    u.id,
    'enterprise',
    'active',
    100
FROM users u
WHERE u.email = 'admin@byebut.local'
ON CONFLICT (user_id) DO NOTHING;

-- ============================================================================
-- TEST DEVICES (Demo data)
-- ============================================================================

-- Add test devices for parent user
INSERT INTO devices (owner_user_id, device_id, device_name, device_type, status, registered_at)
SELECT 
    u.id,
    gen_random_uuid()::text,
    'Parent Phone',
    'android',
    'active',
    NOW() - INTERVAL '7 days'
FROM users u
WHERE u.email = 'parent@byebut.local'
ON CONFLICT (device_id) DO NOTHING;

-- Add another test device
INSERT INTO devices (owner_user_id, device_id, device_name, device_type, status, registered_at)
SELECT 
    u.id,
    gen_random_uuid()::text,
    'Family Tablet',
    'ios',
    'active',
    NOW() - INTERVAL '3 days'
FROM users u
WHERE u.email = 'parent@byebut.local'
ON CONFLICT (device_id) DO NOTHING;

-- ============================================================================
-- AUDIT LOG ENTRIES (Demo data)
-- ============================================================================

-- Add some initial audit log entries
INSERT INTO audit_log (user_id, event_type, event_timestamp, success, additional_metadata)
SELECT 
    u.id,
    'user_created',
    NOW() - INTERVAL '30 days',
    true,
    '{"source": "seed_migration"}'::jsonb
FROM users u
WHERE u.email = 'parent@byebut.local'
ON CONFLICT DO NOTHING;

INSERT INTO audit_log (user_id, event_type, event_timestamp, success, additional_metadata)
SELECT 
    u.id,
    'user_created',
    NOW() - INTERVAL '25 days',
    true,
    '{"source": "seed_migration"}'::jsonb
FROM users u
WHERE u.email = 'admin@byebut.local'
ON CONFLICT DO NOTHING;

-- ============================================================================
-- COMMENTS FOR DEVELOPERS
-- ============================================================================

COMMENT ON TABLE users IS 'SEED DATA: Contains test users. Password is "TestPassword123!" for all test users.';
COMMENT ON TABLE organizations IS 'SEED DATA: Contains test organizations for development.';
COMMENT ON TABLE devices IS 'SEED DATA: Contains sample devices for testing.';

-- ============================================================================
-- END OF MIGRATION 003
-- ============================================================================
