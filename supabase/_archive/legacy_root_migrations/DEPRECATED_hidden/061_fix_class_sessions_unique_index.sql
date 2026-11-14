-- Migration: Fix class_sessions unique constraint
-- Description: Replace unsafe CHECK constraint with safe UNIQUE INDEX for active sessions
-- This migration is for production databases where the table already exists

-- Drop the unsafe CHECK constraint
ALTER TABLE class_sessions DROP CONSTRAINT IF EXISTS only_one_active_session_per_classroom;

-- Create the safe UNIQUE INDEX
CREATE UNIQUE INDEX IF NOT EXISTS idx_class_sessions_one_active_per_classroom 
ON class_sessions(classroom_id) 
WHERE is_active = true;

-- Comment the change
COMMENT ON INDEX idx_class_sessions_one_active_per_classroom IS 'Guarantees only one active session per classroom (replaces unsafe CHECK constraint)';
