-- Migration: 022_privacy_storage_modes.sql
-- Description: Adds privacy storage modes (local-first, cloud-sync, hybrid) for profiles and child devices.
-- Purpose: Supports Zero-Trust local-first operation for educational tenders (Plan Ceibal) and privacy-conscious users.

BEGIN;

-- Create enum type for storage mode if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'storage_mode_type') THEN
    CREATE TYPE storage_mode_type AS ENUM ('local', 'cloud', 'hybrid');
  END IF;
END $$;

-- Add storage_mode column to profiles table if it exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'storage_mode') THEN
      ALTER TABLE public.profiles ADD COLUMN storage_mode storage_mode_type DEFAULT 'cloud';
    END IF;
  END IF;
END $$;

-- Add storage_mode column to child_devices table if it exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'child_devices') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'child_devices' AND column_name = 'storage_mode') THEN
      ALTER TABLE public.child_devices ADD COLUMN storage_mode storage_mode_type DEFAULT 'cloud';
    END IF;
  END IF;
END $$;

-- Add local_encryption_enabled column to profiles for Local-First Zero-Trust data encryption
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'local_encryption_enabled') THEN
      ALTER TABLE public.profiles ADD COLUMN local_encryption_enabled BOOLEAN DEFAULT FALSE;
    END IF;
  END IF;
END $$;

COMMIT;
