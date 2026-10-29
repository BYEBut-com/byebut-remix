import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  recordBillingLedgerEntry: vi.fn(),
  checkProcessed: vi.fn(),
  markProcessed: vi.fn(),
  from: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('./revenueService.js', () => ({
  recordBillingLedgerEntry: mocks.recordBillingLedgerEntry,
}));

vi.mock('./webhookIdempotency.js', () => ({
  webhookIdempotency: {
    checkProcessed: mocks.checkProcessed,
    markProcessed: mocks.markProcessed,
  },
}));

vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: { from: mocks.from },
}));

describe('Stripe webhook billing ledger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkProcessed.mockResolvedValue(null);
    mocks.markProcessed.mockResolvedValue(undefined);
    mocks.recordBillingLedgerEntry.mockResolvedValue(undefined);
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.from.mockReturnValue({ upsert: mocks.upsert });
  });

  function invoice(overrides: Record<string, unknown> = {}) {
    return {
      id: 'in_annual_99',
      amount_paid: 9999,
      amount_due: 9999,
      currency: 'usd',
      customer: 'cus_global',
      parent: {
        subscription_details: {
          subscription: 'sub_global',
          metadata: {
            byebut_reference: 'BB-STRIPE-global',
            billing_cycle: 'annual',
          },
        },
        type: 'subscription_details',
      },
      lines: {
        data: [
          {
            parent: { subscription_item_details: { subscription: 'sub_global' } },
            period: { start: 1791321600, end: 1822857600 },
          },
        ],
      },
      ...overrides,
    };
  }

  async function invokeStripeWebhook(
    type: 'invoice.payment_succeeded' | 'invoice.payment_failed',
    invoiceObject: ReturnType<typeof invoice>
  ) {
    const { processStripeWebhook } = await vi.importActual<typeof import('./stripe.js')>(
      './stripe.js'
    );
    return processStripeWebhook({
      id: `evt_${type}`,
      type,
      created: 1791321600,
      data: { object: invoiceObject },
    } as never);
  }

  it('records a paid USD invoice using its provider-confirmed annual interval', async () => {
    const result = await invokeStripeWebhook('invoice.payment_succeeded', invoice());

    expect(result).toMatchObject({ handled: true, action: 'payment_succeeded_recorded' });
    expect(mocks.recordBillingLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'stripe',
        provider_reference_id: 'in_annual_99',
        provider_event_id: 'evt_invoice.payment_succeeded',
        provider_subscription_id: 'sub_global',
        amount_native: 99.99,
        amount_usd: 99.99,
        currency: 'USD',
        billing_cycle: 'annual',
        is_recurring: true,
        status: 'paid',
      })
    );
    expect(mocks.markProcessed).toHaveBeenCalledOnce();
  });

  it('preserves the invoice currency instead of treating local currency as USD', async () => {
    const result = await invokeStripeWebhook(
      'invoice.payment_succeeded',
      invoice({ currency: 'uyu', amount_paid: 40000 })
    );

    expect(result).toMatchObject({ handled: true });
    expect(mocks.recordBillingLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({ amount_native: 400, amount_usd: null, currency: 'UYU' })
    );
  });

  it('does not mark the event processed when ledger persistence fails', async () => {
    mocks.recordBillingLedgerEntry.mockRejectedValueOnce(new Error('ledger unavailable'));

    const result = await invokeStripeWebhook('invoice.payment_succeeded', invoice());

    expect(result).toMatchObject({ handled: false, error: 'ledger unavailable' });
    expect(mocks.markProcessed).not.toHaveBeenCalled();
  });

  it('acknowledges unrelated Stripe invoices without misreporting a payment', async () => {
    const result = await invokeStripeWebhook(
      'invoice.payment_succeeded',
      invoice({ parent: { subscription_details: { metadata: {} }, type: 'subscription_details' } })
    );

    expect(result).toMatchObject({
      handled: true,
      action: 'invoice_ignored_no_byebut_reference',
    });
    expect(mocks.recordBillingLedgerEntry).not.toHaveBeenCalled();
    expect(mocks.markProcessed).toHaveBeenCalledOnce();
  });

  it('links a completed checkout to the user stored in signed Stripe metadata', async () => {
    const { processStripeWebhook } = await vi.importActual<typeof import('./stripe.js')>(
      './stripe.js'
    );
    const userId = '00000000-0000-4000-8000-000000000001';
    const result = await processStripeWebhook({
      id: 'evt_checkout_completed',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_example',
          metadata: {
            byebut_reference: 'BB-STRIPE-user',
            user_id: userId,
          },
          payment_status: 'paid',
          customer: 'cus_example',
          customer_details: { email: 'user@example.com' },
        },
      },
    } as never);

    expect(result).toMatchObject({ handled: true, action: 'checkout_activated' });
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: userId,
        external_reference: 'BB-STRIPE-user',
        payment_provider: 'stripe',
      }),
      { onConflict: 'user_id' }
    );
  });
});