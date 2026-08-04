/**
 * Webhook Testing Utilities
 * 
 * Helper functions for testing webhooks in E2E tests.
 * Includes signature generation, payload validation, and test utilities.
 */

import crypto from 'crypto';

export interface WebhookPayload {
  id: string;
  type: string;
  status?: string;
  status_detail?: string;
  transaction_amount?: number;
  external_reference?: string;
  metadata?: Record<string, any>;
}

export interface WebhookTestConfig {
  webhookUrl: string;
  secretKey: string;
  testMode?: boolean;
}

/**
 * Generate a MercadoPago-style webhook signature
 */
export function generateWebhookSignature(
  payload: WebhookPayload,
  secretKey: string
): string {
  const payloadString = JSON.stringify(payload);
  return crypto
    .createHmac('sha256', secretKey)
    .update(payloadString)
    .digest('hex');
}

/**
 * Create a test payment payload
 */
export function createTestPaymentPayload(
  overrides: Partial<WebhookPayload> = {}
): WebhookPayload {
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
      environment: 'staging'
    },
    ...overrides
  };
}

/**
 * Create a test payment with specific status
 */
export function createPaymentWithStatus(
  status: 'approved' | 'pending' | 'rejected',
  statusDetail: string
): WebhookPayload {
  return createTestPaymentPayload({
    status,
    status_detail: statusDetail
  });
}

/**
 * Validate webhook signature
 */
export function validateWebhookSignature(
  payload: WebhookPayload,
  signature: string,
  secretKey: string
): boolean {
  const expectedSignature = generateWebhookSignature(payload, secretKey);
  return signature === expectedSignature;
}

/**
 * Send webhook to test endpoint
 */
export async function sendTestWebhook(
  config: WebhookTestConfig,
  payload: WebhookPayload
): Promise<{ success: boolean; status: number; response: any }> {
  const signature = generateWebhookSignature(payload, config.secretKey);
  
  try {
    const response = await fetch(config.webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-signature': signature,
        'x-request-id': `test-${Date.now()}`,
        'x-e2e-test': 'true'
      },
      body: JSON.stringify(payload)
    });

    const responseData = await response.json();
    
    return {
      success: response.ok,
      status: response.status,
      response: responseData
    };
  } catch (error) {
    return {
      success: false,
      status: 0,
      response: { error: String(error) }
    };
  }
}

/**
 * Send multiple webhooks for stress testing
 */
export async function sendBulkWebhooks(
  config: WebhookTestConfig,
  count: number,
  delayMs: number = 100
): Promise<Array<{ success: boolean; status: number }>> {
  const results = [];
  
  for (let i = 0; i < count; i++) {
    const payload = createTestPaymentPayload({
      id: `bulk_${Date.now()}_${i}`,
      external_reference: `bulk_test_${i}`
    });
    
    const result = await sendTestWebhook(config, payload);
    results.push({
      success: result.success,
      status: result.status
    });
    
    if (delayMs > 0) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  
  return results;
}

/**
 * Wait for webhook processing completion
 */
export async function waitForWebhookProcessing(
  checkUrl: string,
  maxAttempts: number = 10,
  delayMs: number = 1000
): Promise<boolean> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const response = await fetch(checkUrl);
      if (response.ok) {
        const data = await response.json();
        if (data.processed === true) {
          return true;
        }
      }
    } catch (error) {
      // Continue trying
    }
    
    await new Promise(resolve => setTimeout(resolve, delayMs));
  }
  
  return false;
}

/**
 * MercadoPago test scenarios
 */
export const MercadoPagoTestScenarios = {
  APPROVED_PAYMENT: {
    status: 'approved',
    status_detail: 'accredited',
    description: 'Successfully completed payment'
  },
  PENDING_PAYMENT: {
    status: 'pending',
    status_detail: 'pending_contingency',
    description: 'Payment pending contingency'
  },
  REJECTED_PAYMENT: {
    status: 'rejected',
    status_detail: 'rejected_insufficient_amount',
    description: 'Payment rejected due to insufficient funds'
  },
  REJECTED_CC: {
    status: 'rejected',
    status_detail: 'rejected_cc_rejected',
    description: 'Payment rejected by credit card issuer'
  }
};