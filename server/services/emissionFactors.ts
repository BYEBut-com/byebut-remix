/**
 * Factores de emisión de red eléctrica con procedencia (GHG Protocol-aligned).
 *
 * Fuente primaria: tabla `emission_factors` (seed: EMBER/IEA, ver migración
 * 20261123000010). Fallback: constantes documentadas — nunca silenciosas,
 * siempre devuelven `source` para que el caller lo persista como provenance.
 */

import { supabaseAdmin } from './supabaseClient.js';

export interface EmissionFactor {
  region: string;
  scope: string;
  factor_kg_co2e_per_kwh: number;
  source: string;
  methodology: string;
  valid_from: string;
}

/** Fallback documentado si la tabla no responde (mismos valores del seed). */
const FALLBACK_FACTORS: Record<string, Omit<EmissionFactor, 'region' | 'scope' | 'valid_from'>> = {
  global: {
    factor_kg_co2e_per_kwh: 0.475,
    source: 'EMBER_GLOBAL_ELECTRICITY_REVIEW_2024',
    methodology: 'location_based_estimate',
  },
  latam: {
    factor_kg_co2e_per_kwh: 0.21,
    source: 'IEA_WORLTD_ENERGY_BALANCES_2024',
    methodology: 'location_based_estimate',
  },
  europe: {
    factor_kg_co2e_per_kwh: 0.23,
    source: 'EMBER_EU_2024',
    methodology: 'location_based_estimate',
  },
  north_america: {
    factor_kg_co2e_per_kwh: 0.36,
    source: 'IEA_NORTH_AMERICA_2024',
    methodology: 'location_based_estimate',
  },
};

const CACHE_TTL_MS = 10 * 60 * 1000;
let cache: { at: number; factors: Map<string, EmissionFactor> } | null = null;

async function loadFactors(): Promise<Map<string, EmissionFactor>> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.factors;
  const map = new Map<string, EmissionFactor>();
  try {
    const { data, error } = await supabaseAdmin
      .from('emission_factors')
      .select('region, scope, factor_kg_co2e_per_kwh, source, methodology, valid_from')
      .order('valid_from', { ascending: false });
    if (!error && data) {
      for (const row of data) {
        // Solo el vigente más reciente por región
        if (!map.has(row.region)) {
          map.set(row.region, {
            ...row,
            factor_kg_co2e_per_kwh: Number(row.factor_kg_co2e_per_kwh),
          });
        }
      }
    }
  } catch {
    // fall through a fallback
  }
  cache = { at: Date.now(), factors: map };
  return map;
}

/**
 * Factor de emisión para una región. Si la región no existe cae a 'global'.
 * Siempre devuelve source/methodology para provenance.
 */
export async function getEmissionFactor(region = 'global'): Promise<EmissionFactor> {
  const factors = await loadFactors();
  const hit = factors.get(region) ?? factors.get('global');
  if (hit) return hit;
  const fb = FALLBACK_FACTORS[region] ?? FALLBACK_FACTORS['global']!;
  return {
    region,
    scope: 'scope_2',
    ...fb,
    valid_from: '2024-01-01',
  };
}

/** Versión síncrona para callers que no pueden await (tests, hot paths). */
export function getEmissionFactorSync(region = 'global'): EmissionFactor {
  const fb = FALLBACK_FACTORS[region] ?? FALLBACK_FACTORS['global']!;
  return {
    region,
    scope: 'scope_2',
    ...fb,
    valid_from: '2024-01-01',
  };
}
