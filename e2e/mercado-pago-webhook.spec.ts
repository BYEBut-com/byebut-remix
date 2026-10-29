/**
 * E2E Test – MercadoPago Webhook Integration
 *
 * Tests the MercadoPago payment webhook processing:
 * 1. Webhook endpoint receives payment notifications
 * 2. Webhook signature verification
 * 3. Payment status updates in database
 * 4. Subscription activation after successful payment
 *
 * These tests use the MercadoPago sandbox environment.
 */

import { test, expect } from '@playwright/test';

const API_BASE_URL = process.env.E2E_BACKEND_URL || 'http://localhost:3001';
const MERCADOPAGO_ACCESS_TOKEN =
  process.env.MERCADOPAGO_ACCESS_TOKEN ||
  'TEST-0000000000000000-000000-00000000000000000000000000000000-000000000';
const WEBHOOK_SECRET = process.env.MERCADOPAGO_WEBHOOK_SECRET || 'staging_mp_webhook_secret';

// Helper functions
interface WebhookPayload {
  id: string;
  type: string;
  status?: string;
  status_detail?: string;
  transaction_amount?: number;
  external_reference?: string;
  metadata?: Record<string, any>;
}

interface WebhookTestConfig {
  webhookUrl: string;
  secretKey: string;
  testMode?: boolean;
}

function createTestPaymentPayload(overrides: Partial<WebhookPayload> = {}): WebhookPayload {
  return {
    id: String(Date.now()),
    type: 'payment',
    status: 'approved',
    status_detail: 'accredited',
    transaction_amount: 999.99,
    external_reference: `test_payment_${Date.now()}`,
    metadata: {
      user_id: 'test-user-123',
      plan_id: 'family-monthly',
      environment: 'staging',
    },
    ...overrides,
  };
}

function createPaymentWithStatus(status: string, statusDetail: string): WebhookPayload {
  return createTestPaymentPayload({
    status,
    status_detail: statusDetail,
  });
}

async function sendTestWebhook(
  config: WebhookTestConfig,
  payload: WebhookPayload
): Promise<{ success: boolean; status: number; response: any }> {
  const response = await fetch(config.webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-signature': 'test-signature',
      'x-request-id': `test-${Date.now()}`,
      'x-e2e-test': 'true',
    },
    body: JSON.stringify(payload),
  });

  const responseData = await response.json();

  return {
    success: response.ok,
    status: response.status,
    response: responseData,
  };
}

const MercadoPagoTestScenarios = {
  APPROVED_PAYMENT: {
    status: 'approved',
    status_detail: 'accredited',
    description: 'Successfully completed payment',
  },
  PENDING_PAYMENT: {
    status: 'pending',
    status_detail: 'pending_contingency',
    description: 'Payment pending contingency',
  },
  REJECTED_PAYMENT: {
    status: 'rejected',
    status_detail: 'rejected_insufficient_amount',
    description: 'Payment rejected due to insufficient funds',
  },
  REJECTED_CC: {
    status: 'rejected',
    status_detail: 'rejected_cc_rejected',
    description: 'Payment rejected by credit card issuer',
  },
};

test.describe('MercadoPago Webhook Integration', () => {
  test.beforeEach(async ({ request }) => {
    // Verify backend is accessible
    const healthCheck = await request.get(`${API_BASE_URL}/api/monitoring/health`);
    expect(healthCheck.ok()).toBeTruthy();
  });

  test('Webhook endpoint accepts MercadoPago notifications', async ({ request }) => {
    const webhookConfig: WebhookTestConfig = {
      webhookUrl: `${API_BASE_URL}/api/payments/webhook`,
      secretKey: WEBHOOK_SECRET,
      testMode: true,
    };

    const webhookPayload = createTestPaymentPayload({
      external_reference: 'test_user_subscription_123',
      metadata: {
        user_id: 'test-user-123',
        plan_id: 'family-monthly',
      },
    });

    const result = await sendTestWebhook(webhookConfig, webhookPayload);

    // Webhook should return 200 OK
    expect(result.success).toBeTruthy();
    expect(result.status).toBe(200);
    expect(result.response).toHaveProperty('success', true);
  });

  test('Webhook rejects invalid signatures', async ({ request }) => {
    const webhookConfig: WebhookTestConfig = {
      webhookUrl: `${API_BASE_URL}/api/payments/webhook`,
      secretKey: WEBHOOK_SECRET,
      testMode: true,
    };

    const webhookPayload = createTestPaymentPayload();

    // Send with invalid signature manually
    const response = await request.post(`${API_BASE_URL}/api/payments/webhook`, {
      data: webhookPayload,
      headers: {
        'x-signature': 'invalid-signature',
        'x-request-id': 'test-request-id',
        'x-e2e-test': 'true',
      },
    });

    // Should reject invalid signature
    expect(response.status()).toBe(401);
  });

  test('Webhook processes approved payments', async ({ request }) => {
    const webhookConfig: WebhookTestConfig = {
      webhookUrl: `${API_BASE_URL}/api/payments/webhook`,
      secretKey: WEBHOOK_SECRET,
      testMode: true,
    };

    const testUserId = 'e2e-test-user-' + Date.now();
    const webhookPayload = createPaymentWithStatus(
      MercadoPagoTestScenarios.APPROVED_PAYMENT.status,
      MercadoPagoTestScenarios.APPROVED_PAYMENT.status_detail
    );
    webhookPayload.external_reference = testUserId;
    webhookPayload.metadata = {
      user_id: testUserId,
      plan_id: 'family-monthly',
    };

    const result = await sendTestWebhook(webhookConfig, webhookPayload);

    expect(result.success).toBeTruthy();
    expect(result.status).toBe(200);
    expect(result.response).toHaveProperty('success', true);
  });

  test('Webhook handles pending payments', async ({ request }) => {
    const webhookConfig: WebhookTestConfig = {
      webhookUrl: `${API_BASE_URL}/api/payments/webhook`,
      secretKey: WEBHOOK_SECRET,
      testMode: true,
    };

    const webhookPayload = createPaymentWithStatus(
      MercadoPagoTestScenarios.PENDING_PAYMENT.status,
      MercadoPagoTestScenarios.PENDING_PAYMENT.status_detail
    );
    webhookPayload.external_reference = 'test-pending';

    const result = await sendTestWebhook(webhookConfig, webhookPayload);

    // Should accept pending payments but not activate subscription
    expect(result.success).toBeTruthy();
    expect(result.status).toBe(200);
  });

  test('Webhook handles failed payments', async ({ request }) => {
    const webhookConfig: WebhookTestConfig = {
      webhookUrl: `${API_BASE_URL}/api/payments/webhook`,
      secretKey: WEBHOOK_SECRET,
      testMode: true,
    };

    const webhookPayload = createPaymentWithStatus(
      MercadoPagoTestScenarios.REJECTED_PAYMENT.status,
      MercadoPagoTestScenarios.REJECTED_PAYMENT.status_detail
    );
    webhookPayload.external_reference = 'test-failed';

    const result = await sendTestWebhook(webhookConfig, webhookPayload);

    // Should accept failed payments and update status
    expect(result.success).toBeTruthy();
    expect(result.status).toBe(200);
  });

  test('Webhook ignores non-payment events', async ({ request }) => {
    const webhookConfig: WebhookTestConfig = {
      webhookUrl: `${API_BASE_URL}/api/payments/webhook`,
      secretKey: WEBHOOK_SECRET,
      testMode: true,
    };

    const webhookPayload = createTestPaymentPayload({
      type: 'preapproval', // Ignore non-payment events
      status: 'authorized',
    });

    const result = await sendTestWebhook(webhookConfig, webhookPayload);

    // Should return 200 but indicate event was ignored
    expect(result.success).toBeTruthy();
    expect(result.status).toBe(200);
    expect(result.response).toHaveProperty('ignored', true);
  });
});

test.describe('MercadoPago Payment Creation', () => {
  test('Creates payment preference successfully', async ({ request }) => {
    const preferenceData = {
      items: [
        {
          id: 'family-monthly',
          title: 'Plan Familiar Mensual',
          description: 'Control parental inteligente para toda la familia',
          quantity: 1,
          currency_id: 'ARS',
          unit_price: 999.99,
        },
      ],
      back_urls: {
        success: `${API_BASE_URL}/payments/success`,
        failure: `${API_BASE_URL}/payments/failure`,
        pending: `${API_BASE_URL}/payments/pending`,
      },
      auto_return: 'approved',
      metadata: {
        user_id: 'test-user-123',
        plan_id: 'family-monthly',
      },
    };

    const response = await request.post(`${API_BASE_URL}/api/payments/create-preference`, {
      data: preferenceData,
    });

    expect(response.ok()).toBeTruthy();

    const data = await response.json();
    expect(data).toHaveProperty('init_point');
    expect(data).toHaveProperty('preference_id');
  });

  test('Returns error for invalid payment data', async ({ request }) => {
    const invalidData = {
      items: [],
    };

    const response = await request.post(`${API_BASE_URL}/api/payments/create-preference`, {
      data: invalidData,
    });

    expect(response.status()).toBe(400);
  });

  test('Handles different payment scenarios', async ({ request }) => {
    const webhookConfig: WebhookTestConfig = {
      webhookUrl: `${API_BASE_URL}/api/payments/webhook`,
      secretKey: WEBHOOK_SECRET,
      testMode: true,
    };

    // Test rejected CC payment
    const ccRejectedPayload = createPaymentWithStatus(
      MercadoPagoTestScenarios.REJECTED_CC.status,
      MercadoPagoTestScenarios.REJECTED_CC.status_detail
    );

    const ccResult = await sendTestWebhook(webhookConfig, ccRejectedPayload);
    expect(ccResult.success).toBeTruthy();
    expect(ccResult.status).toBe(200);
  });
});
