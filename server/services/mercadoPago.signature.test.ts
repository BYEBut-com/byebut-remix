import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

// NOTE: vitest.setup.ts globally mocks './services/mercadoPago' — use
// importActual to reach the real verifyWebhookSignature implementation.
const { verifyWebhookSignature } =
  await vi.importActual<typeof import('./mercadoPago.js')>('./mercadoPago.js');

describe('Mercado Pago webhook signature', () => {
  it('accepts the provider signing manifest and rejects a changed request id', () => {
    const secret = 'unit-test-webhook-secret';
    const dataId = 'payment-123';
    const requestId = 'request-456';
    const timestamp = String(Date.now());
    const manifest = `id:${dataId};request-id:${requestId};ts:${timestamp};`;
    const signature = createHmac('sha256', secret).update(manifest).digest('hex');
    const xSignatureHeader = `ts=${timestamp},v1=${signature}`;

    expect(
      verifyWebhookSignature({ xSignatureHeader, xRequestIdHeader: requestId, dataId, secret })
    ).toMatchObject({ isValid: true, reason: 'VALID' });

    expect(
      verifyWebhookSignature({
        xSignatureHeader,
        xRequestIdHeader: 'changed-request-id',
        dataId,
        secret,
      })
    ).toMatchObject({ isValid: false, reason: 'SIGNATURE_MISMATCH' });
  });
});
