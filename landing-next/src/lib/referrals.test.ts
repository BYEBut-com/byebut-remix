import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticatedFetch } from './api';
import { claimReferral } from './referrals';

vi.mock('./api', () => ({
  authenticatedFetch: vi.fn(),
}));

describe('claimReferral', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends an authenticated claim and accepts a successful response', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, claimed: true }),
    } as Response);

    await expect(claimReferral('BYEBUT-1234')).resolves.toBe('claimed');
    expect(authenticatedFetch).toHaveBeenCalledWith('/api/referrals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ referralCode: 'BYEBUT-1234', claim: true }),
    });
  });

  it('returns invalid when the server rejects an unknown referral code', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ success: false, valid: false }),
    } as Response);

    await expect(claimReferral('BAD-CODE')).resolves.toBe('invalid');
  });

  it('returns invalid for a malformed referral code', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ success: false, message: 'Código inválido' }),
    } as Response);

    await expect(claimReferral('BAD-CODE')).resolves.toBe('invalid');
  });

  it('does not treat an unrelated missing route as an invalid referral', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ message: 'Not found' }),
    } as Response);

    await expect(claimReferral('BYEBUT-1234')).rejects.toThrow(
      'Referral claim failed with status 404'
    );
  });

  it('surfaces retryable HTTP failures', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      status: 503,
    } as Response);

    await expect(claimReferral('BYEBUT-1234')).rejects.toThrow(
      'Referral claim failed with status 503'
    );
  });

  it('rejects a successful HTTP response with an unsuccessful payload', async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: false }),
    } as Response);

    await expect(claimReferral('BYEBUT-1234')).rejects.toThrow(
      'Referral claim returned an unsuccessful response'
    );
  });
});
