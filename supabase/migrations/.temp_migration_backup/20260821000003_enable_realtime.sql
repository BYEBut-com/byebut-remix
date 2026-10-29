-- Supabase Realtime Configuration
-- Migration: 20260821000003_enable_realtime.sql
-- Description: Enables Realtime for real-time notifications on key tables

-- ==========================================
-- ENABLE REALTIME ON KEY TABLES
-- ==========================================

-- Enable realtime on profiles for user presence
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'profiles'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE profiles;
        RAISE NOTICE 'Added profiles to realtime publication';
    ELSE
        RAISE NOTICE 'profiles already in realtime publication';
    END IF;
END $$;

-- Enable realtime on devices for device status updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'devices'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE devices;
        RAISE NOTICE 'Added devices to realtime publication';
    ELSE
        RAISE NOTICE 'devices already in realtime publication';
    END IF;
END $$;

-- Enable realtime on children for child activity updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'children'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE children;
        RAISE NOTICE 'Added children to realtime publication';
    ELSE
        RAISE NOTICE 'children already in realtime publication';
    END IF;
END $$;

-- Enable realtime on rules for rule changes
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'rules'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE rules;
        RAISE NOTICE 'Added rules to realtime publication';
    ELSE
        RAISE NOTICE 'rules already in realtime publication';
    END IF;
END $$;

-- Enable realtime on curfew_configs for curfew updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'curfew_configs'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE curfew_configs;
        RAISE NOTICE 'Added curfew_configs to realtime publication';
    ELSE
        RAISE NOTICE 'curfew_configs already in realtime publication';
    END IF;
END $$;

-- Enable realtime on notifications for real-time notifications
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'notifications'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
        RAISE NOTICE 'Added notifications to realtime publication';
    ELSE
        RAISE NOTICE 'notifications already in realtime publication';
    END IF;
END $$;

-- Enable realtime on family_challenges for gamification updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'family_challenges'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE family_challenges;
        RAISE NOTICE 'Added family_challenges to realtime publication';
    ELSE
        RAISE NOTICE 'family_challenges already in realtime publication';
    END IF;
END $$;

-- Enable realtime on xp_transactions for XP updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'xp_transactions'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE xp_transactions;
        RAISE NOTICE 'Added xp_transactions to realtime publication';
    ELSE
        RAISE NOTICE 'xp_transactions already in realtime publication';
    END IF;
END $$;

-- Enable realtime on organizations for enterprise updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'organizations'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE organizations;
        RAISE NOTICE 'Added organizations to realtime publication';
    ELSE
        RAISE NOTICE 'organizations already in realtime publication';
    END IF;
END $$;

-- Enable realtime on organization_members for membership changes
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'organization_members'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE organization_members;
        RAISE NOTICE 'Added organization_members to realtime publication';
    ELSE
        RAISE NOTICE 'organization_members already in realtime publication';
    END IF;
END $$;

-- Enable realtime on carbon_metrics for Carbon Engine updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'carbon_metrics'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE carbon_metrics;
        RAISE NOTICE 'Added carbon_metrics to realtime publication';
    ELSE
        RAISE NOTICE 'carbon_metrics already in realtime publication';
    END IF;
END $$;

-- Enable realtime on carbon_credits for credit updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'carbon_credits'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE carbon_credits;
        RAISE NOTICE 'Added carbon_credits to realtime publication';
    ELSE
        RAISE NOTICE 'carbon_credits already in realtime publication';
    END IF;
END $$;

-- Enable realtime on esg_scores for ESG score updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'esg_scores'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE esg_scores;
        RAISE NOTICE 'Added esg_scores to realtime publication';
    ELSE
        RAISE NOTICE 'esg_scores already in realtime publication';
    END IF;
END $$;

-- Enable realtime on audit_logs for compliance monitoring
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'audit_logs'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_publication_tables 
            WHERE pubname = 'supabase_realtime' AND tablename = 'audit_logs'
        ) THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE audit_logs;
            RAISE NOTICE 'Added audit_logs to realtime publication';
        ELSE
            RAISE NOTICE 'audit_logs already in realtime publication';
        END IF;
    ELSE
        RAISE NOTICE 'audit_logs table does not exist, skipping';
    END IF;
END $$;

-- ==========================================
-- REALTIME FILTERS (ROW LEVEL SECURITY FOR REALTIME)
-- ==========================================

-- Set replica identity for key tables (only if table exists)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
        ALTER TABLE profiles REPLICA IDENTITY FULL;
        RAISE NOTICE 'Set REPLICA IDENTITY FULL on profiles';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'devices') THEN
        ALTER TABLE devices REPLICA IDENTITY FULL;
        RAISE NOTICE 'Set REPLICA IDENTITY FULL on devices';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'children') THEN
        ALTER TABLE children REPLICA IDENTITY FULL;
        RAISE NOTICE 'Set REPLICA IDENTITY FULL on children';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'notifications') THEN
        ALTER TABLE notifications REPLICA IDENTITY FULL;
        RAISE NOTICE 'Set REPLICA IDENTITY FULL on notifications';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'organizations') THEN
        ALTER TABLE organizations REPLICA IDENTITY FULL;
        RAISE NOTICE 'Set REPLICA IDENTITY FULL on organizations';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'carbon_metrics') THEN
        ALTER TABLE carbon_metrics REPLICA IDENTITY FULL;
        RAISE NOTICE 'Set REPLICA IDENTITY FULL on carbon_metrics';
    END IF;
END $$;
