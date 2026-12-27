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
 * Formatea UYU en formato moneda uruguaya ($ 390)
 * @param amount - Monto en pesos uruguayos
 * @returns Cadena formateada
 */
export function formatUYU(amount: number): string {
  return `$ ${amount.toLocaleString('es-UY', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

/**
 * Formatea según la moneda indicada (UYU o USD)
 * @param amount - Monto numérico
 * @param currency - Código de moneda (default: 'UYU')
 * @returns Cadena formateada
 */
export function formatCurrency(amount: number, currency: string = 'UYU'): string {
  if (currency.toUpperCase() === 'UYU') {
    return formatUYU(amount);
  }
  return formatUSD(amount);
}

/**
 * Obtiene el precio y moneda correctos para un plan familiar evitando sustituciones literales
 * @param plan - Configuración del plan familiar
 * @param cycle - Ciclo de facturación ('monthly' | 'annual')
 * @param currency - Moneda solicitada (default: 'UYU')
 * @returns Objeto con el monto y la moneda normalizada
 */
export function getFamilyPlanPrice(
  plan: {
    monthlyUSD: number;
    annualUSD?: number;
    monthlyUYU?: number;
    annualUYU?: number;
  },
  cycle: 'monthly' | 'annual',
  currency: string = 'UYU'
): { amount: number; currency: 'UYU' | 'USD' } {
  const norm = currency?.toUpperCase() || 'UYU';
  if (norm === 'UYU') {
    const amount = cycle === 'annual' ? (plan.annualUYU ?? 3900) : (plan.monthlyUYU ?? 390);
    return { amount, currency: 'UYU' };
  }
  const amount = cycle === 'annual' ? (plan.annualUSD ?? 99.99) : (plan.monthlyUSD ?? 9.99);
  return { amount, currency: 'USD' };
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

// ═══════════════════════════════════════════════════════════════════════════════
// CURRENCY CONVERSION
// ═══════════════════════════════════════════════════════════════════════════════

declare const process: { env?: Record<string, string | undefined> } | undefined;

/**
 * Snapshot de tasas de cambio (base USD) — refrescado 2026-12-27.
 * Fuentes: BCU vía datosuruguay.com (UYU, cierre 2026-12-24) y
 * Frankfurter/ECB (EUR, ARS, BRL, MXN, CLP, COP, PEN, 2026-12-27).
 * Override por env: BYEBUT_FX_RATE_<MONEDA> (ej. BYEBUT_FX_RATE_UYU=41.5).
 * Sigue siendo snapshot estático — el rate vivo queda como follow-up P1
 * (market_data/uy_indices o API route de Next).
 */
const DEFAULT_EXCHANGE_RATES: Record<string, number> = {
  USD: 1.0, // Base currency
  UYU: 41.3, // 1 USD = 41.3 UYU (BCU 2026-12-24)
  EUR: 0.935, // 1 USD = 0.935 EUR
  ARS: 1629.0, // 1 USD = 1629 ARS
  BRL: 5.65, // 1 USD = 5.65 BRL
  MXN: 19.92, // 1 USD = 19.92 MXN
  CLP: 1015.0, // 1 USD = 1015 CLP
  COP: 3400.0, // 1 USD = 3400 COP
  PEN: 3.49, // 1 USD = 3.49 PEN
};

/** Tasa USD→currency con override opcional por env BYEBUT_FX_RATE_<CCY>. */
function fxRateFor(currency: string): number | undefined {
  if (!currency) return undefined;
  const code = currency.toUpperCase();
  if (typeof process !== 'undefined' && process.env) {
    const envRate = Number(process.env[`BYEBUT_FX_RATE_${code}`]);
    if (Number.isFinite(envRate) && envRate > 0) return envRate;
  }
  return DEFAULT_EXCHANGE_RATES[code];
}

/**
 * Converts amount from USD to target currency
 * @param amount - Amount in USD
 * @param toCurrency - Target currency code (e.g., 'UYU', 'EUR')
 * @param customRate - Optional custom exchange rate (overrides default)
 * @returns Converted amount in target currency
 */
export function convertCurrency(amount: number, toCurrency: string, customRate?: number): number {
  if (!toCurrency || toCurrency.toUpperCase() === 'USD') return amount;
  const rate = customRate ?? fxRateFor(toCurrency);
  if (!rate) {
    console.warn(`No exchange rate found for ${toCurrency}, using USD`);
    return amount;
  }
  return amount * rate;
}

/**
 * Gets exchange rate for a currency pair
 * @param fromCurrency - Source currency (default: 'USD')
 * @param toCurrency - Target currency
 * @param customRate - Optional custom exchange rate
 * @returns Exchange rate
 */
export function getExchangeRate(
  fromCurrency: string = 'USD',
  toCurrency: string,
  customRate?: number
): number {
  if (customRate) return customRate;
  if (fromCurrency.toUpperCase() === toCurrency?.toUpperCase()) return 1;

  const fromRate = fxRateFor(fromCurrency) || 1;
  const toRate = fxRateFor(toCurrency || 'USD');

  if (!toRate) {
    console.warn(`No exchange rate found for ${toCurrency}`);
    return 1;
  }

  // Cross rate calculation: (toRate / fromRate)
  return toRate / fromRate;
}

/**
 * Formats price with currency symbol based on locale
 * @param amount - Amount to format
 * @param currency - Currency code (default: 'USD')
 * @param locale - Locale for formatting (default: 'en-US')
 * @returns Formatted price string
 */
export function formatPrice(
  amount: number,
  currency: string = 'USD',
  locale: string = 'en-US'
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch (e) {
    // Fallback to simple formatting
    return `${currency.toUpperCase()} ${amount.toFixed(2)}`;
  }
}
