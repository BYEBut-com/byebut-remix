/**
 * CO2 Real Sources with IPCC 2023 Data
 * 
 * Adds regional grid intensity, energy consumption, and calculation method tracking
 * to carbon_logs table for accurate ESG certificate generation.
 * 
 * Based on:
 * - IPCC 2023 AR6 Synthesis Report (grid carbon intensity per region)
 * - Device energy consumption standards (watts by device type)
 * - Regional electricity mix data (ENTSOE for EU, EIA for US)
 */

-- Add columns to carbon_logs for real source tracking
ALTER TABLE carbon_logs
ADD COLUMN IF NOT EXISTS region TEXT DEFAULT 'global' CONSTRAINT region_length CHECK (char_length(region) <= 10),
ADD COLUMN IF NOT EXISTS device_type TEXT CONSTRAINT device_type_check CHECK (device_type IN ('phone', 'tablet', 'computer', 'smart_tv', 'console', 'unknown')),
ADD COLUMN IF NOT EXISTS energy_consumed_wh NUMERIC CONSTRAINT energy_positive CHECK (energy_consumed_wh > 0),
ADD COLUMN IF NOT EXISTS grid_intensity_g_co2_kwh NUMERIC CONSTRAINT grid_intensity_positive CHECK (grid_intensity_g_co2_kwh > 0),
ADD COLUMN IF NOT EXISTS calculation_method TEXT CONSTRAINT calc_method_check CHECK (calculation_method IN ('ipcc_2023', 'regional_grid', 'device_estimate', 'unknown')),
ADD COLUMN IF NOT EXISTS data_source TEXT DEFAULT 'byebeautonomous';

-- Create index for regional queries (common for ESG reporting)
CREATE INDEX IF NOT EXISTS idx_carbon_logs_region ON carbon_logs(region);

-- Create index for device type + region (for fleet-level calculations)
CREATE INDEX IF NOT EXISTS idx_carbon_logs_device_region ON carbon_logs(device_type, region);

-- Create index for calculation method (for audit trails)
CREATE INDEX IF NOT EXISTS idx_carbon_logs_method ON carbon_logs(calculation_method);

-- Update RLS policies to allow reading by user (if not already exists)
-- This ensures users can see their own CO2 calculations
ALTER TABLE carbon_logs ENABLE ROW LEVEL SECURITY;

-- Create policy for users to view their own carbon logs
DROP POLICY IF EXISTS "Users can view own carbon logs" ON carbon_logs;
CREATE POLICY "Users can view own carbon logs" ON carbon_logs
  FOR SELECT
  USING (user_id = auth.uid());

-- Create policy for authenticated users to insert their carbon logs
DROP POLICY IF EXISTS "Users can insert own carbon logs" ON carbon_logs;
CREATE POLICY "Users can insert own carbon logs" ON carbon_logs
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Comment on new columns for documentation
COMMENT ON COLUMN carbon_logs.region IS 'ISO 3166-1 alpha-2 region code (e.g., ES, US, EU) or "global" default';
COMMENT ON COLUMN carbon_logs.device_type IS 'Device type for energy consumption estimation';
COMMENT ON COLUMN carbon_logs.energy_consumed_wh IS 'Actual or estimated energy consumed in watt-hours';
COMMENT ON COLUMN carbon_logs.grid_intensity_g_co2_kwh IS 'Regional grid carbon intensity in grams CO2 per kilowatt-hour (from IPCC 2023)';
COMMENT ON COLUMN carbon_logs.calculation_method IS 'Method used for CO2 calculation (IPCC 2023, regional grid data, device estimate, or unknown)';
COMMENT ON COLUMN carbon_logs.data_source IS 'Data source attribution (e.g., ENTSOE, EIA, IPCC, byebeautonomous)';
