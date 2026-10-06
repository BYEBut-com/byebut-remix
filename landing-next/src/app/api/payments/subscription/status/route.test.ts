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
      new NextRequest('http://localhost:3000/api/payments/subscription/status', {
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
        new Response(JSON.stringify({ plan: 'free' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const response = await GET(
      new NextRequest('http://localhost:3000/api/payments/subscription/status', {
        headers: { Authorization: 'Bearer valid-token' },
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ plan: 'free' });
  });
});
