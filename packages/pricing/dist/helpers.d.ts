/**
 * ByeBut Pricing Helper Functions
 * Calculations and utilities for pricing operations
 */
import type { CorporateTier, PerformancePricingConfig, ESGPricingConfig, HybridPricingConfig, PerformanceBillResult, ESGRevenueShareResult, HybridBillResult, CorporateTotalResult, BillingCycle } from './types.js';
/**
 * Gets the corporate tier for a given number of seats
 * @param seats - Number of seats
 * @returns The matching corporate tier
 * @throws Error if no tier can be found
 */
export declare function getCorporateTier(seats: number): CorporateTier;
/**
 * Calculates total corporate billing cost
 * @param seats - Number of seats
 * @param cycle - Billing cycle (monthly or annual)
 * @returns Calculated cost breakdown with tier information
 */
export declare function calculateCorporateTotal(seats: number, cycle?: BillingCycle): CorporateTotalResult;
/**
 * Calculates max devices for a given plan type
 * @param planType - Type of plan
 * @returns Maximum number of devices allowed
 */
export declare function calculateMaxDevices(planType: 'free' | 'family' | 'enterprise' | 'school'): number;
/**
 * Calcula el costo de performance billing basado en ahorro
 * @param pricing - Configuration for performance pricing
 * @param baselineValue - Baseline energy/CO2 value
 * @param currentValue - Current energy/CO2 value
 * @returns Detailed billing breakdown with ROI
 */
export declare function calculatePerformanceBill(pricing: PerformancePricingConfig, baselineValue: number, currentValue: number): PerformanceBillResult;
/**
 * Calcula hybrid billing (subscription + performance)
 * @param pricing - Configuration for hybrid pricing
 * @param units - Number of units (seats, students, beds)
 * @param energySavingsKwh - Energy savings in kWh
 * @returns Detailed billing breakdown
 */
export declare function calculateHybridBill(pricing: HybridPricingConfig, units: number, energySavingsKwh: number): HybridBillResult;
/**
 * Calcula revenue share para ESG certification
 * @param pricing - Configuration for ESG pricing
 * @param annualSavingsUSD - Annual savings in USD
 * @returns Detailed revenue share breakdown with ROI
 */
export declare function calculateESGRevenueShare(pricing: ESGPricingConfig, annualSavingsUSD: number): ESGRevenueShareResult;
/**
 * Formatea USD con 2 decimales
 * @param amount - Amount to format
 * @returns Formatted USD string
 */
export declare function formatUSD(amount: number): string;
/**
 * Calcula descuento anual
 * @param monthlyPrice - Monthly price
 * @param annualPrice - Annual price
 * @returns Discount percentage
 */
export declare function calculateAnnualDiscount(monthlyPrice: number, annualPrice: number): number;
/**
 * Validates if a pricing tier is custom
 * @param tier - Corporate tier to validate
 * @returns True if tier is custom
 */
export declare function isCustomTier(tier: CorporateTier): boolean;
/**
 * Formatea UYU en formato moneda uruguaya ($ 390)
 * @param amount - Monto en pesos uruguayos
 * @returns Cadena formateada
 */
export declare function formatUYU(amount: number): string;
/**
 * Formatea según la moneda indicada (UYU o USD)
 * @param amount - Monto numérico
 * @param currency - Código de moneda (default: 'UYU')
 * @returns Cadena formateada
 */
export declare function formatCurrency(amount: number, currency?: string): string;
/**
 * Obtiene el precio y moneda correctos para un plan familiar evitando sustituciones literales
 * @param plan - Configuración del plan familiar
 * @param cycle - Ciclo de facturación ('monthly' | 'annual')
 * @param currency - Moneda solicitada (default: 'UYU')
 * @returns Objeto con el monto y la moneda normalizada
 */
export declare function getFamilyPlanPrice(plan: {
    monthlyUSD: number;
    annualUSD?: number;
    monthlyUYU?: number;
    annualUYU?: number;
}, cycle: 'monthly' | 'annual', currency?: string): {
    amount: number;
    currency: 'UYU' | 'USD';
};
/**
 * Gets total seats range for a tier
 * @param tier - Corporate tier
 * @returns Seats range as string
 */
export declare function getTiersSeatsRange(tier: CorporateTier): string;
/**
 * Converts amount from USD to target currency
 * @param amount - Amount in USD
 * @param toCurrency - Target currency code (e.g., 'UYU', 'EUR')
 * @param customRate - Optional custom exchange rate (overrides default)
 * @returns Converted amount in target currency
 */
export declare function convertCurrency(amount: number, toCurrency: string, customRate?: number): number;
/**
 * Gets exchange rate for a currency pair
 * @param fromCurrency - Source currency (default: 'USD')
 * @param toCurrency - Target currency
 * @param customRate - Optional custom exchange rate
 * @returns Exchange rate
 */
export declare function getExchangeRate(fromCurrency: string | undefined, toCurrency: string, customRate?: number): number;
/**
 * Formats price with currency symbol based on locale
 * @param amount - Amount to format
 * @param currency - Currency code (default: 'USD')
 * @param locale - Locale for formatting (default: 'en-US')
 * @returns Formatted price string
 */
export declare function formatPrice(amount: number, currency?: string, locale?: string): string;
//# sourceMappingURL=helpers.d.ts.map