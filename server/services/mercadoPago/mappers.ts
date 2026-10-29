/**
 * Mercado Pago Mappers Module
 *
 * Contains pure mapping functions and calculation helpers.
 * This is a low-risk module with pure functions that don't have side effects.
 */

import { calculateMaxDevices as calcMaxDevicesCfg } from '../../config/pricing.js';
import type { PaymentRecord } from './types.js';

/**
 * Determine plan type based on amount and reference
 */
export function determinePlanType(
  amount: number,
  reference: string
): 'free' | 'family' | 'enterprise' {
  // Extract plan type from reference if available
  if (reference.toLowerCase().includes('family')) return 'family';
  if (reference.toLowerCase().includes('enterprise')) return 'enterprise';

  // Fallback to amount-based logic
  if (amount > 100) return 'enterprise';
  if (amount > 20) return 'family';
  return 'free';
}

/**
 * Calculate max devices based on plan type
 */
export function calculateMaxDevices(planType: 'free' | 'family' | 'enterprise' | 'school'): number {
  return calcMaxDevicesCfg(planType);
}

/**
 * Map Mercado Pago payment status to internal status
 */
export function mapPaymentStatus(status: string): PaymentRecord['status'] {
  switch (status) {
    case 'approved':
      return 'approved';
    case 'pending':
    case 'in_process':
      return 'pending';
    case 'rejected':
      return 'rejected';
    case 'cancelled':
      return 'cancelled';
    case 'refunded':
      return 'refunded';
    default:
      return 'pending';
  }
}
