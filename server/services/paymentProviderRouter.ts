/**
 * Payment Provider Router - Smart provider selection
 *
 * Routes payments to appropriate provider:
 * - B2C individual → Mercado Pago
 * - B2B enterprise → DLocal
 * - Crypto → Web3
 */

import { isDLocalConfigured } from './dlocal.js';
import { isConfigured as isMPConfigured } from './mercadoPago.js';

export type PaymentContext = 'b2c' | 'b2b' | 'crypto';

export interface ProviderConfig {
  provider: 'mercadopago' | 'dlocal' | 'web3';
  configured: boolean;
  reason: string;
}

/**
 * Select payment provider based on context
 */
export function selectPaymentProvider(context: PaymentContext): ProviderConfig {
  switch (context) {
    case 'b2c':
      if (isMPConfigured()) {
        return {
          provider: 'mercadopago',
          configured: true,
          reason: 'B2C payments use Mercado Pago',
        };
      }
      return {
        provider: 'mercadopago',
        configured: false,
        reason: 'Mercado Pago not configured',
      };

    case 'b2b':
      if (isDLocalConfigured()) {
        return {
          provider: 'dlocal',
          configured: true,
          reason: 'B2B enterprise payments use DLocal',
        };
      }
      // Fallback to Mercado Pago if DLocal not configured
      if (isMPConfigured()) {
        return {
          provider: 'mercadopago',
          configured: true,
          reason: 'DLocal not configured, falling back to Mercado Pago',
        };
      }
      return {
        provider: 'dlocal',
        configured: false,
        reason: 'Neither DLocal nor Mercado Pago configured',
      };

    case 'crypto':
      return {
        provider: 'web3',
        configured: true,
        reason: 'Crypto payments use Web3 (BYE Token + Bitcoin)',
      };

    default:
      return {
        provider: 'mercadopago',
        configured: isMPConfigured(),
        reason: 'Default to Mercado Pago',
      };
  }
}
