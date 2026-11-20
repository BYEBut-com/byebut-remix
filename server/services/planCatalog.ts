/**
 * Plan Catalog — FUENTE ÚNICA DE VERDAD de límites por plan.
 *
 * Unifica los dos sistemas divergentes:
 *   - middleware/subscriptionTier.ts  (tiers: free|basic|premium|enterprise,
 *     lee accounts.subscription_tier)
 *   - middleware/usageLimits.ts       (planes: free|family|enterprise|
 *     government|hospital, lee users.subscriptions.plan_type)
 *
 * Reconciliación de conflictos (disco > doc):
 *   - devices/members: ganan los valores de subscriptionTier (spec-backed,
 *     "Property 21: free=5 enforced"). usageLimits tenía free=2 (soft-limit
 *     demo) — queda alineado al valor canónico.
 *   - screenTimeHours / premiumFeatures / softLimitThreshold: solo existían
 *     en usageLimits — se conservan.
 *   - studioGenerationsPerMonth: nuevo, para el quota de /api/v1/studio.
 *     0 = ilimitado.
 *
 * Resolución de plan de usuario (resolveUserPlan): lee primero los claims
 * del JWT (app_metadata/metadata.plan|subscription_tier|tier), luego
 * user.plan, fallback 'free'. No hace I/O — el lookup en DB queda a cargo
 * de cada middleware según su fuente histórica.
 */

export type PlanId =
  | 'free'
  | 'basic'
  | 'premium'
  | 'family'
  | 'enterprise'
  | 'government'
  | 'hospital';

export interface PlanDefinition {
  id: PlanId;
  /** Orden comercial (mayor = mejor plan). Sirve para upgrade hints. */
  rank: number;
  devices: number;
  members: number;
  /** Horas de pantalla/día permitidas. Infinity = sin límite. */
  screenTimeHours: number;
  /** Features premium contables. Infinity = ilimitado. */
  premiumFeatures: number;
  /** Generaciones de ByeBut Studio por mes. 0 = ilimitado. */
  studioGenerationsPerMonth: number;
  /** Umbral de soft-limit para triggers de upsell (0-1). */
  softLimitThreshold: number;
  /** Features habilitadas. '*' = todas. */
  features: string[];
}

const UNLIMITED = Number.MAX_SAFE_INTEGER;

const CORE_FEATURES = ['basic_dashboard', 'device_monitoring'];
const PLUS_FEATURES = [...CORE_FEATURES, 'carbon_tracking', 'challenges'];
const PRO_FEATURES = [...PLUS_FEATURES, 'nft_marketplace', 'analytics', 'export'];

export const PLAN_CATALOG: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    rank: 0,
    devices: 5,
    members: 3,
    screenTimeHours: 4,
    premiumFeatures: 0,
    studioGenerationsPerMonth: 10,
    softLimitThreshold: 0.8,
    features: CORE_FEATURES,
  },
  basic: {
    id: 'basic',
    rank: 1,
    devices: 20,
    members: 10,
    screenTimeHours: 8,
    premiumFeatures: 5,
    studioGenerationsPerMonth: 50,
    softLimitThreshold: 0.85,
    features: PLUS_FEATURES,
  },
  premium: {
    id: 'premium',
    rank: 2,
    devices: 100,
    members: 50,
    screenTimeHours: 16,
    premiumFeatures: UNLIMITED,
    studioGenerationsPerMonth: 200,
    softLimitThreshold: 0.9,
    features: PRO_FEATURES,
  },
  family: {
    id: 'family',
    rank: 1,
    devices: 8,
    members: 6,
    screenTimeHours: 8,
    premiumFeatures: 5,
    studioGenerationsPerMonth: 25,
    softLimitThreshold: 0.9,
    features: [...PLUS_FEATURES, 'family_dashboard'],
  },
  enterprise: {
    id: 'enterprise',
    rank: 3,
    devices: Infinity,
    members: Infinity,
    screenTimeHours: 24,
    premiumFeatures: Infinity,
    studioGenerationsPerMonth: 0, // ilimitado
    softLimitThreshold: 0.95,
    features: ['*'],
  },
  government: {
    id: 'government',
    rank: 4,
    devices: 100,
    members: 500,
    screenTimeHours: 24,
    premiumFeatures: Infinity,
    studioGenerationsPerMonth: 0,
    softLimitThreshold: 0.95,
    features: ['*'],
  },
  hospital: {
    id: 'hospital',
    rank: 4,
    devices: 75,
    members: 200,
    screenTimeHours: 24,
    premiumFeatures: Infinity,
    studioGenerationsPerMonth: 0,
    softLimitThreshold: 0.95,
    features: ['*'],
  },
};

/** Planes ordenados de menor a mayor rank (para upgrade hints). */
export const PLAN_ORDER: PlanId[] = (
  Object.keys(PLAN_CATALOG) as PlanId[]
).sort((a, b) => PLAN_CATALOG[a].rank - PLAN_CATALOG[b].rank);

export function getPlan(id: string | null | undefined): PlanDefinition {
  return (id && PLAN_CATALOG[id as PlanId]) || PLAN_CATALOG.free;
}

/** Siguiente plan superior para mensajes de upgrade. Null si ya es el tope. */
export function getUpgradePlan(id: PlanId): PlanId | null {
  const idx = PLAN_ORDER.indexOf(id);
  if (idx < 0 || idx >= PLAN_ORDER.length - 1) return null;
  // Salta planes del mismo rank (family ≈ basic) para sugerir el siguiente nivel real.
  const currentRank = PLAN_CATALOG[id].rank;
  for (let i = idx + 1; i < PLAN_ORDER.length; i++) {
    const candidate = PLAN_ORDER[i]!;
    if (PLAN_CATALOG[candidate].rank > currentRank) return candidate;
  }
  return null;
}

interface PlanClaimSource {
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  plan?: string | null;
  subscription_tier?: string | null;
  tier?: string | null;
}

/**
 * Resuelve el plan de un usuario autenticado SIN I/O.
 * Orden: claims JWT (app_metadata/metadata) → user_metadata → user.plan →
 * user.subscription_tier → 'free'.
 */
export function resolveUserPlan(user: PlanClaimSource | null | undefined): PlanId {
  if (!user) return 'free';
  const candidates = [
    user.app_metadata?.plan,
    user.app_metadata?.subscription_tier,
    user.app_metadata?.tier,
    user.user_metadata?.plan,
    user.metadata?.plan,
    user.metadata?.subscription_tier,
    user.plan,
    user.subscription_tier,
    user.tier,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && PLAN_CATALOG[c as PlanId]) return c as PlanId;
  }
  return 'free';
}
