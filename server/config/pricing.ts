/**
 * ByeBut Backend — Fuente Única de Precios (Server)
 * ──────────────────────────────────────────────────
 * Mirror del frontend src/lib/pricing.ts para uso en el backend.
 * Mantener sincronizado manualmente con el frontend.
 *
 * LEGACY PRICING - MIGRACIÓN EN PROGRESO
 * ======================================
 * Este archivo contiene pricing legacy para Families, Corporate y Schools.
 * Nuevo pricing multi-model disponible en: pricingMultiModel.ts
 *
 * Migration Path:
 * - Families: Migrar a FAMILY_PRICING_MULTI (Starter $19, Premium $35, Enterprise $75)
 * - Corporate: Migrar a HYBRID_PRICING.enterprise ($300 base + $8/seat + performance share)
 * - Schools: Migrar a HYBRID_PRICING.schools ($200 base + $3/student + energy share)
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

// Constants
const FREE_PLAN_ID = 'family-free';
const BASIC_PLAN_ID = 'family-basic';
const PREMIUM_PLAN_ID = 'family-premium';
const TRIAL_PLAN_ID = 'trial-7';
const FREE_MAX_DEVICES = 1;
const BASIC_MAX_DEVICES = 10;
const PREMIUM_MAX_DEVICES = 20;
const BASIC_MONTHLY_USD = 6.99;
const BASIC_ANNUAL_USD = 69.99;
const PREMIUM_MONTHLY_USD = 9.99;
const PREMIUM_ANNUAL_USD = 99.99;
const TRIAL_DAYS = 7;
const DEFAULT_DISCOUNT_PCT = 20;

export const FREE_LIMITS = {
  maxDevices: FREE_MAX_DEVICES,
  historyDays: 7,
  maxSchedules: 1,
  reportFrequency: 'weekly',
  contentFilter: 'basic',
} as const;

export const PREMIUM_UNLOCKS = {
  maxDevices: Infinity,
  historyDays: Infinity,
  maxSchedules: Infinity,
  reportFrequency: 'daily',
  contentFilter: 'advanced',
} as const;

export const FAMILY_PRICING = {
  free: {
    id: FREE_PLAN_ID,
    monthlyUSD: 0,
    annualUSD: 0,
    annualMonthlyEquivUSD: 0,
    trialDays: 0,
    maxDevices: FREE_LIMITS.maxDevices,
  },
  basic: {
    id: BASIC_PLAN_ID,
    monthlyUSD: BASIC_MONTHLY_USD,
    annualUSD: BASIC_ANNUAL_USD,
    annualMonthlyEquivUSD: 5.83,
    annualSavingsPct: 17,
    trialDays: TRIAL_DAYS,
    maxDevices: BASIC_MAX_DEVICES,
    mpPlanReason: 'Suscripción ByeBut Basic Familiar',
  },
  premium: {
    id: PREMIUM_PLAN_ID,
    monthlyUSD: PREMIUM_MONTHLY_USD,
    annualUSD: PREMIUM_ANNUAL_USD,
    annualMonthlyEquivUSD: 8.33,
    annualSavingsPct: 17,
    trialDays: TRIAL_DAYS,
    maxDevices: PREMIUM_MAX_DEVICES,
    mpPlanReason: 'Suscripción ByeBut Premium Familiar',
  },
  lifetime: {
    id: 'family-lifetime',
    oneTimeUSD: 149.99,
    trialDays: 0,
    maxDevices: PREMIUM_UNLOCKS.maxDevices,
    mpPlanReason: 'ByeBut Premium Familiar — Lifetime',
  },
} as const;

export const TRIAL_PLAN_ID_CONST = TRIAL_PLAN_ID;
export const TRIAL_DAYS_CONST = FAMILY_PRICING.premium.trialDays;
export const CORPORATE_PRICING = {
  trialDays: TRIAL_DAYS_CONST,
} as const;

export const CORPORATE_TIERS = [
  {
    label: 'Starter',
    minSeats: 10,
    maxSeats: 50,
    monthlyPerSeatUSD: 10.0,
    annualPerSeatUSD: 8.0,
    annualSavingsPct: DEFAULT_DISCOUNT_PCT,
    discountPct: DEFAULT_DISCOUNT_PCT,
  },
  {
    label: 'Growth',
    minSeats: 51,
    maxSeats: 250,
    monthlyPerSeatUSD: 8.0,
    annualPerSeatUSD: 6.4,
    annualSavingsPct: DEFAULT_DISCOUNT_PCT,
    discountPct: DEFAULT_DISCOUNT_PCT,
  },
  {
    label: 'Scale',
    minSeats: 251,
    maxSeats: 1000,
    monthlyPerSeatUSD: 6.0,
    annualPerSeatUSD: 4.8,
    annualSavingsPct: DEFAULT_DISCOUNT_PCT,
    discountPct: DEFAULT_DISCOUNT_PCT,
  },
  {
    label: 'Custom',
    minSeats: 1001,
    maxSeats: Infinity,
    monthlyPerSeatUSD: 0,
    annualPerSeatUSD: 0,
    annualSavingsPct: 0,
    discountPct: 0,
  },
] as const;

export const SCHOOL_PRICING = {
  pilot: { id: 'school-pilot', priceUSD: 1000, durationDays: 60, maxStudents: 100 },
  basic: {
    id: 'school-basic',
    pricePerStudentYearUSD: 25.0,
    minStudents: 50,
    annualMinUSD: 1250,
  },
  institutional: { pricePerStudentYearUSD: 35.0, minStudents: 100, checkoutEnabled: false },
  onPremise: { id: 'school-onpremise', priceUSD: null, checkoutEnabled: false },
} as const;

export function getCorporateTier(seats: number) {
  const tier = CORPORATE_TIERS.find((item) => seats >= item.minSeats && seats <= item.maxSeats);
  if (tier) return tier;

  const fallback = CORPORATE_TIERS[CORPORATE_TIERS.length - 1];
  if (!fallback) throw new Error('Corporate pricing tiers are not configured');
  return fallback;
}

export function calculateCorporateTotal(seats: number, cycle: 'monthly' | 'annual') {
  const tier = getCorporateTier(seats);
  if (tier.label === 'Custom') return { perSeat: 0, total: 0, tier };
  const perSeat = cycle === 'annual' ? tier.annualPerSeatUSD : tier.monthlyPerSeatUSD;
  return { perSeat, total: perSeat * seats * (cycle === 'annual' ? 12 : 1), tier };
}

export function calculateMaxDevices(planType: 'free' | 'family' | 'enterprise' | 'school'): number {
  switch (planType) {
    case 'enterprise':
      return 1000;
    case 'family':
      return FAMILY_PRICING.premium.maxDevices;
    case 'school':
      return 500;
    case 'free':
      return FAMILY_PRICING.free.maxDevices;
  }
}

export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export type FamilyPlan = keyof typeof FAMILY_PRICING;
export type SchoolPlan = keyof typeof SCHOOL_PRICING;
export type BillingCycle = 'monthly' | 'annual';
