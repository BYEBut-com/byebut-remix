import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  createStripeCheckoutSession: vi.fn(),
  createCustomerPortalSession: vi.fn(),
  verifyStripeWebhookSignature: vi.fn(),
  processStripeWebhook: vi.fn(),
  getStripeTierPricing: vi.fn(),
  isStripeConfigured: vi.fn(),
  isStripeWebhookConfigured: vi.fn(),
  isStripeSimulation: vi.fn(),
}));

let currentSubscriptionLookup: {
  data: { external_reference?: string | null; payment_provider?: string | null; status?: string } | null;
  error: null;
};

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: mocks.from },
}));

vi.mock('../services/stripe.js', () => ({
  createStripeCheckoutSession: mocks.createStripeCheckoutSession,
  createCustomerPortalSession: mocks.createCustomerPortalSession,
  verifyStripeWebhookSignature: mocks.verifyStripeWebhookSignature,
  processStripeWebhook: mocks.processStripeWebhook,
  getStripeTierPricing: mocks.getStripeTierPricing,
  isStripeConfigured: mocks.isStripeConfigured,
  isStripeWebhookConfigured: mocks.isStripeWebhookConfigured,
  isStripeSimulation: mocks.isStripeSimulation,
}));

vi.mock('../middleware/auth.js', () => ({
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAuth: (req: { user?: { id: string; email: string } }, _res: unknown, next: () => void) => {
    req.user = { id: '00000000-0000-4000-8000-000000000001', email: 'user@example.com' };
    next();
  },
}));

vi.mock('../middleware/rateLimiter.js', () => ({
  webhookRateLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import stripeRouter from './stripe.js';

describe('Stripe subscription authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentSubscriptionLookup = { data: null, error: null };
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn(() => Promise.resolve(currentSubscriptionLookup)),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    mocks.from.mockReturnValue(query);
  });

  it('scopes subscription status lookup to the authenticated user', async () => {
    const query = {
      eq: vi.fn(),
      single: vi.fn().mockResolvedValue({
        data: {
          id: '00000000-0000-4000-8000-000000000002',
          status: 'active',
          plan_type: 'enterprise',
          payment_provider: 'stripe',
          currency: 'USD',
          amount: 25,
          activated_at: '2026-10-29T00:00:00.000Z',
          current_period_ends_at: '2026-11-29T00:00:00.000Z',
          max_devices: 5,
          stripe_customer_id: 'cus_example',
          stripe_subscription_id: 'sub_example',
        },
        error: null,
      }),
    };
    query.eq.mockReturnValue(query);
    mocks.from.mockReturnValue({
      select: vi.fn().mockReturnValue(query),
    });

    const app = express();
    app.use('/api/stripe', stripeRouter);

    const response = await request(app)
      .get('/api/stripe/subscription')
      .query({ externalReference: 'BB-STRIPE-example' });

    expect(response.status).toBe(200);
    expect(query.eq).toHaveBeenNthCalledWith(1, 'external_reference', 'BB-STRIPE-example');
    expect(query.eq).toHaveBeenNthCalledWith(2, 'payment_provider', 'stripe');
    expect(query.eq).toHaveBeenNthCalledWith(
      3,
      'user_id',
      '00000000-0000-4000-8000-000000000001'
    );
  });

  it('creates checkout using only the authenticated account identity', async () => {
    mocks.createStripeCheckoutSession.mockResolvedValue({
      id: 'cs_example',
      url: 'https://checkout.stripe.com/example',
      externalReference: 'BB-STRIPE-00000000-0000-4000-8000-000000000001',
      status: 'open',
      createdAt: '2026-10-29T00:00:00.000Z',
    });
    mocks.getStripeTierPricing.mockReturnValue({
      name: 'Starter',
      usdMonthlyPerSeat: 6,
      discountPct: 0,
    });

    const app = express();
    app.use(express.json());
    app.use('/api/stripe', stripeRouter);

    const response = await request(app).post('/api/stripe/checkout').send({
      customerEmail: 'someone-else@example.com',
      customerName: 'Account holder',
      seats: 2,
      externalReference: 'another-users-reference',
    });

    expect(response.status).toBe(201);
    expect(mocks.createStripeCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: '00000000-0000-4000-8000-000000000001',
        customerEmail: 'user@example.com',
        externalReference: 'BB-STRIPE-00000000-0000-4000-8000-000000000001',
      })
    );
  });

  it('reuses the authenticated user trial reference to avoid a second subscription row', async () => {
    currentSubscriptionLookup = {
      data: {
        external_reference: 'signup-user-trial',
        payment_provider: null,
        status: 'trial',
      },
      error: null,
    };
    mocks.createStripeCheckoutSession.mockResolvedValue({
      id: 'cs_example',
      url: 'https://checkout.stripe.com/example',
      externalReference: 'signup-user-trial',
      status: 'open',
      createdAt: '2026-10-29T00:00:00.000Z',
    });
    mocks.getStripeTierPricing.mockReturnValue({
      name: 'Starter',
      usdMonthlyPerSeat: 6,
      discountPct: 0,
    });

    const app = express();
    app.use(express.json());
    app.use('/api/stripe', stripeRouter);

    const response = await request(app)
      .post('/api/stripe/checkout')
      .send({ customerName: 'Account holder', seats: 2 });

    expect(response.status).toBe(201);
    expect(mocks.createStripeCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({ externalReference: 'signup-user-trial' })
    );
  });

  it('refuses another paid checkout while an active subscription exists', async () => {
    currentSubscriptionLookup = {
      data: {
        external_reference: 'existing-paid-subscription',
        payment_provider: 'mercadopago',
        status: 'active',
      },
      error: null,
    };

    const app = express();
    app.use(express.json());
    app.use('/api/stripe', stripeRouter);

    const response = await request(app)
      .post('/api/stripe/checkout')
      .send({ customerName: 'Account holder', seats: 2 });

    expect(response.status).toBe(409);
    expect(mocks.createStripeCheckoutSession).not.toHaveBeenCalled();
  });

  it('uses the authenticated email for customer portal sessions', async () => {
    mocks.createCustomerPortalSession.mockResolvedValue({ url: 'https://billing.stripe.com/example' });

    const app = express();
    app.use(express.json());
    app.use('/api/stripe', stripeRouter);

    const response = await request(app)
      .post('/api/stripe/portal')
      .send({ customerEmail: 'someone-else@example.com' });

    expect(response.status).toBe(200);
    expect(mocks.createCustomerPortalSession).toHaveBeenCalledWith(
      'user@example.com',
      expect.stringMatching(/\/billing$/)
    );
  });
});
