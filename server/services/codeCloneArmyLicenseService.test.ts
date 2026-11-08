/**
 * Unit Tests for Code Clone Army License Service
 * Covers key generation format, hashing, validation, fulfillment idempotency.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// ─── Mock Supabase ──────────────────────────────────────────────────────────

type QueryResult = { data: any; error: any };

const mockState = {
  // table -> queue of results for terminal calls (maybeSingle/single)
  results: new Map<string, QueryResult[]>(),
  // recorded inserts per table
  inserts: new Map<string, any[]>(),
  updates: new Map<string, any[]>(),
};

function makeBuilder(table: string) {
  const result = () => {
    const queue = mockState.results.get(table);
    return queue && queue.length > 0 ? queue.shift()! : { data: null, error: null };
  };
  const builder: any = {
    select: vi.fn(() => builder),
    insert: vi.fn((payload: any) => {
      const arr = mockState.inserts.get(table) ?? [];
      arr.push(payload);
      mockState.inserts.set(table, arr);
      return builder;
    }),
    update: vi.fn((payload: any) => {
      const arr = mockState.updates.get(table) ?? [];
      arr.push(payload);
      mockState.updates.set(table, arr);
      return builder;
    }),
    eq: vi.fn(() => builder),
    maybeSingle: vi.fn(async () => result()),
    single: vi.fn(async () => result()),
    then: (resolve: any) => Promise.resolve(result()).then(resolve),
  };
  return builder;
}

vi.mock('./supabaseClient', () => ({
  supabaseAdmin: {
    from: vi.fn((table: string) => makeBuilder(table)),
  },
}));

vi.mock('./emailService', () => ({
  sendEmail: vi.fn(async () => true),
}));

vi.mock('./dbPool', () => ({
  query: vi.fn(async () => []),
}));

import {
  normalizeLicenseKey,
  hashLicenseKey,
  createPurchase,
  fulfillPurchase,
  validateLicense,
  revokeLicenseForPayment,
  CCA_EXTERNAL_REF_PREFIX,
} from './codeCloneArmyLicenseService';

const PURCHASE = {
  id: 'purchase-1',
  email: 'buyer@example.com',
  external_reference: 'cca-test-ref',
  status: 'pending',
  mp_payment_id: null,
  amount_usd: 49,
  currency: 'USD',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('codeCloneArmyLicenseService', () => {
  beforeEach(() => {
    mockState.results.clear();
    mockState.inserts.clear();
    mockState.updates.clear();
  });

  describe('key utilities', () => {
    it('normalizes keys (uppercase, strips non-alphanumeric)', () => {
      expect(normalizeLicenseKey(' abcd-1234 efgh ')).toBe('ABCD1234EFGH');
    });

    it('hashes deterministically', () => {
      const key = 'A'.repeat(32);
      expect(hashLicenseKey(key)).toBe(hashLicenseKey(key));
      expect(hashLicenseKey(key)).toMatch(/^[a-f0-9]{64}$/);
    });

    it('external reference prefix is cca-', () => {
      expect(CCA_EXTERNAL_REF_PREFIX).toBe('cca-');
    });
  });

  describe('createPurchase', () => {
    it('inserts a pending purchase with cca- reference', async () => {
      mockState.results.set('cca_purchases', [{ data: { ...PURCHASE, external_reference: 'cca-abc' }, error: null }]);

      const purchase = await createPurchase('buyer@example.com');

      expect(purchase.external_reference).toMatch(/^cca-/);
      const inserts = mockState.inserts.get('cca_purchases');
      expect(inserts?.[0].status).toBe('pending');
      expect(inserts?.[0].email).toBe('buyer@example.com');
    });
  });

  describe('fulfillPurchase', () => {
    it('issues a license and stores only the hash', async () => {
      mockState.results.set('cca_purchases', [{ data: PURCHASE, error: null }]);
      mockState.results.set('cca_licenses', [
        { data: null, error: null }, // no existing license
        {
          data: {
            id: 'lic-1',
            purchase_id: 'purchase-1',
            key_hash: 'h',
            key_prefix: 'ABCD',
            email: 'buyer@example.com',
            status: 'active',
            activated_at: new Date().toISOString(),
          },
          error: null,
        }, // insert result
      ]);

      const result = await fulfillPurchase({
        externalReference: 'cca-test-ref',
        paymentId: 'mp-123',
        payerEmail: 'buyer@example.com',
      });

      expect(result.alreadyIssued).toBe(false);
      expect(result.licenseKey).toMatch(/^[A-Z2-9]{32}$/);

      const licenseInsert = mockState.inserts.get('cca_licenses')?.[0];
      expect(licenseInsert.key_hash).toBe(hashLicenseKey(result.licenseKey!));
      expect(licenseInsert.key_hash).not.toContain(result.licenseKey!);
      expect(licenseInsert.key_prefix).toBe(result.licenseKey!.slice(0, 8));
    });

    it('is idempotent — returns alreadyIssued when license exists', async () => {
      mockState.results.set('cca_purchases', [{ data: PURCHASE, error: null }]);
      mockState.results.set('cca_licenses', [
        {
          data: { id: 'lic-1', status: 'active', purchase_id: 'purchase-1' },
          error: null,
        },
      ]);

      const result = await fulfillPurchase({
        externalReference: 'cca-test-ref',
        paymentId: 'mp-123',
      });

      expect(result.alreadyIssued).toBe(true);
      expect(result.licenseKey).toBeNull();
      expect(mockState.inserts.get('cca_licenses')).toBeUndefined();
    });

    it('throws when purchase not found', async () => {
      mockState.results.set('cca_purchases', [{ data: null, error: null }]);
      await expect(
        fulfillPurchase({ externalReference: 'cca-missing', paymentId: 'mp-1' })
      ).rejects.toThrow('purchase not found');
    });
  });

  describe('validateLicense', () => {
    it('rejects malformed keys', async () => {
      const res = await validateLicense('short');
      expect(res.valid).toBe(false);
      expect(res.error).toMatch(/format/i);
    });

    it('returns valid for active license', async () => {
      const key = 'K'.repeat(32);
      mockState.results.set('cca_licenses', [
        {
          data: { email: 'buyer@example.com', status: 'active', activated_at: '2026-11-08T00:00:00Z' },
          error: null,
        },
      ]);

      const res = await validateLicense(key);
      expect(res.valid).toBe(true);
      expect(res.email).toBe('buyer@example.com');
    });

    it('flags revoked licenses', async () => {
      const key = 'R'.repeat(32);
      mockState.results.set('cca_licenses', [
        { data: { email: 'x@y.z', status: 'revoked', activated_at: '2026-11-08' }, error: null },
      ]);

      const res = await validateLicense(key);
      expect(res.valid).toBe(false);
      expect(res.revoked).toBe(true);
    });

    it('returns invalid for unknown keys', async () => {
      mockState.results.set('cca_licenses', [{ data: null, error: null }]);
      const res = await validateLicense('Z'.repeat(32));
      expect(res.valid).toBe(false);
      expect(res.error).toMatch(/not found/i);
    });
  });

  describe('revokeLicenseForPayment', () => {
    it('revokes active license for the purchase', async () => {
      mockState.results.set('cca_purchases', [{ data: PURCHASE, error: null }]);

      const revoked = await revokeLicenseForPayment('mp-123', 'Payment refunded');
      expect(revoked).toBe(true);

      const licenseUpdate = mockState.updates.get('cca_licenses')?.[0];
      expect(licenseUpdate.status).toBe('revoked');
      expect(licenseUpdate.revoke_reason).toBe('Payment refunded');
    });

    it('returns false when no purchase matches payment', async () => {
      mockState.results.set('cca_purchases', [{ data: null, error: null }]);
      const revoked = await revokeLicenseForPayment('mp-unknown', 'refund');
      expect(revoked).toBe(false);
    });
  });
});
