/**
 * Type Definitions for ByeBut Pricing
 * Unique Source of Truth (SSOT) for all pricing types
 */
export type PricingModel = 'freemium' | 'performance' | 'hybrid' | 'revenue_share' | 'data_analytics' | 'consulting';
export type BillingCycle = 'monthly' | 'quarterly' | 'annual' | 'one_time';
export type FamilyPlan = 'free' | 'basic' | 'premium';
export type SchoolPlan = 'pilot' | 'basic' | 'institutional' | 'onPremise';
export type CorporateTierLabel = 'Starter' | 'Growth' | 'Scale' | 'Custom';
export type PerformanceSegment = 'casino' | 'government' | 'retail';
export type HybridSegment = 'enterprise' | 'schools' | 'healthcare';
export type ESGCertType = 'basic' | 'premium' | 'enterprise';
export type DataServiceType = 'analytics' | 'benchmarking' | 'insights' | 'api';
export type ConsultingProjectType = 'implementation' | 'optimization' | 'esg' | 'training' | 'retainer';
export interface FamilyPlanFeatures {
    maxDevices: number;
    analytics: 'basic' | 'advanced' | 'premium';
    esgTracking: boolean;
    esgCertification: boolean;
    mentalHealthInsights: boolean;
    prioritySupport: boolean;
    consultoríaFamiliar: boolean;
}
export interface FamilyPlanConfig {
    id: string;
    monthlyUSD: number;
    annualUSD?: number;
    annualMonthlyEquivUSD?: number;
    annualSavingsPct?: number;
    monthlyUYU?: number;
    annualUYU?: number;
    annualMonthlyEquivUYU?: number;
    maxDevices: number;
    features: FamilyPlanFeatures;
    description: string;
    oneTimeUSD?: number;
    oneTimeUYU?: number;
    trialDays?: number;
    mpPlanReason?: string;
    mpPlanReasonUYU?: string;
}
export interface CorporateTier {
    label: CorporateTierLabel;
    minSeats: number;
    maxSeats: number;
    monthlyPerSeatUSD: number;
    annualPerSeatUSD: number;
    annualSavingsPct: number;
    discountPct: number;
}
export interface SchoolPlanConfig {
    id?: string;
    priceUSD?: number;
    durationDays?: number;
    maxStudents?: number;
    pricePerStudentYearUSD?: number;
    minStudents?: number;
    annualMinUSD?: number;
    checkoutEnabled?: boolean;
}
export interface PerformancePricingConfig {
    segment: PerformanceSegment;
    setupFeeUSD: number;
    monthlyBaseUSD: number;
    perUnitUSD: number;
    unitType: 'kwh' | 'ton_co2';
    esgCertificationUSD?: number;
    minimumSavingsGuarantee?: number;
    description: string;
}
export interface HybridPricingConfig {
    segment: HybridSegment;
    monthlyBaseUSD: number;
    perUnitUSD: number;
    unitType: 'seat' | 'student' | 'bed';
    performanceShareUSD?: number;
    energySharePercent?: number;
    minimumUnits: number;
    description: string;
}
export interface ESGPricingConfig {
    type: ESGCertType;
    certificationFeeUSD: number;
    revenueSharePercent: number;
    annualRenewalUSD: number;
    minSavingsForCertification: number;
    description: string;
}
export interface DataPricingConfig {
    serviceType: DataServiceType;
    monthlyFeeUSD: number;
    apiCallsIncluded?: number;
    overagePerCallUSD?: number;
    description: string;
}
export interface ConsultingPricingConfig {
    projectType: ConsultingProjectType;
    agreedFeeUSD: number;
    estimatedHours: number;
    hourlyRateUSD: number;
    description: string;
}
export interface PerformanceBillResult {
    setupFee: number;
    monthlyBase: number;
    performanceFee: number;
    total: number;
    clientSavings: number;
    roi: number;
}
export interface ESGRevenueShareResult {
    certificationFee: number;
    revenueShare: number;
    annualRenewal: number;
    totalFirstYear: number;
    roi: number;
}
export interface HybridBillResult {
    monthlyBase: number;
    perUnitFee: number;
    performanceFee: number;
    total: number;
}
export interface CorporateTotalResult {
    perSeat: number;
    total: number;
    tier: CorporateTier;
}
export type TvScreenIndustry = 'casino' | 'hotel' | 'dooh' | 'corporate' | 'school';
export type TvScreenBillingModel = 'saas_per_screen' | 'gain_share_30_percent' | 'gain_share_50_percent' | 'oem_license';
export interface TvScreenIndustryPricing {
    monthlyUSDPerScreen: number;
    defaultIdleHoursPerDay: number;
    description: string;
}
export interface TvScreenBillingModelConfig {
    id: TvScreenBillingModel;
    pricingBasis: 'per_screen_monthly' | 'percent_of_savings' | 'per_screen_annual_license';
    percentOfSavings?: number;
    description: string;
}
export type MediaForgePlanId = 'starter' | 'pro' | 'studio' | 'enterprise';
export interface MediaForgePlanConfig {
    id: MediaForgePlanId;
    label: string;
    monthlyUSD: number;
    /** Créditos mensuales incluidos (null = custom/negociado, p.ej. enterprise). */
    monthlyCredits: number | null;
    imageCreditCost: number;
    videoCreditCostPerSecond: number;
    /** Precios de overage una vez agotados los créditos del plan. */
    overageImageUSD: number;
    overageVideoPerSecondUSD: number;
    description: string;
}
export interface MediaForgePricingConfig {
    currency: 'USD';
    creditUnit: 'generation_credit';
    /** 1 crédito imagen = N imágenes; video se cobra por segundo. */
    plans: Record<MediaForgePlanId, MediaForgePlanConfig>;
}
//# sourceMappingURL=types.d.ts.map