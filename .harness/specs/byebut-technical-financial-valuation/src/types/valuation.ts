/**
 * Type definitions for valuation methodologies
 * DCF, Berkus, Scorecard, Market Comparables, Strategic Acquirers
 */

import { EstimaciónDeRango } from './costs';

// ─── DCF ─────────────────────────────────────────────────────────────────────

/**
 * Annual cash flow projection for a single year
 */
export interface ProyecciónAnual {
  año: number;
  ingresos: number;
  tasaDeCrecimiento: number;
  ebitda: number;
  capex: number;
  flujoDeCajaLibre: number;
  valorPresente: number;
}

/**
 * Sensitivity matrix: one cell = NPV at given WACC x growth rate
 */
export interface MatrizDeSensibilidad {
  /** WACC values tested (as fractions: 0.35 = 35%) */
  waccValues: number[];
  /** Revenue growth rate values tested (as fractions) */
  growthValues: number[];
  /** Grid[i][j] = NPV when wacc=waccValues[i], growth=growthValues[j] */
  grid: number[][];
  /** Base case NPV */
  casoBase: number;
}

/**
 * DCF input assumptions
 */
export interface SupuestosDCF {
  /** Current Annual Recurring Revenue (USD) */
  arrActual: number;
  /** Revenue growth rate year 1-3 */
  tasaDeCrecimientoAlta: number;
  /** Revenue growth rate year 4-5 */
  tasaDeCrecimientoBaja: number;
  /** EBITDA margin (as fraction: 0.20 = 20%) */
  margenEbitda: number;
  /** Capital expenditure as fraction of revenue */
  capexComoFracciónDeIngresos: number;
  /** Weighted Average Cost of Capital (as fraction) */
  wacc: number;
  /** Terminal growth rate (perpetuity) */
  tasaDeCrecimientoTerminal: number;
  /** Exit multiple (alternative to perpetuity) */
  múltiploSalida?: number;
  /** Projection years (default: 5) */
  años?: number;
}

/**
 * Full DCF valuation result
 */
export interface FlujoDeCajaDescontado {
  supuestos: SupuestosDCF;
  proyecciones: ProyecciónAnual[];
  vpnFlujos: number;
  valorTerminal: number;
  vpTerminal: number;
  valorEmpresa: number;
  /** Range: low = -20% WACC, high = +20% WACC */
  rangoDeValor: EstimaciónDeRango;
  matrizDeSensibilidad: MatrizDeSensibilidad;
  advertencias: string[];
}

// ─── Berkus ───────────────────────────────────────────────────────────────────

export interface PuntajeBerkus {
  factor: string;
  descripción: string;
  /** Max 500_000 per factor */
  valor: number;
  justificación: string;
}

export interface ValoraciónBerkus {
  factores: PuntajeBerkus[];
  totalValuación: number;
  /** Max possible = 2_500_000 */
  máximoPosible: number;
  porcentajeDelMáximo: number;
  supuestos: string[];
}

// ─── Scorecard ────────────────────────────────────────────────────────────────

export interface FactorScorecard {
  factor: string;
  peso: number;
  puntaje: number;
  /** puntaje * peso */
  aporte: number;
  justificación: string;
}

export interface ValoraciónScorecard {
  líneasBase: {
    latAm: number;
    us: number;
    eu: number;
  };
  factores: FactorScorecard[];
  multiplicadorTotal: number;
  valoración: {
    latAm: number;
    us: number;
    eu: number;
  };
  supuestos: string[];
}

// ─── Market Comparables ───────────────────────────────────────────────────────

export interface ComparableDeMercado {
  empresa: string;
  múltiploARR: number;
  tasaDeCrecimiento: number;
  región: 'LatAm' | 'US' | 'EU' | 'Global';
}

export interface ComparacionesDeMercado {
  arrActual: number;
  comparables: ComparableDeMercado[];
  múltiploMediano: number;
  múltiploP25: number;
  múltiploP75: number;
  valoraciónMediana: number;
  valoraciónRango: EstimaciónDeRango;
  descuentoLatAm: number;
  valoraciónAjustada: EstimaciónDeRango;
}

// ─── Strategic Acquirers ──────────────────────────────────────────────────────

export interface EscenarioDeAdquirente {
  perfil: string;
  tipoAdquirente: 'EdTech' | 'ParentalControl' | 'OEM' | 'Telco' | 'Other';
  primaEstrategica: number;
  valorSinergia: number;
  valorTotal: number;
  justificación: string;
}

export interface EscenariosDEAdquirentes {
  valorBase: number;
  escenarios: EscenarioDeAdquirente[];
  mejorEscenario: EscenarioDeAdquirente;
  peorEscenario: EscenarioDeAdquirente;
  rangoDeValor: EstimaciónDeRango;
}

// ─── Cross-validation ─────────────────────────────────────────────────────────

export interface AlertaDeValidación {
  severidad: 'error' | 'advertencia' | 'info';
  metodología: string;
  mensaje: string;
}

export interface ReporteDeValidación {
  consistente: boolean;
  alertas: AlertaDeValidación[];
  mediana: number;
  rango: EstimaciónDeRango;
  outliers: string[];
}
