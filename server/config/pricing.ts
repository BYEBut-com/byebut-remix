/**
 * ByeBut Backend — Pricing Configuration (Re-exports from SSOT)
 * ──────────────────────────────────────────────────────────────
 * This file now re-exports from @byebut/pricing for centralized management.
 * The actual pricing values are defined in packages/pricing/src/constants.ts
 *
 * Migration Status: MIGRATED TO @byebut/pricing
 * Date: 2026-10-13
 * All new imports should use: import { ... } from '@byebut/pricing'
 */

// Re-export all pricing from SSOT
export {
  FAMILY_PRICING,
  CORPORATE_TIERS,
  CORPORATE_PRICING,
  SCHOOL_PRICING,
  PERFORMANCE_PRICING,
  HYBRID_PRICING,
  ESG_PRICING,
  DATA_PRICING,
  MEDIAFORGE_PRICING,
  CONSULTING_PRICING,
  TV_SCREEN_PRICING,
  TRIAL_DAYS_CONST,
  TRIAL_PLAN_ID_CONST,
  FREE_LIMITS,
  PREMIUM_UNLOCKS,
} from '@byebut/pricing';

// Re-export helper functions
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
} from '@byebut/pricing';

// Re-export types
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
  TvScreenIndustry,
  TvScreenBillingModel,
  TvScreenIndustryPricing,
  TvScreenBillingModelConfig,
  TvScreenPricingIndustry,
  TvScreenPricingBillingModel,
  MediaForgePlanId,
  MediaForgePlanConfig,
  MediaForgePricingConfig,
} from '@byebut/pricing';

/**
 * DEPRECATED CONTENT - KEPT FOR REFERENCE ONLY
 *
 * This file previously contained inline pricing constants.
 * All constants have been moved to packages/pricing/ for centralized management.
 *
 * Migration path for existing code:
 * - Old: import { FAMILY_PRICING, getCorporateTier } from 'server/config/pricing'
 * - New: import { FAMILY_PRICING, getCorporateTier } from '@byebut/pricing'
 *
 * For now, server/config/pricing.ts acts as a pass-through re-export for backward compatibility.
 * This file should be removed in the next major version.
 */
