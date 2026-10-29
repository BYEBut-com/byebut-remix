-- Migration: Fix Foreign Key Reference in device_unlock_tokens
-- Description: Correct the foreign key to reference child_devices instead of devices
-- This migration is for production databases where the table already exists with the wrong FK

-- Drop the existing foreign key constraint
ALTER TABLE device_unlock_tokens DROP CONSTRAINT IF EXISTS device_unlock_tokens_device_id_fkey;

-- Add the correct foreign key constraint referencing child_devices
ALTER TABLE device_unlock_tokens 
ADD CONSTRAINT device_unlock_tokens_device_id_fkey 
FOREIGN KEY (device_id) REFERENCES child_devices(device_id) ON DELETE CASCADE;

-- Update RLS policy to reference the correct table
DROP POLICY IF EXISTS "Device agents can view own tokens" ON device_unlock_tokens;

CREATE POLICY "Device agents can view own tokens"
  ON device_unlock_tokens FOR SELECT
  USING (
    device_id IN (
      SELECT device_id FROM child_devices 
      WHERE device_id = device_unlock_tokens.device_id
    )
  );

-- Comment the changes
COMMENT ON CONSTRAINT device_unlock_tokens_device_id_fkey ON device_unlock_tokens IS 'Foreign key reference to child_devices table (corrected from devices)';
