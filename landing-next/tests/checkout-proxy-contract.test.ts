// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '../src/app/api/checkout/route';

describe('checkout payment proxy contract', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('calls the live family-subscription endpoint on the Express backend', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        order: { init_point: 'https://www.mercadopago.com/checkout' },
      }),
    });

    vi.stubGlobal('fetch', fetchMock);

    const request = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        billingCycle: 'annual',
        planId: 'family-premium',
        currency: 'USD',
        payerEmail: 'parent@example.com',
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3002/api/payments/family-subscription',
      expect.objectContaining({
        method: 'POST',
      })
    );
  });
});
