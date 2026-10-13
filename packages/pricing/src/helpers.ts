/**
 * ByeBut Pricing Helper Functions
 * Calculations and utilities for pricing operations
 */

import { CORPORATE_TIERS } from './constants.js';
import type {
  CorporateTier,
  PerformancePricingConfig,
  ESGPricingConfig,
  HybridPricingConfig,
  PerformanceBillResult,
  ESGRevenueShareResult,
  HybridBillResult,
  CorporateTotalResult,
  BillingCycle,
} from './types.js';

// ═══════════════════════════════════════════════════════════════════════════════
// CORPORATE TIER LOOKUPS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Gets the corporate tier for a given number of seats
 * @param seats - Number of seats
 * @returns The matching corporate tier
 * @throws Error if no tier can be found
 */
export function getCorporateTier(seats: number): CorporateTier {
  const tier = CORPORATE_TIERS.find((item) => seats >= item.minSeats && seats <= item.maxSeats);
  if (tier) return tier;

  const fallback = CORPORATE_TIERS[CORPORATE_TIERS.length - 1];
  if (!fallback) throw new Error('Corporate pricing tiers are not configured');
  return fallback;
}

/**
 * Calculates total corporate billing cost
 * @param seats - Number of seats
 * @param cycle - Billing cycle (monthly or annual)
 * @returns Calculated cost breakdown with tier information
 */
export function calculateCorporateTotal(
  seats: number,
  cycle: BillingCycle = 'monthly'
): CorporateTotalResult {
  const tier = getCorporateTier(seats);
  if (tier.label === 'Custom') return { perSeat: 0, total: 0, tier };
  const perSeat = cycle === 'annual' ? tier.annualPerSeatUSD : tier.monthlyPerSeatUSD;
  return { perSeat, total: perSeat * seats * (cycle === 'annual' ? 12 : 1), tier };
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEVICE LIMITS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calculates max devices for a given plan type
 * @param planType - Type of plan
 * @returns Maximum number of devices allowed
 */
export function calculateMaxDevices(planType: 'free' | 'family' | 'enterprise' | 'school'): number {
  switch (planType) {
    case 'enterprise':
      return 1000;
    case 'family':
      return 20; // From legacy FAMILY_PRICING.premium.maxDevices
    case 'school':
      return 500;
    case 'free':
      return 1;
    default:
      return 1;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PERFORMANCE BILLING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula el costo de performance billing basado en ahorro
 * @param pricing - Configuration for performance pricing
 * @param baselineValue - Baseline energy/CO2 value
 * @param currentValue - Current energy/CO2 value
 * @returns Detailed billing breakdown with ROI
 */
export function calculatePerformanceBill(
  pricing: PerformancePricingConfig,
  baselineValue: number,
  currentValue: number
): PerformanceBillResult {
  const savings = baselineValue - currentValue;
  const performanceFee = savings * pricing.perUnitUSD;
  const total = pricing.monthlyBaseUSD + performanceFee;

  return {
    setupFee: pricing.setupFeeUSD,
    monthlyBase: pricing.monthlyBaseUSD,
    performanceFee,
    total,
    clientSavings: savings * 0.15, // Assuming $0.15/kWh or equivalent value
    roi: savings > 0 ? ((savings * 0.15 - total) / total) * 100 : 0,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// HYBRID BILLING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula hybrid billing (subscription + performance)
 * @param pricing - Configuration for hybrid pricing
 * @param units - Number of units (seats, students, beds)
 * @param energySavingsKwh - Energy savings in kWh
 * @returns Detailed billing breakdown
 */
export function calculateHybridBill(
  pricing: HybridPricingConfig,
  units: number,
  energySavingsKwh: number
): HybridBillResult {
  const perUnitFee = units * pricing.perUnitUSD;
  const performanceFee = pricing.performanceShareUSD
    ? energySavingsKwh * pricing.performanceShareUSD
    : energySavingsKwh * 0.15 * (pricing.energySharePercent || 0);
  const total = pricing.monthlyBaseUSD + perUnitFee + performanceFee;

  return {
    monthlyBase: pricing.monthlyBaseUSD,
    perUnitFee,
    performanceFee,
    total,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// ESG REVENUE SHARE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula revenue share para ESG certification
 * @param pricing - Configuration for ESG pricing
 * @param annualSavingsUSD - Annual savings in USD
 * @returns Detailed revenue share breakdown with ROI
 */
export function calculateESGRevenueShare(
  pricing: ESGPricingConfig,
  annualSavingsUSD: number
): ESGRevenueShareResult {
  const revenueShare = annualSavingsUSD * pricing.revenueSharePercent;
  const totalFirstYear = pricing.certificationFeeUSD + revenueShare;

  return {
    certificationFee: pricing.certificationFeeUSD,
    revenueShare,
    annualRenewal: pricing.annualRenewalUSD,
    totalFirstYear,
    roi: annualSavingsUSD > 0 ? ((annualSavingsUSD - totalFirstYear) / totalFirstYear) * 100 : 0,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// FORMATTING & UTILITIES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Formatea USD con 2 decimales
 * @param amount - Amount to format
 * @returns Formatted USD string
 */
export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Calcula descuento anual
 * @param monthlyPrice - Monthly price
 * @param annualPrice - Annual price
 * @returns Discount percentage
 */
export function calculateAnnualDiscount(monthlyPrice: number, annualPrice: number): number {
  const annualMonthly = monthlyPrice * 12;
  const discount = ((annualMonthly - annualPrice) / annualMonthly) * 100;
  return Math.round(discount * 100) / 100;
}

/**
 * Validates if a pricing tier is custom
 * @param tier - Corporate tier to validate
 * @returns True if tier is custom
 */
export function isCustomTier(tier: CorporateTier): boolean {
  return tier.label === 'Custom';
}

/**
 * Gets total seats range for a tier
 * @param tier - Corporate tier
 * @returns Seats range as string
 */
export function getTiersSeatsRange(tier: CorporateTier): string {
  if (tier.maxSeats === Infinity) {
    return `${tier.minSeats}+`;
  }
  return `${tier.minSeats}-${tier.maxSeats}`;
}
