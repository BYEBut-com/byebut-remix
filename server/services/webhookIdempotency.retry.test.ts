import { afterEach, describe, expect, it } from 'vitest';
import { WebhookIdempotencyService } from './webhookIdempotency.js';

describe('Webhook idempotency retries', () => {
  const service = new WebhookIdempotencyService('test:retry:');

  afterEach(async () => {
    await service.clearAll();
  });

  it('does not cache failed results and processes a retry', async () => {
    const first = await service.processWithIdempotency(
      'evt-retry',
      'payment',
      '/payments/1',
      async () => ({
        handled: false,
        action: 'payment_failed',
        error: 'ledger unavailable',
      })
    );

    expect(first).toMatchObject({ handled: false, error: 'ledger unavailable' });
    expect(first.idempotent).toBe(false);

    const retry = await service.processWithIdempotency(
      'evt-retry',
      'payment',
      '/payments/1',
      async () => ({
        handled: true,
        action: 'payment_processed',
      })
    );

    expect(retry).toMatchObject({ handled: true, action: 'payment_processed' });
    expect(retry.idempotent).toBe(false);
  });
});
