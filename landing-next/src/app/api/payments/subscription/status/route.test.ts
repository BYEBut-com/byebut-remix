import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

describe('subscription status proxy', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('preserves backend authentication status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const response = await GET(
      new NextRequest('http://localhost:3100/api/payments/subscription/status', {
        headers: { Authorization: 'Bearer expired-token' },
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns the backend subscription status on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            exists: true,
            subscription: {
              status: 'active',
              planType: 'free',
              currentPeriodEndsAt: '2026-11-27T00:00:00.000Z',
            },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        )
      )
    );

    const response = await GET(
      new NextRequest('http://localhost:3100/api/payments/subscription/status', {
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      hasActiveSubscription: true,
      plan: 'free',
      status: 'active',
      expiresAt: '2026-11-27T00:00:00.000Z',
      trialEndsAt: null,
    });
  });

  it('counts status "trial" as active subscription (trial debe desbloquear módulos)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            exists: true,
            subscription: {
              status: 'trial',
              planType: 'trial-7',
              currentPeriodEndsAt: null,
              trialEndsAt: '2026-12-18T00:00:00.000Z',
            },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        )
      )
    );

    const response = await GET(
      new NextRequest('http://localhost:3100/api/payments/subscription/status', {
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      hasActiveSubscription: true,
      plan: 'trial-7',
      status: 'trialing',
      expiresAt: '2026-12-18T00:00:00.000Z',
      trialEndsAt: '2026-12-18T00:00:00.000Z',
    });
  });
});
