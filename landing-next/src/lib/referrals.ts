import { authenticatedFetch } from './api';

export type ReferralClaimResult = 'claimed' | 'invalid';

export async function claimReferral(referralCode: string): Promise<ReferralClaimResult> {
  const response = await authenticatedFetch('/api/referrals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ referralCode, claim: true }),
  });

  if (response.status === 400 || response.status === 404) {
    const errorResult = (await response.json()) as { success?: unknown; valid?: unknown };
    if (errorResult.success === false && (response.status === 400 || errorResult.valid === false)) {
      return 'invalid';
    }
  }

  if (!response.ok) {
    throw new Error(`Referral claim failed with status ${response.status}`);
  }

  const result = (await response.json()) as { success?: unknown };
  if (result.success !== true) {
    throw new Error('Referral claim returned an unsuccessful response');
  }

  return 'claimed';
}
