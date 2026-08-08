/**
 * ByeBut — Fuente Única de Precios
 * ─────────────────────────────────
 * REGLA: Este es el ÚNICO lugar donde se definen precios.
 * Frontend, backend y tests importan desde aquí.
 * Si cambia un precio → cambia SOLO aquí.
 *
 * @module pricing
 */

// ─── Familia ─────────────────────────────────────────────────────────────────

export const FAMILY_PRICING = {
  free: {
    id: 'family-free',
    monthlyUSD: 0,
    annualUSD: 0,
    annualMonthlyEquivUSD: 0,
    trialDays: 0,
    maxDevices: 2,
  },
  premium: {
    id: 'family-premium',
    monthlyUSD: 5.99,
    annualUSD: 49.99,
    annualMonthlyEquivUSD: 4.16,           // 49.99 / 12, redondeado
    annualSavingsPct: 30,                  // ~30% vs mensual
    trialDays: 14,
    maxDevices: Infinity,
    mpPlanReason: 'Suscripción ByeBut Premium Familiar',
  },
} as const;

// ─── Corporativo (por seats) ──────────────────────────────────────────────────

export const CORPORATE_TIERS = [
  {
    label: 'Starter',
    minSeats: 10,
    maxSeats: 50,
    monthlyPerSeatUSD: 8.00,
    annualPerSeatUSD: 6.50,
    annualSavingsPct: 19,
    discountPct: 0,
  },
  {
    label: 'Growth',
    minSeats: 51,
    maxSeats: 250,
    monthlyPerSeatUSD: 6.50,
    annualPerSeatUSD: 5.20,
    annualSavingsPct: 20,
    discountPct: 19,
  },
  {
    label: 'Scale',
    minSeats: 251,
    maxSeats: 1000,
    monthlyPerSeatUSD: 5.00,
    annualPerSeatUSD: 4.00,
    annualSavingsPct: 20,
    discountPct: 38,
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
  trialDays: 30,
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
    priceUSD: 0,
    durationDays: 60,
    maxStudents: 50,
  },
  basic: {
    id: 'school-basic',
    pricePerStudentYearUSD: 1.50,
    minStudents: 50,
    annualMinUSD: 75,     // 50 * 1.50
  },
  institutional: {
    id: 'school-institutional',
    pricePerStudentYearUSD: 2.50,
    minStudents: 100,
    annualMinUSD: 250,    // 100 * 2.50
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
