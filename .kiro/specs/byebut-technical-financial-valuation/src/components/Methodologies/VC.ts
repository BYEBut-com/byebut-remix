/**
 * VC Methodologies — Berkus, Scorecard, Market Comparables, Strategic Acquirers
 *
 * Implements venture-capital valuation approaches for pre-revenue / seed SaaS.
 *
 * Validates: Requirements 9.1-9.3, 7.1-7.6, 10.1-10.5
 */

import {
  ValoraciónBerkus,
  PuntajeBerkus,
  ValoraciónScorecard,
  FactorScorecard,
  ComparacionesDeMercado,
  ComparableDeMercado,
  EscenarioDeAdquirente,
  EscenariosDEAdquirentes,
} from '../../types/valuation';
import { EstimaciónDeRango } from '../../types/costs';

// ─── Berkus ──────────────────────────────────────────────────────────────────

/** Berkus factor names (canonical) */
export const BERKUS_FACTORES = [
  'Idea sólida / reducción de riesgo de concepto',
  'Prototipo funcional / reducción de riesgo tecnológico',
  'Equipo de management de calidad',
  'Relaciones estratégicas / canales de distribución',
  'Lanzamiento / ventas reales',
] as const;

export type BerkusFactor = (typeof BERKUS_FACTORES)[number];

export interface EntradaBerkus {
  factor: BerkusFactor;
  /** Valor asignado entre 0 y 500_000 USD */
  valor: number;
  justificación: string;
}

/**
 * Calculate Berkus valuation
 *
 * Each of 5 factors contributes up to USD 500K (max USD 2.5M total).
 *
 * @example
 * ```ts
 * const result = calcularBerkus([
 *   { factor: BERKUS_FACTORES[0], valor: 300_000, justificación: 'Mercado validado' },
 *   { factor: BERKUS_FACTORES[1], valor: 400_000, justificación: 'App en producción' },
 *   // ...
 * ]);
 * ```
 */
export function calcularBerkus(entradas: EntradaBerkus[]): ValoraciónBerkus {
  const MÁXIMO_POR_FACTOR = 500_000;
  const MÁXIMO_TOTAL = BERKUS_FACTORES.length * MÁXIMO_POR_FACTOR;

  const factores: PuntajeBerkus[] = entradas.map((e) => {
    const clampedValor = Math.max(0, Math.min(e.valor, MÁXIMO_POR_FACTOR));
    return {
      factor: e.factor,
      descripción: e.factor,
      valor: clampedValor,
      justificación: e.justificación,
    };
  });

  // Add zero-value placeholders for missing factors
  const presentFactors = new Set(entradas.map((e) => e.factor));
  for (const f of BERKUS_FACTORES) {
    if (!presentFactors.has(f)) {
      factores.push({
        factor: f,
        descripción: f,
        valor: 0,
        justificación: 'No evaluado',
      });
    }
  }

  const totalValuación = factores.reduce((sum, f) => sum + f.valor, 0);
  const porcentajeDelMáximo = MÁXIMO_TOTAL > 0 ? (totalValuación / MÁXIMO_TOTAL) * 100 : 0;

  return {
    factores,
    totalValuación,
    máximoPosible: MÁXIMO_TOTAL,
    porcentajeDelMáximo: Math.round(porcentajeDelMáximo * 10) / 10,
    supuestos: [
      'Método Berkus aplica a startups pre-revenue o seed',
      'Máximo USD 500K por factor, USD 2.5M total',
      'Factores sin evaluar cuentan como 0',
    ],
  };
}

// ─── Scorecard ────────────────────────────────────────────────────────────────

/** Default Scorecard weights (must sum to 1.0) */
export const SCORECARD_PESOS_DEFECTO: Record<string, number> = {
  'Equipo y liderazgo':          0.30,
  'Tamaño de mercado y timing':  0.25,
  'Tecnología y diferenciación': 0.15,
  'Entorno competitivo':         0.10,
  'Tracción y ventas':           0.10,
  'Necesidad de financiamiento': 0.05,
  'Otros factores':              0.05,
};

export interface EntradaScorecard {
  factor: string;
  /** 0.0 = muy débil, 1.0 = en línea, 2.0 = excepcional */
  puntaje: number;
  justificación: string;
  /** Override peso (optional, uses default if omitted) */
  peso?: number;
}

/**
 * Scorecard baseline valuations for different markets (USD)
 */
export const LÍNEAS_BASE_DEFECTO = {
  latAm: 2_500_000,
  us: 4_000_000,
  eu: 3_000_000,
} as const;

/**
 * Calculate Scorecard valuation
 *
 * Multiplies a regional baseline by the weighted average score of 7 factors.
 * A perfect score (2.0) doubles the baseline; below average (<1.0) discounts it.
 *
 * @example
 * ```ts
 * const result = calcularScorecard([
 *   { factor: 'Equipo y liderazgo', puntaje: 1.2, justificación: '2 fundadores técnicos' },
 *   { factor: 'Tamaño de mercado y timing', puntaje: 1.5, justificación: 'TAM $5B' },
 * ], { latAm: 3_000_000, us: 5_000_000, eu: 4_000_000 });
 * ```
 */
export function calcularScorecard(
  entradas: EntradaScorecard[],
  líneasBase: { latAm: number; us: number; eu: number } = LÍNEAS_BASE_DEFECTO,
): ValoraciónScorecard {
  const pesos = { ...SCORECARD_PESOS_DEFECTO };

  // Apply overrides
  for (const e of entradas) {
    if (e.peso !== undefined) pesos[e.factor] = e.peso;
  }

  // Normalise weights so they always sum to 1.0
  const sumaPesos = Object.values(pesos).reduce((s, v) => s + v, 0);
  const pesosNorm: Record<string, number> = {};
  for (const [k, v] of Object.entries(pesos)) {
    pesosNorm[k] = sumaPesos > 0 ? v / sumaPesos : 0;
  }

  // Build factor results
  const factores: FactorScorecard[] = [];
  let multiplicadorTotal = 0;

  const mapaEntradas = new Map(entradas.map((e) => [e.factor, e]));

  for (const [factor, peso] of Object.entries(pesosNorm)) {
    const entrada = mapaEntradas.get(factor);
    const puntaje = entrada ? Math.max(0, Math.min(entrada.puntaje, 2.0)) : 1.0;
    const aporte = peso * puntaje;
    multiplicadorTotal += aporte;

    factores.push({
      factor,
      peso,
      puntaje,
      aporte,
      justificación: entrada?.justificación ?? 'Sin datos — se asume puntaje neutro (1.0)',
    });
  }

  // Apply multiplier to baselines
  const valoración = {
    latAm: Math.round(líneasBase.latAm * multiplicadorTotal),
    us:    Math.round(líneasBase.us    * multiplicadorTotal),
    eu:    Math.round(líneasBase.eu    * multiplicadorTotal),
  };

  return {
    líneasBase,
    factores,
    multiplicadorTotal: Math.round(multiplicadorTotal * 1000) / 1000,
    valoración,
    supuestos: [
      'Método Scorecard requiere línea base regional comparable',
      'Puntaje 1.0 = empresa comparable típica; 2.0 = excepcional; 0.0 = ausente',
      'Factores sin datos asumen puntaje neutro (1.0)',
      `Líneas base: LatAm USD ${líneasBase.latAm.toLocaleString()}, US USD ${líneasBase.us.toLocaleString()}, EU USD ${líneasBase.eu.toLocaleString()}`,
    ],
  };
}

// ─── Market Comparables ───────────────────────────────────────────────────────

/**
 * SaaS market multiples for 2026 (ARR multiple by growth tier)
 * Source: publicly available SaaS benchmark data (Bessemer, Meritech, etc.)
 */
export const MÚLTIPLOS_SAAS_2026: ComparableDeMercado[] = [
  { empresa: 'SaaS LatAm seed (bajo)',     múltiploARR: 1.5,  tasaDeCrecimiento: 0.5,  región: 'LatAm' },
  { empresa: 'SaaS LatAm seed (medio)',    múltiploARR: 3.0,  tasaDeCrecimiento: 1.0,  región: 'LatAm' },
  { empresa: 'SaaS LatAm seed (alto)',     múltiploARR: 5.0,  tasaDeCrecimiento: 2.0,  región: 'LatAm' },
  { empresa: 'SaaS US seed (típico)',      múltiploARR: 8.0,  tasaDeCrecimiento: 1.5,  región: 'US' },
  { empresa: 'SaaS US seed (alto)',        múltiploARR: 15.0, tasaDeCrecimiento: 3.0,  región: 'US' },
  { empresa: 'EdTech global (bajo)',       múltiploARR: 2.0,  tasaDeCrecimiento: 0.6,  región: 'Global' },
  { empresa: 'EdTech global (alto)',       múltiploARR: 6.0,  tasaDeCrecimiento: 1.8,  región: 'Global' },
  { empresa: 'Parental Control SaaS',     múltiploARR: 4.0,  tasaDeCrecimiento: 1.2,  región: 'Global' },
];

/**
 * Calculate market-comparables valuation
 *
 * @param arrActual   Current ARR in USD
 * @param comparables Comparable companies with ARR multiples (defaults to 2026 SaaS benchmarks)
 * @param descuentoLatAm Discount applied for LatAm risk (default: 0.30 = 30%)
 */
export function calcularComparables(
  arrActual: number,
  comparables: ComparableDeMercado[] = MÚLTIPLOS_SAAS_2026,
  descuentoLatAm: number = 0.30,
): ComparacionesDeMercado {
  const múltiplos = comparables.map((c) => c.múltiploARR).sort((a, b) => a - b);
  const n = múltiplos.length;

  const mediana = n % 2 === 0
    ? (múltiplos[n / 2 - 1] + múltiplos[n / 2]) / 2
    : múltiplos[Math.floor(n / 2)];

  const p25 = múltiplos[Math.floor(n * 0.25)];
  const p75 = múltiplos[Math.ceil(n * 0.75) - 1];

  const valoraciónMediana  = Math.round(arrActual * mediana);
  const rangoDeValor: EstimaciónDeRango = {
    bajo:  Math.round(arrActual * p25),
    medio: valoraciónMediana,
    alto:  Math.round(arrActual * p75),
  };

  const factor = 1 - descuentoLatAm;
  const valoraciónAjustada: EstimaciónDeRango = {
    bajo:  Math.round(rangoDeValor.bajo  * factor),
    medio: Math.round(rangoDeValor.medio * factor),
    alto:  Math.round(rangoDeValor.alto  * factor),
  };

  return {
    arrActual,
    comparables,
    múltiploMediano: Math.round(mediana * 10) / 10,
    múltiploP25: Math.round(p25 * 10) / 10,
    múltiploP75: Math.round(p75 * 10) / 10,
    valoraciónMediana,
    valoraciónRango: rangoDeValor,
    descuentoLatAm,
    valoraciónAjustada,
  };
}

// ─── Strategic Acquirers ──────────────────────────────────────────────────────

export interface EntradaAdquirente {
  perfil: string;
  tipoAdquirente: EscenarioDeAdquirente['tipoAdquirente'];
  /** Strategic premium over independent DCF value (0.30 = 30%) */
  primaEstrategica: number;
  /** Synergy value in USD (cross-sell, integration savings, etc.) */
  valorSinergia: number;
  justificación: string;
}

/**
 * Calculate strategic acquirer scenarios
 *
 * @param valorBase  Independent DCF enterprise value
 * @param escenarios List of potential acquirer profiles
 */
export function calcularEscenariosDEAdquirentes(
  valorBase: number,
  escenarios: EntradaAdquirente[],
): EscenariosDEAdquirentes {
  if (escenarios.length === 0) {
    throw new Error('Se requiere al menos un escenario de adquirente');
  }

  const resultados: EscenarioDeAdquirente[] = escenarios.map((e) => {
    const prima = Math.max(0, e.primaEstrategica);
    const sinergia = Math.max(0, e.valorSinergia);
    const valorTotal = Math.round(valorBase * (1 + prima) + sinergia);
    return {
      perfil: e.perfil,
      tipoAdquirente: e.tipoAdquirente,
      primaEstrategica: prima,
      valorSinergia: sinergia,
      valorTotal,
      justificación: e.justificación,
    };
  }).sort((a, b) => a.valorTotal - b.valorTotal);

  const mejorEscenario  = resultados[resultados.length - 1];
  const peorEscenario   = resultados[0];
  const valoresOrdenados = resultados.map((r) => r.valorTotal);
  const mediana = valoresOrdenados[Math.floor(valoresOrdenados.length / 2)];

  const rangoDeValor: EstimaciónDeRango = {
    bajo:  peorEscenario.valorTotal,
    medio: mediana,
    alto:  mejorEscenario.valorTotal,
  };

  return {
    valorBase,
    escenarios: resultados,
    mejorEscenario,
    peorEscenario,
    rangoDeValor,
  };
}
