/**
 * Carbon Service — CO₂ Tracking, Verification, and NFT Eligibility
 * Task: 21.1 Implement generateVerificationHash, recordVerifiedCarbonSavings, and getCarbonNFTEligibility
 * Spec: .kiro/specs/monetization-revenue-streams/design.md §2.4 CarbonService
 * Requirements: 6.1, 6.2, 6.4
 */

import { z } from 'zod';
import { createHash } from 'crypto';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

/**
 * Constants for carbon savings thresholds
 */
export const CO2_LOG_THRESHOLD_GRAMS = 100; // Minimum to register a saving
export const CO2_NFT_THRESHOLD_GRAMS = 1000; // Minimum to mint a Carbon NFT (1 kg)

/**
 * Schema for carbon savings records
 * Validates structure before persisting to database
 */
export const CarbonSavingsSchema = z.object({
  device_id: z.string().min(1, 'device_id is required'),
  co2_grams_saved: z.number().nonnegative('co2_grams_saved must be >= 0'),
  kWh_saved: z.number().nonnegative('kWh_saved must be >= 0'),
  period_start: z.string().datetime('period_start must be valid ISO 8601 datetime'),
  period_end: z.string().datetime('period_end must be valid ISO 8601 datetime'),
  verification_hash: z
    .string()
    .regex(/^[a-f0-9]{64}$/, 'verification_hash must be valid SHA-256 hex'),
});

export type CarbonSavings = z.infer<typeof CarbonSavingsSchema>;

/**
 * Response type for NFT eligibility check
 */
export interface CarbonNFTEligibility {
  eligible: boolean;
  totalGrams: number;
  missingGrams: number;
}

/**
 * Generates a deterministic SHA-256 hash for a carbon savings record.
 *
 * The hash is computed from device_id, co2_grams_saved, period_start, and period_end
 * to create a cryptographically verifiable fingerprint of the savings event.
 * This enables verification that the record has not been tampered with post-creation.
 *
 * **Invariant (Property 22):** For any identical set of inputs, the hash MUST be identical.
 * This is guaranteed by SHA-256 determinism.
 *
 * **Formula:** SHA256(deviceId:co2Grams:periodStart:periodEnd)
 *
 * @param deviceId - The device that generated the savings
 * @param co2Grams - CO₂ saved in grams (must be >= 0)
 * @param periodStart - ISO 8601 datetime string marking start of period
 * @param periodEnd - ISO 8601 datetime string marking end of period
 * @returns 64-character hexadecimal SHA-256 hash
 *
 * @example
 * const hash = generateVerificationHash('device-123', 1500, '2026-09-01T00:00:00Z', '2026-09-02T00:00:00Z');
 * // => 'a1b2c3d4e5f6...' (64 hex chars)
 */
export function generateVerificationHash(
  deviceId: string,
  co2Grams: number,
  periodStart: string,
  periodEnd: string
): string {
  // Construct deterministic payload: device_id:co2_grams:period_start:period_end
  const payload = `${deviceId}:${co2Grams}:${periodStart}:${periodEnd}`;

  // Compute SHA-256 hash and return as hexadecimal string
  return createHash('sha256').update(payload).digest('hex');
}

/**
 * Records verified carbon savings when the accumulated amount exceeds the logging threshold.
 *
 * **Threshold enforcement (Property 8—carbon variant):**
 * - If `co2GramsSaved < CO2_LOG_THRESHOLD_GRAMS (100)`, the function returns silently (no insert).
 * - If `co2GramsSaved >= 100`, exactly one record is inserted into `carbon_savings_log`.
 *
 * **Data flow:**
 * 1. Validate all inputs conform to CarbonSavingsSchema (Zod)
 * 2. Generate verification_hash via generateVerificationHash()
 * 3. Construct full record and validate against schema
 * 4. Insert into Supabase `carbon_savings_log` table via supabaseAdmin
 * 5. Log success or error accordingly
 *
 * **Error handling:**
 * - If Supabase insert fails, logs error and throws descriptive Error
 * - Does NOT retry; caller is responsible for retry logic if needed
 * - ZodError details are included in thrown error for debugging
 *
 * @param deviceId - The device_id from devices_unified
 * @param co2GramsSaved - CO₂ saved in grams (nonnegative)
 * @param kWhSaved - kWh saved (nonnegative)
 * @param periodStart - Date marking the start of the measurement period
 * @param periodEnd - Date marking the end of the measurement period
 * @throws Error if co2GramsSaved >= threshold but insert fails; silently returns if threshold not met
 *
 * **Requirements:** 6.2 (from spec: "When the Device Agent reports metrics and calculation of CO₂
 * savings supera 100 grams accumulated, THE Carbon Service SHALL register in carbon_savings_log")
 *
 * @example
 * // Device accumulated 150g CO₂ savings — will be recorded
 * await recordVerifiedCarbonSavings(
 *   'device-abc123',
 *   150,  // 150 grams (exceeds 100g threshold)
 *   0.045,
 *   new Date('2026-09-01T00:00:00Z'),
 *   new Date('2026-09-02T00:00:00Z')
 * );
 *
 * @example
 * // Device accumulated only 50g CO₂ savings — will NOT be recorded (below threshold)
 * await recordVerifiedCarbonSavings(
 *   'device-xyz789',
 *   50,  // 50 grams (below 100g threshold)
 *   0.015,
 *   new Date('2026-09-01T00:00:00Z'),
 *   new Date('2026-09-02T00:00:00Z')
 * );
 * // Returns silently; no error, no record inserted
 */
export async function recordVerifiedCarbonSavings(
  deviceId: string,
  co2GramsSaved: number,
  kWhSaved: number,
  periodStart: Date,
  periodEnd: Date
): Promise<void> {
  // Threshold check: if below minimum, exit silently
  if (co2GramsSaved < CO2_LOG_THRESHOLD_GRAMS) {
    logger.debug('[CarbonService] Savings below threshold, not recording', {
      deviceId,
      co2GramsSaved,
      threshold: CO2_LOG_THRESHOLD_GRAMS,
    });
    return;
  }

  // Generate verification hash
  const hash = generateVerificationHash(
    deviceId,
    co2GramsSaved,
    periodStart.toISOString(),
    periodEnd.toISOString()
  );

  // Construct record
  const record: CarbonSavings = {
    device_id: deviceId,
    co2_grams_saved: co2GramsSaved,
    kWh_saved: kWhSaved,
    period_start: periodStart.toISOString(),
    period_end: periodEnd.toISOString(),
    verification_hash: hash,
  };

  // Validate against schema
  const validated = CarbonSavingsSchema.parse(record);

  // Insert into Supabase
  const { error } = await supabaseAdmin.from('carbon_savings_log').insert(validated);

  if (error) {
    logger.error('[CarbonService] Failed to record carbon savings', {
      error,
      deviceId,
      co2GramsSaved,
    });
    throw new Error(`carbon_savings_log insert failed: ${error.message}`);
  }

  logger.info('[CarbonService] Carbon savings recorded', {
    deviceId,
    co2GramsSaved,
    verificationHash: hash,
  });
}

/**
 * Checks if a device has accumulated enough CO₂ savings to be eligible for Carbon NFT minting.
 *
 * **Eligibility criteria (Property 9—carbon NFT variant):**
 * - Sum all `co2_grams_saved` from `carbon_savings_log` for the given device_id
 * - If total >= CO2_NFT_THRESHOLD_GRAMS (1000 grams = 1 kg), eligible = true
 * - Otherwise, eligible = false
 * - Additionally, verify that the device itself is NOT retired
 *
 * **Return object:**
 * - `eligible`: boolean indicating whether threshold is met and device is active
 * - `totalGrams`: total accumulated CO₂ saved for this device
 * - `missingGrams`: amount needed to reach threshold (0 if already eligible)
 *
 * **Data source:**
 * - Queries `carbon_savings_log` for all records matching the device_id
 * - Sums the `co2_grams_saved` column
 * - Queries `devices_unified` to verify device is not retired/inactive
 *
 * **Error handling:**
 * - Database query errors are logged and rethrown (caller handles escalation)
 * - If device does not exist, treat as ineligible (returns eligible=false)
 * - Missing records in carbon_savings_log are treated as 0 savings
 *
 * @param userId - The user_id from auth.users (used for RLS context; may not be needed for log queries)
 * @param deviceId - The device_id from devices_unified
 * @returns CarbonNFTEligibility object with eligibility status and grams
 * @throws Error if database queries fail
 *
 * **Requirements:** 6.4 (from spec: "THE Carbon Service SHALL convert savings >= 1kg via NFT flow")
 *
 * @example
 * // Device has accumulated 1200 grams — eligible for minting
 * const result = await getCarbonNFTEligibility('user-123', 'device-abc');
 * // => { eligible: true, totalGrams: 1200, missingGrams: 0 }
 *
 * @example
 * // Device has accumulated only 500 grams — not yet eligible
 * const result = await getCarbonNFTEligibility('user-456', 'device-xyz');
 * // => { eligible: false, totalGrams: 500, missingGrams: 500 }
 */
export async function getCarbonNFTEligibility(
  userId: string,
  deviceId: string
): Promise<CarbonNFTEligibility> {
  // Query carbon_savings_log for total savings
  const { data: savingsData, error: savingsError } = await supabaseAdmin
    .from('carbon_savings_log')
    .select('co2_grams_saved')
    .eq('device_id', deviceId);

  if (savingsError) {
    logger.error('[CarbonService] Failed to query carbon savings', {
      error: savingsError,
      deviceId,
    });
    throw new Error(`carbon_savings_log query failed: ${savingsError.message}`);
  }

  // Calculate total grams
  const totalGrams = (savingsData || []).reduce((sum, record) => sum + record.co2_grams_saved, 0);

  // Verify device exists and is not retired
  const { data: deviceData, error: deviceError } = await supabaseAdmin
    .from('devices_unified')
    .select('id, is_retired')
    .eq('device_id', deviceId)
    .eq('user_id', userId)
    .single();

  if (deviceError || !deviceData) {
    logger.warn('[CarbonService] Device not found or query failed', {
      deviceId,
      userId,
      error: deviceError,
    });
    // Device does not exist → ineligible
    return {
      eligible: false,
      totalGrams,
      missingGrams: Math.max(0, CO2_NFT_THRESHOLD_GRAMS - totalGrams),
    };
  }

  // Check device is not retired
  const isDeviceRetired = deviceData.is_retired === true;

  // Determine eligibility
  const eligible = totalGrams >= CO2_NFT_THRESHOLD_GRAMS && !isDeviceRetired;
  const missingGrams = eligible ? 0 : Math.max(0, CO2_NFT_THRESHOLD_GRAMS - totalGrams);

  return {
    eligible,
    totalGrams,
    missingGrams,
  };
}
