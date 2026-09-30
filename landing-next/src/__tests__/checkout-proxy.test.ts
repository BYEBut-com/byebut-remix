import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '../app/api/checkout/route';

describe('checkout proxy contract', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('calls the live family-subscription endpoint exposed by the Express API', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        order: { init_point: 'https://www.mercadopago.com/checkout' },
      }),
    });

    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          billingCycle: 'annual',
          planId: 'family-premium',
          currency: 'USD',
          payerEmail: 'parent@example.com',
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3002/api/payments/family-subscription',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"planId":"family-premium"'),
      }),
    );
  });

  it('rejects Free before contacting the backend', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          planId: 'family-free',
          billingCycle: 'annual',
          payerEmail: 'parent@example.com',
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'CHECKOUT_NOT_AVAILABLE' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid billing cycle before contacting the backend', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          planId: 'family-premium',
          billingCycle: 'quarterly',
          payerEmail: 'parent@example.com',
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'INVALID_BILLING_CYCLE' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
