/**
 * pricing.ts — Barrel de compatibilidad para la landing.
 *
 * Única fuente de verdad: @byebut/pricing (packages/pricing).
 * Los precios que se muestran acá son los mismos que cobra el backend
 * (Mercado Pago / suscripciones / billing interno). No escribir precios
 * a mano en la landing: importar siempre desde este módulo o directo
 * de '@byebut/pricing'.
 */

export {
  CORPORATE_PRICING,
  CORPORATE_TIERS,
  FAMILY_PRICING,
  FREE_LIMITS,
  PREMIUM_UNLOCKS,
  SCHOOL_PRICING,
  TV_SCREEN_PRICING,
  calculateCorporateTotal,
  formatUSD,
  getCorporateTier,
} from '@byebut/pricing';
export type { BillingCycle, FamilyPlan, SchoolPlan } from '@byebut/pricing';

// Multi-Model Pricing Exports
export {
  PERFORMANCE_PRICING,
  ESG_PRICING,
  DATA_PRICING,
  CONSULTING_PRICING,
  HYBRID_PRICING,
  calculatePerformanceBill,
  calculateESGRevenueShare,
  calculateHybridBill,
  calculateAnnualDiscount,
} from '@byebut/pricing';
export type {
  PricingModel,
  PerformancePricingConfig,
  ESGPricingConfig,
  ConsultingPricingConfig,
  HybridPricingConfig,
  FamilyPlanFeatures,
  PerformanceSegment,
  ESGCertType,
  ConsultingProjectType,
  HybridSegment,
  DataPricingConfig,
  // Alias de compatibilidad: antes venía de pricingMultiModel.ts
  DataPricingConfig as DataAnalyticsPricingConfig,
  TvScreenIndustry,
  TvScreenBillingModel,
} from '@byebut/pricing';
