/**
 * Mercado Pago Refunds Module
 * 
 * Handles all payment cancellation and refund functions.
 * This module focuses on managing payment reversals and balance checks.
 */

import { Payment } from 'mercadopago';

// ─── Client Instances (will be initialized from main module) ─────────────────────

let paymentClient: Payment;
let mpAccessToken: string;
let FORCE_SIMULATION: boolean;

/**
 * Initialize refunds module with required dependencies
 */
export function initializeRefundsModule(deps: {
  paymentClient: Payment;
  mpAccessToken: string;
  FORCE_SIMULATION: boolean;
}): void {
  paymentClient = deps.paymentClient;
  mpAccessToken = deps.mpAccessToken;
  FORCE_SIMULATION = deps.FORCE_SIMULATION;
  console.log('[MercadoPago] Refunds module initialized');
}

// ─── Cancellation and Refund Functions ─────────────────────────────────────────

/**
 * Cancela un pago (solo para pagos pendientes o en proceso)
 */
export async function cancelPayment(paymentId: string) {
  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - cancelling payment:', paymentId);
    return {
      id: paymentId,
      status: 'cancelled',
      date_created: new Date().toISOString(),
    };
  }

  try {
    const payment = await paymentClient.cancel({
      id: paymentId,
    });

    console.log('[MercadoPago] Payment cancelled:', paymentId);
    return payment;
  } catch (error) {
    console.error('[MercadoPago] Error cancelling payment:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to cancel payment'
    );
  }
}

/**
 * Reembolso total de un pago
 * Implementación usando REST API directa (bypass SDK limitation)
 * 
 * @see https://www.mercadopago.com/developers/en/reference/chargebacks/_payments_id_refunds/post
 */
export async function refundPayment(paymentId: string) {
  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - refunding payment:', paymentId);
    return {
      id: paymentId,
      status: 'refunded',
      refund_amount: 100,
      date_created: new Date().toISOString(),
    };
  }

  try {
    // Use REST API directly since SDK doesn't support refunds
    const response = await fetch(
      `https://api.mercadopago.com/v1/payments/${paymentId}/refunds`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${mpAccessToken}`,
          'Content-Type': 'application/json',
        },
        // Empty body for full refund
        body: JSON.stringify({}),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        `Mercado Pago API error: ${response.status} - ${JSON.stringify(errorData)}`
      );
    }

    const refundData = await response.json();
    console.log('[MercadoPago] Payment refunded successfully:', paymentId);
    
    return refundData;
  } catch (error) {
    console.error('[MercadoPago] Error refunding payment:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to refund payment'
    );
  }
}

/**
 * Reembolso parcial de un pago
 * Implementación usando REST API directa (bypass SDK limitation)
 * 
 * @param paymentId - ID del pago a reembolsar
 * @param amount - Monto a reembolsar (debe ser menor al monto total)
 * @param reason - Razón del reembolso (opcional)
 * 
 * @see https://www.mercadopago.com/developers/en/reference/chargebacks/_payments_id_refunds/post
 */
export async function partialRefundPayment(
  paymentId: string,
  amount: number,
  reason?: string
) {
  if (FORCE_SIMULATION) {
    console.log('[MercadoPago] Simulation mode - partial refund:', paymentId, amount);
    return {
      id: paymentId,
      status: 'partially_refunded',
      refund_amount: amount,
      reason: reason || 'Partial refund',
      date_created: new Date().toISOString(),
    };
  }

  try {
    // Validate amount is positive
    if (amount <= 0) {
      throw new Error('Refund amount must be positive');
    }

    // Use REST API directly since SDK doesn't support refunds
    const requestBody: { amount: number; metadata?: { reason?: string } } = {
      amount,
    };

    // Add metadata if reason provided
    if (reason) {
      requestBody.metadata = { reason };
    }

    const response = await fetch(
      `https://api.mercadopago.com/v1/payments/${paymentId}/refunds`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${mpAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        `Mercado Pago API error: ${response.status} - ${JSON.stringify(errorData)}`
      );
    }

    const refundData = await response.json();
    console.log('[MercadoPago] Partial refund processed successfully:', paymentId, amount);
    
    return refundData;
  } catch (error) {
    console.error('[MercadoPago] Error processing partial refund:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to process partial refund'
    );
  }
}

/**
 * Obtiene detalles de reembolso de un pago
 */
export async function getRefundDetails(paymentId: string) {
  try {
    const payment = await paymentClient.get({
      id: paymentId,
    });

    return {
      paymentId: payment.id,
      refundDetails: payment.refunds || [],
      totalRefunded: payment.transaction_amount_refunded || 0,
      originalAmount: payment.transaction_amount,
      remainingAmount: (payment.transaction_amount ?? 0) - (payment.transaction_amount_refunded || 0),
      currency: payment.currency_id,
    };
  } catch (error) {
    console.error('[MercadoPago] Error fetching refund details:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to fetch refund details'
    );
  }
}

/**
 * Verifica si hay saldo disponible para reembolso
 */
export async function checkAvailableBalance(requiredAmount: number): Promise<boolean> {
  if (FORCE_SIMULATION) {
    return true; // Always have balance in simulation
  }

  try {
    const response = await fetch(
      'https://api.mercadopago.com/v1/account/balance',
      {
        headers: {
          'Authorization': `Bearer ${mpAccessToken}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to check balance');
    }

    const data: any = await response.json();
    const availableBalance = data.available_balance || 0;

    return availableBalance >= requiredAmount;
  } catch (error) {
    console.error('[MercadoPago] Error checking balance:', error);
    throw error;
  }
}

/**
 * Cancela pagos vencidos automáticamente (más de 30 días)
 */
export async function cancelExpiredPayments() {
  try {
    // Simplified version - use empty search to get recent payments
    // The Mercado Pago API types are complex, so we'll use a minimal approach
    // @ts-ignore - Mercado Pago types are not fully compatible
    const payments = await paymentClient.search({});

    let cancelledCount = 0;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    for (const payment of payments.results ?? []) {
      try {
        // Check if payment is older than 30 days and pending
        const paymentDate = new Date(payment.date_created ?? 0);
        if (payment.id && paymentDate < thirtyDaysAgo && payment.status === 'pending') {
          await cancelPayment(payment.id);
          cancelledCount++;
        }
      } catch (error) {
        console.error(`[MercadoPago] Error cancelling expired payment ${payment.id}:`, error);
      }
    }

    console.log(`[MercadoPago] Cancelled ${cancelledCount} expired payments`);
    return { cancelledCount };
  } catch (error) {
    console.error('[MercadoPago] Error cancelling expired payments:', error);
    throw error;
  }
}
