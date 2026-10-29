/**
 * @package @byebut/pricing
 *
 * Única Fuente de Verdad (SSOT) para todos los precios de ByeBut
 *
 * Uso:
 * ```typescript
 * import {
 *   FAMILY_PRICING_MULTI,
 *   CORPORATE_TIERS,
 *   calculateCorporateTotal,
 *   formatUSD,
 * } from '@byebut/pricing';
 * ```
 *
 * Principios:
 * - COHESIÓN: Todos los módulos (backend, frontend, tests) importan de aquí
 * - DETERMINISMO: Precios nunca cambian en runtime; son constantes
 * - AUDITABILIDAD: Cada cambio de precio se documenta en git
 * - TYPE-SAFE: Exports completamente tipados para prevenir errores
 */

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type {
  PricingModel,
  BillingCycle,
  FamilyPlan,
  SchoolPlan,
  CorporateTierLabel,
  PerformanceSegment,
  HybridSegment,
  ESGCertType,
  DataServiceType,
  ConsultingProjectType,
  FamilyPlanFeatures,
  FamilyPlanConfig,
  CorporateTier,
  SchoolPlanConfig,
  PerformancePricingConfig,
  HybridPricingConfig,
  ESGPricingConfig,
  DataPricingConfig,
  ConsultingPricingConfig,
  PerformanceBillResult,
  ESGRevenueShareResult,
  HybridBillResult,
  CorporateTotalResult,
} from './types.js';

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS - UNIQUE SOURCE OF TRUTH (SSOT)
// ═══════════════════════════════════════════════════════════════════════════════

export {
  FAMILY_PRICING_MULTI,
  FAMILY_PRICING, // legacy, deprecated
  CORPORATE_TIERS,
  CORPORATE_PRICING,
  SCHOOL_PRICING,
  PERFORMANCE_PRICING,
  HYBRID_PRICING,
  ESG_PRICING,
  DATA_PRICING,
  CONSULTING_PRICING,
  TRIAL_DAYS_CONST,
  TRIAL_PLAN_ID_CONST,
  FREE_LIMITS,
  PREMIUM_UNLOCKS,
} from './constants.js';

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export {
  getCorporateTier,
  calculateCorporateTotal,
  calculateMaxDevices,
  calculatePerformanceBill,
  calculateHybridBill,
  calculateESGRevenueShare,
  formatUSD,
  formatUYU,
  formatCurrency,
  getFamilyPlanPrice,
  calculateAnnualDiscount,
  isCustomTier,
  getTiersSeatsRange,
  convertCurrency,
  getExchangeRate,
  formatPrice,
} from './helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// VERSION & METADATA
// ═══════════════════════════════════════════════════════════════════════════════

export const PRICING_PACKAGE_VERSION = '1.0.0' as const;
export const PRICING_LAST_UPDATED = '2026-10-28' as const;
