/**
 * E2E Test – MercadoPago Webhook (reescrito contra la implementación real)
 *
 * Realidad verificada en server/routes/payments.ts + services/mercadoPago.ts:
 *  - Endpoint: POST /api/payments/webhook (bajo /api/payments, no /api/v1)
 *  - Seguridad: validateWebhookSecurity → verifyMpSignature (HMAC-SHA256)
 *      x-signature: ts=<ms>,v1=<hmac-sha256("id:<dataId>;request-id:<reqId>;ts:<ts>;")>
 *      dataId se resuelve de query data.id → body.data.id → body.id → resource tail
 *      ts debe tener < 5 minutos de antigüedad
 *  - Payload real: WebhookEvent { id, topic, action, resource, receivedAt, data?, simulation? }
 *      topics: payment | preapproval | preapproval_plan | merchant_order | automatic-payments
 *  - Con FORCE_SIMULATION_MODE=true el pago se toma de event.simulation
 *      (verificado en vivo: 200 {handled:true})
 *  - NO existe /api/payments/create-preference — el checkout real es
 *      POST /api/payments/checkout y POST /api/payments/family-subscription
 *      (ambos requireAuth) y GET /api/payments/config (público).
 */

import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  uniqueId,
  getMercadoPagoWebhookSecret,
  signMpWebhook,
  sendSignedMpWebhook,
  type MpWebhookEvent,
} from './fixtures/enforcement-fixtures';

const WEBHOOK_URL = `${API_BASE_URL}/api/payments/webhook`;

function paymentEvent(overrides: Partial<MpWebhookEvent> = {}): MpWebhookEvent {
  const paymentId = String(Date.now() + Math.floor(Math.random() * 1000));
  return {
    id: `evt-${uniqueId('mp')}`,
    topic: 'payment',
    action: 'payment.updated',
    resource: `/v1/payments/${paymentId}`,
    receivedAt: new Date().toISOString(),
    data: { id: paymentId, customer_id: `e2e-customer-${Date.now()}` },
    simulation: {
      status: 'approved',
      external_reference: `e2e-${uniqueId('ref')}`,
      transaction_amount: 1,
      currency_id: 'USD',
      payer_email: 'e2e-webhook@byebut-test.com',
    },
    ...overrides,
  };
}

test.describe('MercadoPago Webhook — firma y procesamiento', () => {
  test('rechaza requests sin x-signature', async ({ request }) => {
    const response = await request.post(WEBHOOK_URL, {
      data: paymentEvent(),
      headers: { 'Content-Type': 'application/json' },
    });

    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error).toBe('Invalid webhook signature');
    expect(body.reason).toBe('MISSING_X_SIGNATURE_HEADER');
  });

  test('rechaza firma inválida', async ({ request }) => {
    const response = await request.post(WEBHOOK_URL, {
      data: paymentEvent(),
      headers: {
        'Content-Type': 'application/json',
        'x-signature': 'ts=123,v1=deadbeef',
        'x-request-id': `e2e-bad-${Date.now()}`,
      },
    });

    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error).toBe('Invalid webhook signature');
  });

  test('rechaza timestamp viejo (anti replay, ventana 5 min)', async ({ request }) => {
    const staleTs = (Date.now() - 10 * 60 * 1000).toString();
    const response = await request.post(WEBHOOK_URL, {
      data: paymentEvent(),
      headers: {
        'Content-Type': 'application/json',
        'x-signature': `ts=${staleTs},v1=${'0'.repeat(64)}`,
        'x-request-id': `e2e-stale-${Date.now()}`,
      },
    });

    // Firma inválida O timestamp viejo — ambos son 401 en este middleware
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(['TIMESTAMP_TOO_OLD', 'SIGNATURE_MISMATCH', 'INVALID_TIMESTAMP_FORMAT']).toContain(
      body.reason
    );
  });

  test('procesa evento payment con firma válida (simulation mode)', async ({ request }) => {
    const response = await sendSignedMpWebhook(request, paymentEvent());

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.handled).toBe(true);
    expect(body).toHaveProperty('request_id');
    expect(body.processingTimeMs).toBeGreaterThanOrEqual(0);
  });

  test('firma se calcula sobre body.data.id (manifest real de MP)', async ({ request }) => {
    // Si firmamos con un dataId distinto al que resuelve el server → 401.
    // Esto verifica que el manifest usa el data.id del body, no un campo inventado.
    const event = paymentEvent();
    const secret = getMercadoPagoWebhookSecret();
    const wrongDataId = '999999999';
    const sig = signMpWebhook({ secret, dataId: wrongDataId });

    const response = await request.post(WEBHOOK_URL, {
      data: event,
      headers: {
        'Content-Type': 'application/json',
        'x-signature': sig.xSignature,
        'x-request-id': sig.xRequestId,
      },
    });

    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.reason).toBe('SIGNATURE_MISMATCH');
  });

  test('topic desconocido con firma válida → 500 handled:false (MP reintenta)', async ({
    request,
  }) => {
    const event = paymentEvent({
      topic: 'point_integration',
      action: 'point.integration.updated',
      resource: '/v1/point/integration/abc',
      data: { id: 'abc' },
      simulation: undefined,
    });
    delete event.simulation;

    const response = await sendSignedMpWebhook(request, event);

    // processWebhook devuelve handled:false para topics no mapeados → 500
    expect(response.status()).toBe(500);
    const body = await response.json();
    expect(body.handled).toBe(false);
  });
});

test.describe('MercadoPago — endpoints de checkout reales', () => {
  test('GET /api/payments/config es público y devuelve tiers/familyPlans', async ({ request }) => {
    const response = await request.get(`${API_BASE_URL}/api/payments/config`);
    expect(response.ok()).toBeTruthy();

    const data = await response.json();
    expect(data).toHaveProperty('primaryProvider');
    expect(Array.isArray(data.tiers)).toBeTruthy();
    expect(data.tiers.length).toBeGreaterThan(0);
    expect(data.tiers[0]).toHaveProperty('usdMonthlyPerSeat');
  });

  test('POST /api/payments/checkout requiere autenticación', async ({ request }) => {
    const response = await request.post(`${API_BASE_URL}/api/payments/checkout`, {
      data: { planId: 'family-premium', billingCycle: 'monthly' },
    });
    expect(response.status()).toBe(401);
  });

  test('POST /api/payments/family-subscription requiere autenticación', async ({ request }) => {
    const response = await request.post(`${API_BASE_URL}/api/payments/family-subscription`, {
      data: { planId: 'family-premium', billingCycle: 'monthly' },
    });
    expect(response.status()).toBe(401);
  });

  test('POST /api/payments/create-preference ya no existe (era del spec viejo)', async ({
    request,
  }) => {
    const response = await request.post(`${API_BASE_URL}/api/payments/create-preference`, {
      data: { items: [] },
    });
    // El router real no tiene esta ruta → 404 del router
    expect([404, 400, 401]).toContain(response.status());
  });
});
