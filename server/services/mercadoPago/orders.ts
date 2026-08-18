/**
 * Mercado Pago Orders Module
 * 
 * Handles Orders API functions for enterprise-robust payment management.
 * Orders API provides better control, consistency, and webhook integration.
 */

import { Order } from 'mercadopago';

// ─── Client Instances (will be initialized from main module) ─────────────────────

let orderClient: Order;
let mpAccessToken: string;
let FORCE_SIMULATION: boolean;

/**
 * Initialize orders module with required dependencies
 */
export function initializeOrdersModule(deps: {
  orderClient: Order;
  mpAccessToken: string;
  FORCE_SIMULATION: boolean;
}): void {
  orderClient = deps.orderClient;
  mpAccessToken = deps.mpAccessToken;
  FORCE_SIMULATION = deps.FORCE_SIMULATION;
  console.log('[MercadoPago] Orders module initialized');
}

// ─── Orders API Functions ─────────────────────────────────────────────────────

/**
 * Create an order using Mercado Pago Orders API for enterprise robustness
 * Orders API provides better control, consistency, and webhook integration
 */
export async function createOrder(params: {
  items: Array<{ title: string; quantity: number; unitPrice: number; currencyId: string }>;
  payerEmail: string;
  externalReference?: string;
  backUrls?: { success: string; failure: string; pending: string };
  autoReturn?: 'approved' | 'all';
}): Promise<{
  id: string;
  initPoint: string;
  sandboxInitPoint: string;
  orderStatus: string;
}> {
  // Validate configuration first
  if (!mpAccessToken) {
    const errorMsg =
      '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured. ' +
      'Orders cannot be created without payment provider configuration. ' +
      'Contact your system administrator.';
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  if (FORCE_SIMULATION) {
    return {
      id: `sim-order-${Date.now()}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?order_id=SIM-${Date.now()}`,
      sandboxInitPoint: '',
      orderStatus: 'created',
    };
  }

  try {
    const totalAmount = params.items.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0);
    
    const body = {
      type: 'online',
      prefer_network: 'all',
      external_reference: params.externalReference || `BB-ORDER-${Date.now()}`,
      title: 'ByeBut Purchase',
      description: 'Digital wellness platform purchase',
      expiration_date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
      total_amount: totalAmount.toString(),
      items: params.items.map((item) => ({
        sku_number: item.title.substring(0, 100).replace(/\s+/g, '-').toLowerCase(),
        title: item.title,
        description: item.title,
        unit_price: item.unitPrice.toString(),
        quantity: item.quantity,
        currency_id: item.currencyId || 'ARS',
        total_amount: (item.unitPrice * item.quantity).toString(),
      })),
      payer: { email: params.payerEmail },
      back_urls: params.backUrls || {
        success: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/success`,
        failure: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/failure`,
        pending: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/pending`,
      },
      notification_url: process.env.MERCADOPAGO_WEBHOOK_URL
        || `${process.env.FRONTEND_URL || 'http://localhost:3000'}/api/mercado-pago/webhook`,
      metadata: {
        integration: 'byebut-platform',
        api_version: 'v1',
        enterprise_mode: true,
      },
    };

    const result = await orderClient.create({ body });

    console.log('[MercadoPago] Order created:', {
      id: result.id,
      status: result.status,
    });

    // Orders API uses different URL structure - construct from order ID
    const checkoutUrl = `https://www.mercadopago.com/checkout/v1/redirect?order_id=${result.id}`;

    return {
      id: result.id || '',
      initPoint: checkoutUrl,
      sandboxInitPoint: checkoutUrl, // Same URL for sandbox
      orderStatus: result.status || 'created',
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating order:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create order'
    );
  }
}

/**
 * Get order details by ID
 */
export async function getOrder(orderId: string) {
  try {
    const order = await orderClient.get({ id: orderId });
    return order;
  } catch (error) {
    console.error('[MercadoPago] Error fetching order:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to fetch order'
    );
  }
}
