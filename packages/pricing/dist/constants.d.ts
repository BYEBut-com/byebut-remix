/**
 * ByeBut Pricing Constants
 * Unique Source of Truth (SSOT) for all pricing values across the platform
 *
 * Principios:
 * - Centralized: Todas las modificaciones de precio ocurren aquí
 * - Auditable: Cada cambio tiene fecha y motivo documentado
 * - Type-safe: Exports tipados para prevenir errores en runtime
 * - Inmutable: const as const para evitar mutaciones accidentales
 */
import type { FamilyPlanFeatures, CorporateTier, SchoolPlanConfig, PerformancePricingConfig, HybridPricingConfig, ESGPricingConfig, DataPricingConfig, ConsultingPricingConfig } from './types.js';
export declare const FAMILY_PRICING_MULTI: {
    readonly free: {
        readonly id: "family-free-multi";
        readonly monthlyUSD: 0;
        readonly annualUSD: 0;
        readonly maxDevices: 1;
        readonly features: FamilyPlanFeatures;
        readonly description: "Control básico de dispositivos";
    };
    readonly starter: {
        readonly id: "family-starter";
        readonly monthlyUSD: 19;
        readonly annualUSD: 190;
        readonly annualMonthlyEquivUSD: 15.83;
        readonly annualSavingsPct: 17;
        readonly maxDevices: 3;
        readonly features: FamilyPlanFeatures;
        readonly description: "Bienestar digital + ESG tracking";
    };
    readonly premium: {
        readonly id: "family-premium-multi";
        readonly monthlyUSD: 35;
        readonly annualUSD: 350;
        readonly annualMonthlyEquivUSD: 29.17;
        readonly annualSavingsPct: 17;
        readonly maxDevices: 10;
        readonly features: FamilyPlanFeatures;
        readonly description: "Todo en Starter + ESG certificado + insights de salud mental";
    };
    readonly enterpriseFamily: {
        readonly id: "family-enterprise";
        readonly monthlyUSD: 75;
        readonly annualUSD: 750;
        readonly annualMonthlyEquivUSD: 62.5;
        readonly annualSavingsPct: 17;
        readonly maxDevices: number;
        readonly features: FamilyPlanFeatures;
        readonly description: "Premium unlimited + soporte 24/7 + consultoría familiar";
    };
};
export declare const FAMILY_PRICING: {
    readonly free: {
        readonly id: "family-free";
        readonly monthlyUSD: 0;
        readonly annualUSD: 0;
        readonly annualMonthlyEquivUSD: 0;
        readonly monthlyUYU: 0;
        readonly annualUYU: 0;
        readonly annualMonthlyEquivUYU: 0;
        readonly trialDays: 0;
        readonly maxDevices: 1;
    };
    readonly basic: {
        readonly id: "family-basic";
        readonly monthlyUSD: 6.99;
        readonly annualUSD: 69.99;
        readonly annualMonthlyEquivUSD: 5.83;
        readonly annualSavingsPct: 17;
        readonly monthlyUYU: 290;
        readonly annualUYU: 2900;
        readonly annualMonthlyEquivUYU: 241.67;
        readonly trialDays: 7;
        readonly maxDevices: 10;
        readonly mpPlanReason: "Suscripción ByeBut Basic Familiar";
        readonly mpPlanReasonUYU: "Suscripción ByeBut Basic Familiar (Uruguay)";
    };
    readonly premium: {
        readonly id: "family-premium";
        readonly monthlyUSD: 9.99;
        readonly annualUSD: 99.99;
        readonly annualMonthlyEquivUSD: 8.33;
        readonly annualSavingsPct: 17;
        readonly monthlyUYU: 390;
        readonly annualUYU: 3900;
        readonly annualMonthlyEquivUYU: 325;
        readonly trialDays: 7;
        readonly maxDevices: 20;
        readonly mpPlanReason: "Suscripción ByeBut Premium Familiar";
        readonly mpPlanReasonUYU: "Suscripción ByeBut Premium Familiar (Uruguay)";
    };
};
export declare const CORPORATE_TIERS: readonly CorporateTier[];
export declare const CORPORATE_PRICING: {
    readonly trialDays: 7;
};
export declare const SCHOOL_PRICING: Record<string, SchoolPlanConfig>;
export declare const PERFORMANCE_PRICING: Record<string, PerformancePricingConfig>;
export declare const HYBRID_PRICING: Record<string, HybridPricingConfig>;
export declare const ESG_PRICING: Record<string, ESGPricingConfig>;
export declare const DATA_PRICING: Record<string, DataPricingConfig>;
export declare const CONSULTING_PRICING: Record<string, ConsultingPricingConfig>;
export declare const TRIAL_DAYS_CONST: 7;
export declare const TRIAL_PLAN_ID_CONST = "trial-7";
export declare const FREE_LIMITS: {
    readonly maxDevices: 1;
    readonly historyDays: 7;
    readonly maxSchedules: 1;
    readonly reportFrequency: "weekly";
    readonly contentFilter: "basic";
};
export declare const PREMIUM_UNLOCKS: {
    readonly maxDevices: number;
    readonly historyDays: number;
    readonly maxSchedules: number;
    readonly reportFrequency: "daily";
    readonly contentFilter: "advanced";
};
//# sourceMappingURL=constants.d.ts.map