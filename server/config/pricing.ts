/**
 * ByeBut Backend — Fuente Única de Precios (Server)
 * ──────────────────────────────────────────────────
 * Mirror del frontend src/lib/pricing.ts para uso en el backend.
 * Mantener sincronizado manualmente con el frontend.
 */

export const FAMILY_PRICING = {
  free: {
    id: 'family-free',
    monthlyUSD: 0,
    annualUSD: 0,
    trialDays: 0,
    maxDevices: 2,
  },
  basic: {
    id: 'family-basic',
    monthlyUSD: 6.99,
    annualUSD: 69.99,
    annualMonthlyEquivUSD: 5.83,
    trialDays: 7,
    maxDevices: 10,
    mpPlanReason: 'Suscripción ByeBut Basic Familiar',
  },
  premium: {
    id: 'family-premium',
    monthlyUSD: 9.99,
    annualUSD: 99.99,
    annualMonthlyEquivUSD: 8.33,
    trialDays: 7,
    maxDevices: 20,
    mpPlanReason: 'Suscripción ByeBut Premium Familiar',
  },
} as const;

export const TRIAL_PLAN_ID = 'trial-7' as const;
export const TRIAL_DAYS = FAMILY_PRICING.premium.trialDays;
export const CORPORATE_PRICING = {
  trialDays: TRIAL_DAYS,
} as const;

export const CORPORATE_TIERS = [
  { label: 'Starter', minSeats: 10,   maxSeats: 50,       monthlyPerSeatUSD: 10.00, annualPerSeatUSD: 8.00, discountPct: 20 },
  { label: 'Growth',  minSeats: 51,   maxSeats: 250,      monthlyPerSeatUSD: 8.00,  annualPerSeatUSD: 6.40, discountPct: 20 },
  { label: 'Scale',   minSeats: 251,  maxSeats: 1000,     monthlyPerSeatUSD: 6.00,  annualPerSeatUSD: 4.80, discountPct: 20 },
  { label: 'Custom',  minSeats: 1001, maxSeats: Infinity,  monthlyPerSeatUSD: 0,     annualPerSeatUSD: 0,     discountPct: 0  },
] as const;

export const SCHOOL_PRICING = {
  pilot:         { priceUSD: 1000, durationDays: 60, maxStudents: 100 },
  basic:         { pricePerStudentYearUSD: 25.00, minStudents: 50  },
  institutional: { pricePerStudentYearUSD: 35.00, minStudents: 100, checkoutEnabled: false },
  onPremise:     { priceUSD: null, checkoutEnabled: false },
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
    case 'enterprise': return 1000;
    case 'family':     return FAMILY_PRICING.premium.maxDevices;
    case 'school':     return 500;
    case 'free':       return FAMILY_PRICING.free.maxDevices;
  }
}
