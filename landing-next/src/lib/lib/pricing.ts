/**
 * ByeBut — Fuente Única de Precios
 * ─────────────────────────────────
 * REGLA: Este es el ÚNICO lugar donde se definen precios.
 * Frontend, backend y tests importan desde aquí.
 * Si cambia un precio → cambia SOLO aquí.
 *
 * @module pricing
 */

// ─── Límites del plan Free (techo que empuja upgrade) ─────────────────────────
// Doctrina: free = núcleo + límite de cantidad, no de features.
// El upgrade tiene que ser inevitable por uso, no por discurso.

export const FREE_LIMITS = {
  maxDevices: 1,
  historyDays: 7,
  maxSchedules: 1,           // 1 regla de curfew
  reportFrequency: 'weekly' as const,
  contentFilter: 'basic' as const,
} as const;

export const PREMIUM_UNLOCKS = {
  maxDevices: Infinity,
  historyDays: Infinity,
  maxSchedules: Infinity,
  reportFrequency: 'daily' as const,
  contentFilter: 'advanced' as const,
} as const;

// ─── Familia ─────────────────────────────────────────────────────────────────

export const FAMILY_PRICING = {
  free: {
    id: 'family-free',
    monthlyUSD: 0,
    annualUSD: 0,
    annualMonthlyEquivUSD: 0,
    trialDays: 0,
    maxDevices: FREE_LIMITS.maxDevices,
  },
  basic: {
    id: 'family-basic',
    monthlyUSD: 6.99,
    annualUSD: 69.99,
    annualMonthlyEquivUSD: 5.83,           // 69.99 / 12, redondeado
    annualSavingsPct: 17,                  // ~17% vs mensual
    trialDays: 7,
    maxDevices: 10,
    mpPlanReason: 'Suscripción ByeBut Basic Familiar',
  },
  premium: {
    id: 'family-premium',
    monthlyUSD: 9.99,
    annualUSD: 99.99,
    annualMonthlyEquivUSD: 8.33,           // 99.99 / 12, redondeado
    annualSavingsPct: 17,                  // ~17% vs mensual
    trialDays: 7,
    maxDevices: 20,
    mpPlanReason: 'Suscripción ByeBut Premium Familiar',
  },
  lifetime: {
    id: 'family-lifetime',
    oneTimeUSD: 149.99,                    // ~1.5x annual premium, premium pricing
    trialDays: 0,                          // pago inmediato, sin trial
    maxDevices: PREMIUM_UNLOCKS.maxDevices,
    mpPlanReason: 'ByeBut Premium Familiar — Lifetime',
  },
} as const;

// ─── Corporativo (por seats) ──────────────────────────────────────────────────

export const CORPORATE_TIERS = [
  {
    label: 'Starter',
    minSeats: 10,
    maxSeats: 50,
    monthlyPerSeatUSD: 10.00,
    annualPerSeatUSD: 8.00,
    annualSavingsPct: 20,
    discountPct: 20,
  },
  {
    label: 'Growth',
    minSeats: 51,
    maxSeats: 250,
    monthlyPerSeatUSD: 8.00,
    annualPerSeatUSD: 6.40,
    annualSavingsPct: 20,
    discountPct: 20,
  },
  {
    label: 'Scale',
    minSeats: 251,
    maxSeats: 1000,
    monthlyPerSeatUSD: 6.00,
    annualPerSeatUSD: 4.80,
    annualSavingsPct: 20,
    discountPct: 20,
  },
  {
    label: 'Custom',
    minSeats: 1001,
    maxSeats: Infinity,
    monthlyPerSeatUSD: 0,   // Precio a medida
    annualPerSeatUSD: 0,
    annualSavingsPct: 0,
    discountPct: 0,
  },
] as const;

export const CORPORATE_PRICING = {
  trialDays: 7,
  annualDiscountMultiplier: 0.8,  // 20% descuento global anual
  minSeatsStarter: 10,
  minSeatsGrowth: 51,
  minSeatsScale: 251,
  minSeatsCustom: 1001,
} as const;

// ─── Escuelas ─────────────────────────────────────────────────────────────────

export const SCHOOL_PRICING = {
  pilot: {
    id: 'school-pilot',
    priceUSD: 1000,
    durationDays: 60,
    maxStudents: 100,
  },
  basic: {
    id: 'school-basic',
    pricePerStudentYearUSD: 25.00,
    minStudents: 50,
    annualMinUSD: 1250,    // 50 * 25.00
  },
  institutional: {
    id: 'school-institutional',
    pricePerStudentYearUSD: 35.00,
    minStudents: 100,
    annualMinUSD: 3500,    // 100 * 35.00
    // Sin checkout activo — formulario de contacto
    checkoutEnabled: false,
  },
  onPremise: {
    id: 'school-onpremise',
    priceUSD: null,       // A medida
    checkoutEnabled: false,
  },
} as const;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Devuelve el tier corporativo correspondiente a la cantidad de seats.
 */
export function getCorporateTier(seats: number) {
  return (
    CORPORATE_TIERS.find((t) => seats >= t.minSeats && seats <= t.maxSeats) ??
    CORPORATE_TIERS[CORPORATE_TIERS.length - 1]
  );
}

/**
 * Calcula el total mensual/anual dado un número de seats.
 */
export function calculateCorporateTotal(
  seats: number,
  cycle: 'monthly' | 'annual'
): { perSeat: number; total: number; tier: (typeof CORPORATE_TIERS)[number] } {
  const tier = getCorporateTier(seats);
  if (tier.label === 'Custom') return { perSeat: 0, total: 0, tier };
  const perSeat = cycle === 'annual' ? tier.annualPerSeatUSD : tier.monthlyPerSeatUSD;
  const months = cycle === 'annual' ? 12 : 1;
  return { perSeat, total: perSeat * seats * months, tier };
}

/**
 * Formatea un número como precio USD.
 */
export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

// ─── Tipos públicos ───────────────────────────────────────────────────────────

export type FamilyPlan = keyof typeof FAMILY_PRICING;
export type SchoolPlan = keyof typeof SCHOOL_PRICING;
export type BillingCycle = 'monthly' | 'annual';
