-- Migration: Add enforcement_status to devices table
-- Description: Tracks the current enforcement state for each device (unlocked/locked/pending)
-- This field is updated when LOCK_DEVICE decisions are executed or when parents pause/resume devices

-- Add enforcement_status column to devices table
ALTER TABLE devices 
ADD COLUMN IF NOT EXISTS enforcement_status VARCHAR(20) DEFAULT 'unlocked';

-- Add constraint to ensure only valid values
ALTER TABLE devices 
ADD CONSTRAINT enforcement_status_valid 
CHECK (enforcement_status IN ('unlocked', 'locked', 'pending'));

-- Add index for fast filtering by enforcement status
CREATE INDEX IF NOT EXISTS idx_devices_enforcement_status ON devices(enforcement_status);

-- Add comment
COMMENT ON COLUMN devices.enforcement_status IS 'Current enforcement state: unlocked (device can access internet), locked (device is blocked), pending (transition state)';
COMMENT ON CONSTRAINT enforcement_status_valid ON devices IS 'Ensures enforcement_status is one of: unlocked, locked, pending';

-- Set default value for existing devices
UPDATE devices 
SET enforcement_status = 'unlocked' 
WHERE enforcement_status IS NULL;
