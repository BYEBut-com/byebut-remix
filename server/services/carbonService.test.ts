/**
 * Carbon Service Tests
 * Task: 21.1 Implement generateVerificationHash, recordVerifiedCarbonSavings, and getCarbonNFTEligibility
 * Spec: .kiro/specs/monetization-revenue-streams/design.md §2.4 CarbonService
 * Requirements: 6.1, 6.2, 6.4
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  generateVerificationHash,
  recordVerifiedCarbonSavings,
  getCarbonNFTEligibility,
  CO2_LOG_THRESHOLD_GRAMS,
  CO2_NFT_THRESHOLD_GRAMS,
  CarbonSavingsSchema,
} from './carbonService.js';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

// Mock dependencies
vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(),
  },
}));

vi.mock('./logger.js', () => ({
  default: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('CarbonService', () => {
  // ─────────────────────────────────────────────────────────────────────────
  // Tests for generateVerificationHash (pure function, no mocking needed)
  // ─────────────────────────────────────────────────────────────────────────

  describe('generateVerificationHash', () => {
    it('should return a valid SHA-256 hash (64 hex characters)', () => {
      const hash = generateVerificationHash(
        'device-123',
        1500,
        '2026-09-01T00:00:00Z',
        '2026-09-02T00:00:00Z'
      );

      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should be deterministic: identical inputs produce identical output', () => {
      const inputs = [
        'device-abc',
        150,
        '2026-09-01T00:00:00Z',
        '2026-09-02T00:00:00Z',
      ] as const;

      const hash1 = generateVerificationHash(...inputs);
      const hash2 = generateVerificationHash(...inputs);

      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different inputs', () => {
      const hash1 = generateVerificationHash(
        'device-123',
        150,
        '2026-09-01T00:00:00Z',
        '2026-09-02T00:00:00Z'
      );

      const hash2 = generateVerificationHash(
        'device-456', // different device_id
        150,
        '2026-09-01T00:00:00Z',
        '2026-09-02T00:00:00Z'
      );

      expect(hash1).not.toBe(hash2);
    });

    it('should produce different hashes for different CO2 amounts', () => {
      const hash1 = generateVerificationHash(
        'device-123',
        150,
        '2026-09-01T00:00:00Z',
        '2026-09-02T00:00:00Z'
      );

      const hash2 = generateVerificationHash(
        'device-123',
        200, // different co2_grams
        '2026-09-01T00:00:00Z',
        '2026-09-02T00:00:00Z'
      );

      expect(hash1).not.toBe(hash2);
    });

    it('should produce different hashes for different timestamps', () => {
      const hash1 = generateVerificationHash(
        'device-123',
        150,
        '2026-09-01T00:00:00Z',
        '2026-09-02T00:00:00Z'
      );

      const hash2 = generateVerificationHash(
        'device-123',
        150,
        '2026-09-01T12:00:00Z', // different start time
        '2026-09-02T00:00:00Z'
      );

      expect(hash1).not.toBe(hash2);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Tests for recordVerifiedCarbonSavings (Property 8—carbon variant)
  // ─────────────────────────────────────────────────────────────────────────

  describe('recordVerifiedCarbonSavings', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    afterEach(() => {
      vi.clearAllMocks();
    });

    it('should NOT insert when co2GramsSaved < threshold (100g)', async () => {
      const mockFrom = vi.fn().mockReturnValue({
        insert: vi.fn(),
      });
      (supabaseAdmin.from as any).mockImplementation(mockFrom);

      // Below threshold
      await recordVerifiedCarbonSavings(
        'device-123',
        50, // Below CO2_LOG_THRESHOLD_GRAMS (100)
        0.015,
        new Date('2026-09-01T00:00:00Z'),
        new Date('2026-09-02T00:00:00Z')
      );

      // Should NOT have called supabaseAdmin.from() for insert
      expect(mockFrom).not.toHaveBeenCalledWith('carbon_savings_log');
      expect(logger.debug).toHaveBeenCalled();
    });

    it('Property 8 (carbon): should insert exactly 1 record when co2GramsSaved >= 100g', async () => {
      const mockInsert = vi.fn().mockResolvedValue({ data: null, error: null });
      const mockFrom = vi.fn().mockReturnValue({
        insert: mockInsert,
      });
      (supabaseAdmin.from as any).mockImplementation(mockFrom);

      await recordVerifiedCarbonSavings(
        'device-123',
        150, // >= CO2_LOG_THRESHOLD_GRAMS
        0.045,
        new Date('2026-09-01T00:00:00Z'),
        new Date('2026-09-02T00:00:00Z')
      );

      // Should have called supabaseAdmin.from('carbon_savings_log')
      expect(mockFrom).toHaveBeenCalledWith('carbon_savings_log');

      // Should have called insert() exactly once
      expect(mockInsert).toHaveBeenCalledTimes(1);

      // The inserted record should have the structure we expect
      const insertedRecord = mockInsert.mock.calls[0][0];
      expect(insertedRecord).toMatchObject({
        device_id: 'device-123',
        co2_grams_saved: 150,
        kWh_saved: 0.045,
      });
      expect(insertedRecord.verification_hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should throw error if Supabase insert fails', async () => {
      const mockInsert = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Database error' },
      });
      const mockFrom = vi.fn().mockReturnValue({
        insert: mockInsert,
      });
      (supabaseAdmin.from as any).mockImplementation(mockFrom);

      const promise = recordVerifiedCarbonSavings(
        'device-123',
        150,
        0.045,
        new Date('2026-09-01T00:00:00Z'),
        new Date('2026-09-02T00:00:00Z')
      );

      await expect(promise).rejects.toThrow('carbon_savings_log insert failed');
      expect(logger.error).toHaveBeenCalled();
    });

    it('should include verification_hash in the record', async () => {
      const mockInsert = vi.fn().mockResolvedValue({ data: null, error: null });
      const mockFrom = vi.fn().mockReturnValue({
        insert: mockInsert,
      });
      (supabaseAdmin.from as any).mockImplementation(mockFrom);

      const periodStart = new Date('2026-09-01T00:00:00Z');
      const periodEnd = new Date('2026-09-02T00:00:00Z');

      await recordVerifiedCarbonSavings(
        'device-123',
        150,
        0.045,
        periodStart,
        periodEnd
      );

      const insertedRecord = mockInsert.mock.calls[0][0];

      // Verification hash should match the deterministic hash
      const expectedHash = generateVerificationHash(
        'device-123',
        150,
        periodStart.toISOString(),
        periodEnd.toISOString()
      );

      expect(insertedRecord.verification_hash).toBe(expectedHash);
    });

    it('should handle edge case: exactly at threshold (100g)', async () => {
      const mockInsert = vi.fn().mockResolvedValue({ data: null, error: null });
      const mockFrom = vi.fn().mockReturnValue({
        insert: mockInsert,
      });
      (supabaseAdmin.from as any).mockImplementation(mockFrom);

      await recordVerifiedCarbonSavings(
        'device-123',
        100, // Exactly at CO2_LOG_THRESHOLD_GRAMS
        0.03,
        new Date('2026-09-01T00:00:00Z'),
        new Date('2026-09-02T00:00:00Z')
      );

      // Should insert
      expect(mockInsert).toHaveBeenCalledTimes(1);
    });

    it('should handle edge case: just below threshold (99g)', async () => {
      const mockInsert = vi.fn().mockResolvedValue({ data: null, error: null });
      const mockFrom = vi.fn().mockReturnValue({
        insert: mockInsert,
      });
      (supabaseAdmin.from as any).mockImplementation(mockFrom);

      await recordVerifiedCarbonSavings(
        'device-123',
        99, // Just below CO2_LOG_THRESHOLD_GRAMS
        0.03,
        new Date('2026-09-01T00:00:00Z'),
        new Date('2026-09-02T00:00:00Z')
      );

      // Should NOT insert
      expect(mockInsert).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Tests for getCarbonNFTEligibility (Property 9—carbon NFT variant)
  // ─────────────────────────────────────────────────────────────────────────

  describe('getCarbonNFTEligibility', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    afterEach(() => {
      vi.clearAllMocks();
    });

    it('Property 9: should return eligible=false when totalGrams < 1000g (threshold)', async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          data: [
            { co2_grams_saved: 500 },
            { co2_grams_saved: 400 },
          ],
          error: null,
        }),
      });

      const mockSelectDevice = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { id: 'uuid-123', is_retired: false },
              error: null,
            }),
          }),
        }),
      });

      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'carbon_savings_log') {
          return { select: mockSelect };
        }
        if (table === 'devices_unified') {
          return { select: mockSelectDevice };
        }
      });

      const result = await getCarbonNFTEligibility('user-123', 'device-abc');

      expect(result.eligible).toBe(false);
      expect(result.totalGrams).toBe(900); // 500 + 400
      expect(result.missingGrams).toBe(100); // 1000 - 900
    });

    it('Property 9: should return eligible=true when totalGrams >= 1000g and device not retired', async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          data: [
            { co2_grams_saved: 1000 },
          ],
          error: null,
        }),
      });

      const mockSelectDevice = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { id: 'uuid-123', is_retired: false },
              error: null,
            }),
          }),
        }),
      });

      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'carbon_savings_log') {
          return { select: mockSelect };
        }
        if (table === 'devices_unified') {
          return { select: mockSelectDevice };
        }
      });

      const result = await getCarbonNFTEligibility('user-123', 'device-abc');

      expect(result.eligible).toBe(true);
      expect(result.totalGrams).toBe(1000);
      expect(result.missingGrams).toBe(0);
    });

    it('should return eligible=false if device is retired even with sufficient CO2', async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          data: [
            { co2_grams_saved: 1500 },
          ],
          error: null,
        }),
      });

      const mockSelectDevice = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { id: 'uuid-123', is_retired: true }, // Device is retired
              error: null,
            }),
          }),
        }),
      });

      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'carbon_savings_log') {
          return { select: mockSelect };
        }
        if (table === 'devices_unified') {
          return { select: mockSelectDevice };
        }
      });

      const result = await getCarbonNFTEligibility('user-123', 'device-abc');

      expect(result.eligible).toBe(false);
      expect(result.totalGrams).toBe(1500);
      expect(result.missingGrams).toBe(0); // Already at threshold, but device is retired
    });

    it('should handle device not found scenario', async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          data: [],
          error: null,
        }),
      });

      const mockSelectDevice = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { message: 'Not found' },
            }),
          }),
        }),
      });

      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'carbon_savings_log') {
          return { select: mockSelect };
        }
        if (table === 'devices_unified') {
          return { select: mockSelectDevice };
        }
      });

      const result = await getCarbonNFTEligibility('user-123', 'device-abc');

      expect(result.eligible).toBe(false);
      expect(result.totalGrams).toBe(0);
      expect(result.missingGrams).toBe(1000);
      expect(logger.warn).toHaveBeenCalled();
    });

    it('should throw error if carbon_savings_log query fails', async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          data: null,
          error: { message: 'Query error' },
        }),
      });

      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'carbon_savings_log') {
          return { select: mockSelect };
        }
      });

      const promise = getCarbonNFTEligibility('user-123', 'device-abc');

      await expect(promise).rejects.toThrow('carbon_savings_log query failed');
      expect(logger.error).toHaveBeenCalled();
    });

    it('should handle edge case: exactly at threshold (1000g)', async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          data: [
            { co2_grams_saved: 1000 },
          ],
          error: null,
        }),
      });

      const mockSelectDevice = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { id: 'uuid-123', is_retired: false },
              error: null,
            }),
          }),
        }),
      });

      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'carbon_savings_log') {
          return { select: mockSelect };
        }
        if (table === 'devices_unified') {
          return { select: mockSelectDevice };
        }
      });

      const result = await getCarbonNFTEligibility('user-123', 'device-abc');

      expect(result.eligible).toBe(true);
      expect(result.totalGrams).toBe(1000);
      expect(result.missingGrams).toBe(0);
    });

    it('should handle edge case: just below threshold (999g)', async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          data: [
            { co2_grams_saved: 999 },
          ],
          error: null,
        }),
      });

      const mockSelectDevice = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { id: 'uuid-123', is_retired: false },
              error: null,
            }),
          }),
        }),
      });

      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'carbon_savings_log') {
          return { select: mockSelect };
        }
        if (table === 'devices_unified') {
          return { select: mockSelectDevice };
        }
      });

      const result = await getCarbonNFTEligibility('user-123', 'device-abc');

      expect(result.eligible).toBe(false);
      expect(result.totalGrams).toBe(999);
      expect(result.missingGrams).toBe(1);
    });

    it('should accumulate CO2 from multiple records', async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          data: [
            { co2_grams_saved: 300 },
            { co2_grams_saved: 400 },
            { co2_grams_saved: 350 },
          ],
          error: null,
        }),
      });

      const mockSelectDevice = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { id: 'uuid-123', is_retired: false },
              error: null,
            }),
          }),
        }),
      });

      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'carbon_savings_log') {
          return { select: mockSelect };
        }
        if (table === 'devices_unified') {
          return { select: mockSelectDevice };
        }
      });

      const result = await getCarbonNFTEligibility('user-123', 'device-abc');

      expect(result.eligible).toBe(true);
      expect(result.totalGrams).toBe(1050);
      expect(result.missingGrams).toBe(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Zod Schema Validation Tests
  // ─────────────────────────────────────────────────────────────────────────

  describe('CarbonSavingsSchema validation', () => {
    it('should accept valid carbon savings record', () => {
      const valid = {
        device_id: 'device-123',
        co2_grams_saved: 150,
        kWh_saved: 0.045,
        period_start: '2026-09-01T00:00:00Z',
        period_end: '2026-09-02T00:00:00Z',
        verification_hash: 'a'.repeat(64), // valid SHA256 hex
      };

      expect(() => CarbonSavingsSchema.parse(valid)).not.toThrow();
    });

    it('should reject record with negative co2_grams_saved', () => {
      const invalid = {
        device_id: 'device-123',
        co2_grams_saved: -100, // negative!
        kWh_saved: 0.045,
        period_start: '2026-09-01T00:00:00Z',
        period_end: '2026-09-02T00:00:00Z',
        verification_hash: 'a'.repeat(64),
      };

      expect(() => CarbonSavingsSchema.parse(invalid)).toThrow();
    });

    it('should reject record with invalid verification_hash', () => {
      const invalid = {
        device_id: 'device-123',
        co2_grams_saved: 150,
        kWh_saved: 0.045,
        period_start: '2026-09-01T00:00:00Z',
        period_end: '2026-09-02T00:00:00Z',
        verification_hash: 'not-a-valid-sha256', // invalid hex
      };

      expect(() => CarbonSavingsSchema.parse(invalid)).toThrow();
    });

    it('should reject record with invalid datetime', () => {
      const invalid = {
        device_id: 'device-123',
        co2_grams_saved: 150,
        kWh_saved: 0.045,
        period_start: 'not-a-date',
        period_end: '2026-09-02T00:00:00Z',
        verification_hash: 'a'.repeat(64),
      };

      expect(() => CarbonSavingsSchema.parse(invalid)).toThrow();
    });
  });
});
