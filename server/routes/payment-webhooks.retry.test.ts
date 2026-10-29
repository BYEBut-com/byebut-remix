import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  processMercadoPagoWebhook: vi.fn(),
  processStripeWebhook: vi.fn(),
  isStripeWebhookConfigured: vi.fn(),
  verifyStripeWebhookSignature: vi.fn(),
}));

vi.mock('../services/mercadoPago.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/mercadoPago.js')>()),
  processWebhook: mocks.processMercadoPagoWebhook,
}));

vi.mock('../services/stripe.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/stripe.js')>()),
  processStripeWebhook: mocks.processStripeWebhook,
  isStripeWebhookConfigured: mocks.isStripeWebhookConfigured,
  verifyStripeWebhookSignature: mocks.verifyStripeWebhookSignature,
}));

vi.mock('../middleware/rateLimiter.js', () => ({
  webhookRateLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock('../middleware/webhookSecurity.js', () => ({
  validateWebhookSecurity: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock('../middleware/auth.js', () => ({
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import paymentsRouter from './payments.js';
import stripeRouter from './stripe.js';

describe('Payment webhook retry responses', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.processMercadoPagoWebhook.mockResolvedValue({
      handled: false,
      action: 'payment_fetch_error',
      error: 'ledger unavailable',
    });
    mocks.processStripeWebhook.mockResolvedValue({
      handled: false,
      action: 'error',
      error: 'ledger unavailable',
    });
    mocks.isStripeWebhookConfigured.mockReturnValue(true);
    mocks.verifyStripeWebhookSignature.mockReturnValue({
      id: 'evt_retry',
      type: 'invoice.payment_succeeded',
      data: { object: {} },
    });
  });

  it('returns a retryable status when Mercado Pago processing fails', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/payments', paymentsRouter);

    const response = await request(app)
      .post('/api/payments/webhook')
      .send({ id: 'mp_evt_retry', topic: 'payment', resource: '/payments/123' });

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ handled: false, error: 'ledger unavailable' });
  });

  it('returns a retryable status when Stripe processing fails', async () => {
    const app = express();
    app.use(
      express.json({
        verify: (req, _res, buffer) => {
          if ((req.url ?? '').split('?')[0] === '/api/stripe/webhook') {
            (req as typeof req & { rawBody?: Buffer }).rawBody = Buffer.from(buffer);
          }
        },
      })
    );
    app.use('/api/stripe', stripeRouter);

    const response = await request(app)
      .post('/api/stripe/webhook')
      .set('stripe-signature', 'valid-signature')
      .set('content-type', 'application/json')
      .send(JSON.stringify({ id: 'evt_retry' }));

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ handled: false, error: 'ledger unavailable' });
    expect(mocks.verifyStripeWebhookSignature).toHaveBeenCalledWith(
      Buffer.from(JSON.stringify({ id: 'evt_retry' })),
      'valid-signature'
    );
  });

  it('returns service unavailable when Stripe webhook credentials are missing', async () => {
    mocks.isStripeWebhookConfigured.mockReturnValue(false);
    const app = express();
    app.use('/api/stripe', stripeRouter);

    const response = await request(app)
      .post('/api/stripe/webhook')
      .set('stripe-signature', 'signature-not-validated');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      error: 'STRIPE_WEBHOOK_NOT_CONFIGURED',
      retryable: true,
    });
    expect(mocks.verifyStripeWebhookSignature).not.toHaveBeenCalled();
  });
});