import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: { from: mocks.from },
}));

vi.mock('./logger.js', () => ({
  default: { error: vi.fn() },
}));

import { recordRevenueConversionEvent } from './revenueConversionService.js';

describe('recordRevenueConversionEvent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockReturnValue({ upsert: mocks.upsert });
    mocks.upsert.mockResolvedValue({ error: null });
  });

  it('stores the paid amount, plan, cycle, and currency idempotently per purchase reference', async () => {
    const event = {
      provider: 'mercadopago' as const,
      provider_payment_id: 'mp-payment-123',
      external_reference: 'BB-FAM-user-123',
      event_type: 'first_paid_conversion' as const,
      plan_id: 'family-premium',
      billing_cycle: 'annual' as const,
      amount: 99.99,
      currency: 'USD',
      occurred_at: '2026-12-08T00:00:00.000Z',
    };

    await recordRevenueConversionEvent(event);

    expect(mocks.from).toHaveBeenCalledWith('revenue_conversion_events');
    expect(mocks.upsert).toHaveBeenCalledWith(event, {
      onConflict: 'external_reference,event_type',
      ignoreDuplicates: true,
    });
  });

  it('surfaces persistence failures so the provider can retry the webhook', async () => {
    mocks.upsert.mockResolvedValueOnce({ error: { message: 'database unavailable' } });

    await expect(
      recordRevenueConversionEvent({
        provider: 'mercadopago',
        provider_payment_id: 'mp-payment-123',
        external_reference: 'BB-FAM-user-123',
        event_type: 'first_paid_conversion',
        plan_id: 'family-premium',
        billing_cycle: null,
        amount: 99.99,
        currency: 'USD',
        occurred_at: '2026-12-08T00:00:00.000Z',
      })
    ).rejects.toThrow('revenue_conversion_events upsert failed: database unavailable');
  });
});
