-- ============================================================================
-- API ROLE GRANTS (local-first parity with Supabase hosted defaults)
-- ============================================================================
-- Hosted Supabase grants ALL on public-schema objects to anon,
-- authenticated and service_role via default privileges; RLS policies do the
-- actual row-level protection. Some tables created by the staging baseline
-- lack these grants, so PostgREST returns 42501 even for service_role.
-- This migration restores the standard grant surface idempotently.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public
    TO anon, authenticated, service_role;

GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public
    TO anon, authenticated, service_role;

GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public
    TO anon, authenticated, service_role;

-- Future objects created by postgres get the same surface automatically.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL PRIVILEGES ON TABLES TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL PRIVILEGES ON SEQUENCES TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL PRIVILEGES ON FUNCTIONS TO anon, authenticated, service_role;
