import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDunningState } from './dunningService.js';

const mocks = vi.hoisted(() => ({
  paymentGet: vi.fn(),
  preapprovalGet: vi.fn(),
  recordBillingLedgerEntry: vi.fn(),
  recordRevenueConversionEvent: vi.fn(),
  supabaseFrom: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  processWithIdempotency: vi.fn(
    async (_id: string, _topic: string, _resource: string, processor: () => Promise<unknown>) =>
      processor()
  ),
}));

vi.mock('mercadopago', () => ({
  MercadoPagoConfig: class {},
  PreApproval: class {
    get = mocks.preapprovalGet;
  },
  PreApprovalPlan: class {},
  Preference: class {},
  Payment: class {
    get = mocks.paymentGet;
  },
  MerchantOrder: class {},
  Order: class {},
}));

vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: { from: mocks.supabaseFrom },
}));

vi.mock('./revenueService.js', () => ({
  recordBillingLedgerEntry: mocks.recordBillingLedgerEntry,
}));

vi.mock('./revenueConversionService.js', () => ({
  recordRevenueConversionEvent: mocks.recordRevenueConversionEvent,
}));

vi.mock('./webhookIdempotency.js', () => ({
  webhookIdempotency: { processWithIdempotency: mocks.processWithIdempotency },
}));

vi.mock('./dunningService.js', () => ({
  initializeDunningState: vi.fn(),
  updateDunningAfterRetry: vi.fn(),
}));

describe('Mercado Pago live webhook billing ledger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.recordBillingLedgerEntry.mockResolvedValue(undefined);
    mocks.recordRevenueConversionEvent.mockResolvedValue(undefined);
    mocks.paymentGet.mockResolvedValue({
      id: 'mp-payment-99',
      status: 'approved',
      external_reference: 'BB-FAM-renewal',
      transaction_amount: 99.99,
      currency_id: 'USD',
      payer: { email: 'payer@example.test' },
      point_of_interaction: { transaction_data: { subscription_id: 'preapproval-12m' } },
    });
    mocks.preapprovalGet.mockResolvedValue({
      auto_recurring: { frequency: 12, frequency_type: 'months', currency_id: 'USD' },
    });
    mocks.supabaseFrom.mockImplementation(() => {
      const query = {
        insert: mocks.insert.mockResolvedValue({ error: null }),
        select: vi.fn(),
        eq: vi.fn(),
        single: vi.fn().mockResolvedValue({ data: null, error: null }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        update: mocks.update.mockReturnValue(undefined),
        upsert: vi.fn().mockResolvedValue({ error: null }),
      };
      query.select.mockReturnValue(query);
      query.eq.mockReturnValue(query);
      query.update.mockReturnValue(query);
      return query;
    });
  });

  it('records the verified preapproval cycle, not an amount-derived cycle', async () => {
    const { processWebhook } =
      await vi.importActual<typeof import('./mercadoPago.js')>('./mercadoPago.js');
    // FORCE_SIMULATION_MODE=true en .env: el pago se toma de event.simulation
    // (ver handlePaymentEvent), no del SDK de MP.
    const result = await processWebhook({
      id: 'mp-event-99',
      topic: 'payment',
      action: 'payment.updated',
      resource: '/payments/mp-payment-99',
      receivedAt: '2026-10-07T10:00:00.000Z',
      simulation: {
        status: 'approved',
        external_reference: 'BB-FAM-renewal',
        transaction_amount: 99.99,
        currency_id: 'USD',
        payer_email: 'payer@example.test',
        subscription_id: 'preapproval-12m',
      },
    } as any);

    expect(result).toMatchObject({ handled: true, action: 'payment_processed' });
    expect(mocks.preapprovalGet).toHaveBeenCalledWith({ id: 'preapproval-12m' });
    expect(mocks.recordBillingLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'mercadopago',
        provider_reference_id: 'mp-payment-99',
        provider_event_id: 'mp-event-99',
        amount_native: 99.99,
        amount_usd: 99.99,
        currency: 'USD',
        billing_cycle: 'annual',
        is_recurring: true,
        status: 'approved',
      })
    );
    expect(mocks.recordRevenueConversionEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        external_reference: 'BB-FAM-renewal',
        event_type: 'first_paid_conversion',
        plan_id: 'family-premium',
        amount: 99.99,
        currency: 'USD',
      })
    );
  });

  it('creates a pending subscription linked to the authenticated user before checkout', async () => {
    const { linkFamilySubscriptionToUser } =
      await vi.importActual<typeof import('./mercadoPago.js')>('./mercadoPago.js');

    await linkFamilySubscriptionToUser({
      userId: 'user-123',
      payerEmail: 'payer@example.test',
      externalReference: 'BB-FAM-user-123',
      billingCycle: 'annual',
      amount: 99.99,
      currency: 'USD',
    });

    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-123',
        plan_type: 'family',
        status: 'pending',
        external_reference: 'BB-FAM-user-123',
        billing_cycle: 'annual',
        amount: 99.99,
        currency: 'USD',
      })
    );
  });

  it('preserves a non-USD payment as native currency without fabricating USD', async () => {
    const { processWebhook } =
      await vi.importActual<typeof import('./mercadoPago.js')>('./mercadoPago.js');
    mocks.paymentGet.mockResolvedValueOnce({
      id: 'mp-payment-uyu',
      status: 'approved',
      external_reference: 'BB-FAM-uyu',
      transaction_amount: 400,
      currency_id: 'UYU',
      payer: { email: 'payer@example.test' },
      point_of_interaction: { transaction_data: { subscription_id: 'preapproval-1m' } },
    });
    mocks.preapprovalGet.mockResolvedValueOnce({
      auto_recurring: { frequency: 1, frequency_type: 'months', currency_id: 'UYU' },
    });

    await processWebhook({
      id: 'mp-event-uyu',
      topic: 'payment',
      action: 'payment.updated',
      resource: '/payments/mp-payment-uyu',
      receivedAt: '2026-10-07T10:00:00.000Z',
      simulation: {
        status: 'approved',
        external_reference: 'BB-FAM-uyu',
        transaction_amount: 400,
        currency_id: 'UYU',
        payer_email: 'payer@example.test',
        subscription_id: 'preapproval-1m',
      },
    } as any);

    expect(mocks.recordBillingLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        amount_native: 400,
        amount_usd: null,
        currency: 'UYU',
        billing_cycle: 'monthly',
      })
    );
  });

  it('returns a retryable error when the approved subscription cannot be provisioned', async () => {
    mocks.supabaseFrom.mockImplementation((table: string) => {
      const query = {
        insert: vi.fn().mockResolvedValue({ error: null }),
        select: vi.fn(),
        eq: vi.fn(),
        single: vi.fn().mockResolvedValue({
          data: { id: 'subscription-99', user_id: 'user-99', status: 'pending' },
          error: null,
        }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        upsert: vi.fn().mockResolvedValue({
          error: table === 'subscriptions' ? { message: 'subscriptions unavailable' } : null,
        }),
      };
      query.select.mockReturnValue(query);
      query.eq.mockReturnValue(query);
      return query;
    });

    const { processWebhook } =
      await vi.importActual<typeof import('./mercadoPago.js')>('./mercadoPago.js');
    const result = await processWebhook({
      id: 'mp-event-provision-failed',
      topic: 'payment',
      action: 'payment.updated',
      resource: '/payments/mp-payment-99',
      receivedAt: '2026-10-07T10:00:00.000Z',
      simulation: {
        status: 'approved',
        external_reference: 'BB-FAM-renewal',
        transaction_amount: 99.99,
        currency_id: 'USD',
        payer_email: 'payer@example.test',
      },
    } as any);

    expect(result).toMatchObject({
      handled: false,
      error: 'Subscription provisioning failed: subscriptions unavailable',
    });
  });

  it('returns a retryable error when rejected-payment dunning initialization fails', async () => {
    vi.mocked(initializeDunningState).mockRejectedValueOnce(new Error('dunning unavailable'));
    mocks.paymentGet.mockResolvedValueOnce({
      id: 'mp-payment-rejected',
      status: 'rejected',
      external_reference: 'BB-FAM-rejected',
      transaction_amount: 9.99,
      currency_id: 'USD',
      payer: { email: 'payer@example.test' },
      payment_method_id: 'visa',
    });
    mocks.supabaseFrom.mockImplementation((table: string) => {
      const query = {
        insert: vi.fn().mockResolvedValue({ error: null }),
        select: vi.fn(),
        eq: vi.fn(),
        single: vi.fn().mockResolvedValue({
          data: { id: 'subscription-99', user_id: 'user-99', status: 'pending' },
          error: null,
        }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        update: vi.fn(),
        upsert: vi.fn().mockResolvedValue({ error: null }),
      };
      query.select.mockReturnValue(query);
      query.eq.mockReturnValue(query);
      query.update.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
      return query;
    });

    const { processWebhook } =
      await vi.importActual<typeof import('./mercadoPago.js')>('./mercadoPago.js');
    const result = await processWebhook({
      id: 'mp-event-dunning-failed',
      topic: 'payment',
      action: 'payment.updated',
      resource: '/payments/mp-payment-rejected',
      receivedAt: '2026-10-07T10:00:00.000Z',
      simulation: {
        status: 'rejected',
        external_reference: 'BB-FAM-rejected',
        transaction_amount: 9.99,
        currency_id: 'USD',
        payer_email: 'payer@example.test',
        payment_method_id: 'visa',
      },
    } as any);

    expect(result).toMatchObject({ handled: false, error: 'dunning unavailable' });
  });
});
