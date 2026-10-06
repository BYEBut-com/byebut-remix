/**
 * Mercado Pago Checkout Module (LEGACY)
 *
 * @deprecated This module contains legacy checkout preference functionality.
 * Use orders.ts (Orders API) for enterprise robustness instead.
 *
 * This module is maintained for backward compatibility only.
 */

import { Preference } from 'mercadopago';

// ─── Client Instances (will be initialized from main module) ─────────────────────

let preference: Preference;
let mpAccessToken: string;
let FORCE_SIMULATION: boolean;

/**
 * Initialize checkout module with required dependencies
 */
export function initializeCheckoutModule(deps: {
  preference: Preference;
  mpAccessToken: string;
  FORCE_SIMULATION: boolean;
}): void {
  preference = deps.preference;
  mpAccessToken = deps.mpAccessToken;
  FORCE_SIMULATION = deps.FORCE_SIMULATION;
  console.log('[MercadoPago] Checkout module initialized (LEGACY)');
}

// ─── Legacy Checkout Preference Function ───────────────────────────────────────

/**
 * Create a one-time checkout preference for Mercado Pago (LEGACY - use createOrder instead)
 * @deprecated Use createOrder for enterprise robustness
 */
export async function createCheckoutPreference(params: {
  items: Array<{ title: string; quantity: number; unitPrice: number; currencyId: string }>;
  payerEmail: string;
  externalReference: string;
  backUrls: { success: string; failure: string; pending: string };
  autoReturn: 'approved' | 'all';
}): Promise<{ id: string; initPoint: string; sandboxInitPoint: string }> {
  console.warn(
    '[MercadoPago] ⚠️  createCheckoutPreference is deprecated. Use createOrder for enterprise robustness.'
  );

  // Validate configuration first
  if (!mpAccessToken) {
    const errorMsg =
      '[MercadoPago] ❌ PAYMENT ERROR: MERCADOPAGO_ACCESS_TOKEN not configured. ' +
      'Checkout preferences cannot be created without payment provider configuration. ' +
      'Contact your system administrator.';
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  if (FORCE_SIMULATION) {
    return {
      id: `sim-pref-${Date.now()}`,
      initPoint: `https://www.mercadopago.com/checkout/v1/redirect?pref_id=SIM-${Date.now()}`,
      sandboxInitPoint: '',
    };
  }

  try {
    const body = {
      items: params.items.map((item) => ({
        id: item.title,
        title: item.title,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        currency_id: item.currencyId,
      })),
      payer: { email: params.payerEmail },
      external_reference: params.externalReference,
      back_urls: params.backUrls,
      auto_return: params.autoReturn,
    };

    const result = await preference.create({ body });

    return {
      id: result.id || '',
      initPoint: result.init_point || '',
      sandboxInitPoint: result.sandbox_init_point || '',
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating preference:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create checkout preference'
    );
  }
}
