-- Migration: Create carbon_emissions_factors and carbon_savings_log tables
-- Purpose: Support carbon tracking, NFT eligibility, and lifecycle requirements 6.1, 6.2
-- Date: 2026-09-04
-- Validates Requirements: 6.1, 6.2

-- ===================================
-- 1. carbon_emission_factors table
-- ===================================
-- Stores regional carbon emission factors used to calculate CO2 impact
-- from device energy consumption. Values fetched from Electricity Maps
-- or fallback to IEA World Average.

CREATE TABLE carbon_emission_factors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  region_code     TEXT NOT NULL UNIQUE,  -- ISO 3166-1 alpha-2 code or 'DEFAULT'
  kg_per_kWh      NUMERIC(8,6) NOT NULL CHECK (kg_per_kWh > 0),
  source          TEXT,                  -- Source of the data (e.g., 'IEA World Average 2023')
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for region lookups
CREATE INDEX carbon_emission_factors_region_code_idx ON carbon_emission_factors(region_code);

-- Insert default global factor per design §3.1
INSERT INTO carbon_emission_factors (region_code, kg_per_kWh, source, updated_at)
VALUES ('DEFAULT', 0.233, 'IEA World Average 2023', now())
ON CONFLICT (region_code) DO NOTHING;

-- ===================================
-- 2. carbon_savings_log table
-- ===================================
-- Tracks verified CO2 savings per device and period.
-- Requirements 6.1: device agent supplies aggregated (co2_grams_saved, kWh_saved)
-- without raw telemetry in local/hybrid storage modes.
-- Requirements 6.2: only records inserted when co2_grams_saved >= 100g (threshold).
-- No RLS: device agent writes via service_role key.

CREATE TABLE carbon_savings_log (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id         TEXT NOT NULL,                                    -- FK to devices_unified.device_id
  co2_grams_saved   NUMERIC(12,4) NOT NULL CHECK (co2_grams_saved >= 0),
  kWh_saved         NUMERIC(12,6) NOT NULL CHECK (kWh_saved >= 0),
  period_start      TIMESTAMPTZ NOT NULL,
  period_end        TIMESTAMPTZ NOT NULL,
  verification_hash TEXT NOT NULL UNIQUE,                             -- SHA-256 deterministic hash
  used_for_nft      BOOLEAN DEFAULT false,                            -- True when converted to NFT
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  
  -- Constraint: period must be ordered
  CONSTRAINT carbon_period_order CHECK (period_end > period_start)
);

-- Indexes for efficient queries
CREATE INDEX carbon_savings_log_device_id_idx ON carbon_savings_log(device_id);
CREATE INDEX carbon_savings_log_created_at_idx ON carbon_savings_log(created_at);
CREATE INDEX carbon_savings_log_verification_hash_idx ON carbon_savings_log(verification_hash);
CREATE INDEX carbon_savings_log_used_for_nft_idx ON carbon_savings_log(used_for_nft);

-- ===================================
-- 3. Add foreign key to devices_unified (if table exists)
-- ===================================
-- This constraint enforces data integrity: all records must reference
-- a valid device registered in the system.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables 
             WHERE table_name = 'devices_unified' AND table_schema = 'public') THEN
    ALTER TABLE carbon_savings_log 
    ADD CONSTRAINT carbon_savings_log_device_id_fk 
    FOREIGN KEY (device_id) REFERENCES devices_unified(device_id) ON DELETE CASCADE;
  END IF;
END
$$;

-- ===================================
-- 4. Grants for service_role
-- ===================================
-- Device agent (via service_role) can insert and read carbon logs.
-- End users (via auth.users) cannot directly write, but can read via view (see next section).

GRANT SELECT, INSERT ON carbon_savings_log TO service_role;
GRANT SELECT ON carbon_emission_factors TO service_role;

-- ===================================
-- 5. Summary of security model
-- ===================================
-- - carbon_emission_factors: global reference data; no RLS required
-- - carbon_savings_log: no user-facing RLS at table level
--   (user access controlled via dedicated API endpoint that applies
--    row-level visibility logic in application layer)
-- - Device agent uses service_role key to write heartbeat data
--
-- Property P8 (design §8): recordVerifiedCarbonSavings() only inserts
-- when co2_grams_saved >= 100 (CO2_LOG_THRESHOLD_GRAMS); constraint
-- enforced in application layer via Zod validation before INSERT.
--
-- Property P9 (design §8): getCarbonNFTEligibility() sums co2_grams_saved
-- for a device; only eligible if total >= 1000g (CO2_NFT_THRESHOLD_GRAMS).
