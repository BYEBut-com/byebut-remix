/**
 * DCF — Discounted Cash Flow Methodology
 *
 * Projects 5-year free cash flows, discounts at WACC, and adds a terminal value.
 * Targeted at early-stage SaaS in LatAm (WACC: 35-55%).
 *
 * Validates: Requirements 8.1-8.7 (DCF a 5 años con VPN y sensibilidad)
 */

import {
  SupuestosDCF,
  FlujoDeCajaDescontado,
  ProyecciónAnual,
  MatrizDeSensibilidad,
} from '../../types/valuation';
import { EstimaciónDeRango } from '../../types/costs';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Recommended WACC range for early-stage LatAm SaaS */
export const WACC_LATAM_MINIMO = 0.3;
export const WACC_LATAM_MAXIMO = 0.6;

/** Sensitivity grid steps */
const WACC_PASOS = [-0.1, -0.05, 0, 0.05, 0.1];
const GROWTH_PASOS = [-0.2, -0.1, 0, 0.1, 0.2];

// ─── Core calculation ────────────────────────────────────────────────────────

/**
 * Project annual free cash flows for n years
 */
function proyectarFlujos(supuestos: Required<SupuestosDCF>): ProyecciónAnual[] {
  const {
    años,
    arrActual,
    tasaDeCrecimientoAlta,
    tasaDeCrecimientoBaja,
    margenEbitda,
    capexComoFracciónDeIngresos,
    wacc,
  } = supuestos;

  const proyecciones: ProyecciónAnual[] = [];
  let ingresosAnteriores = arrActual;

  for (let i = 1; i <= años; i++) {
    // Growth rate: high for first half, low for second half
    const mitad = Math.ceil(años / 2);
    const tasa = i <= mitad ? tasaDeCrecimientoAlta : tasaDeCrecimientoBaja;

    const ingresos = ingresosAnteriores * (1 + tasa);
    const ebitda = ingresos * margenEbitda;
    const capex = ingresos * capexComoFracciónDeIngresos;
    const fcl = ebitda - capex;
    const vp = fcl / Math.pow(1 + wacc, i);

    proyecciones.push({
      año: i,
      ingresos: roundUSD(ingresos),
      tasaDeCrecimiento: tasa,
      ebitda: roundUSD(ebitda),
      capex: roundUSD(capex),
      flujoDeCajaLibre: roundUSD(fcl),
      valorPresente: roundUSD(vp),
    });

    ingresosAnteriores = ingresos;
  }

  return proyecciones;
}

/**
 * Calculate terminal value using Gordon Growth Model or exit multiple
 */
function calcularValorTerminal(
  supuestos: Required<SupuestosDCF>,
  proyecciones: ProyecciónAnual[]
): { valorTerminal: number; vpTerminal: number } {
  const { wacc, tasaDeCrecimientoTerminal, múltiploSalida, años } = supuestos;
  const últimoFCL = proyecciones[proyecciones.length - 1].flujoDeCajaLibre;
  const últimosIngresos = proyecciones[proyecciones.length - 1].ingresos;

  let valorTerminal: number;

  if (múltiploSalida && múltiploSalida > 0) {
    // Exit multiple method: TV = múltiplo × last year revenues
    valorTerminal = últimosIngresos * múltiploSalida;
  } else {
    // Gordon Growth Model: TV = FCL_n+1 / (WACC - g)
    if (wacc <= tasaDeCrecimientoTerminal) {
      // Avoid division by zero or negative denominator
      valorTerminal = últimoFCL * 10; // fallback cap
    } else {
      valorTerminal =
        (últimoFCL * (1 + tasaDeCrecimientoTerminal)) / (wacc - tasaDeCrecimientoTerminal);
    }
  }

  const vpTerminal = valorTerminal / Math.pow(1 + wacc, años);

  return { valorTerminal: roundUSD(valorTerminal), vpTerminal: roundUSD(vpTerminal) };
}

/**
 * Build a 5×5 sensitivity grid varying WACC and revenue growth
 */
function construirMatrizDeSensibilidad(supuestos: Required<SupuestosDCF>): MatrizDeSensibilidad {
  const waccValues = WACC_PASOS.map((d) => roundFrac(supuestos.wacc + d));
  const growthValues = GROWTH_PASOS.map((d) => roundFrac(supuestos.tasaDeCrecimientoAlta + d));

  const grid: number[][] = waccValues.map((w) =>
    growthValues.map((g) => {
      const modified: Required<SupuestosDCF> = {
        ...supuestos,
        wacc: w,
        tasaDeCrecimientoAlta: g,
        tasaDeCrecimientoBaja: g * 0.6,
      };
      const projs = proyectarFlujos(modified);
      const vpnFlujos = projs.reduce((sum, p) => sum + p.valorPresente, 0);
      const { vpTerminal } = calcularValorTerminal(modified, projs);
      return roundUSD(vpnFlujos + vpTerminal);
    })
  );

  const casoBase = grid[Math.floor(WACC_PASOS.length / 2)][Math.floor(GROWTH_PASOS.length / 2)];

  return { waccValues, growthValues, grid, casoBase };
}

/**
 * Build warnings for unusual assumptions
 */
function construirAdvertencias(supuestos: Required<SupuestosDCF>): string[] {
  const w: string[] = [];
  if (supuestos.wacc < WACC_LATAM_MINIMO) {
    w.push(
      `WACC ${(supuestos.wacc * 100).toFixed(0)}% es bajo para LatAm (mín recomendado: ${WACC_LATAM_MINIMO * 100}%)`
    );
  }
  if (supuestos.wacc > WACC_LATAM_MAXIMO) {
    w.push(
      `WACC ${(supuestos.wacc * 100).toFixed(0)}% es muy alto (máx recomendado: ${WACC_LATAM_MAXIMO * 100}%)`
    );
  }
  if (supuestos.margenEbitda > 0.4) {
    w.push(
      `Margen EBITDA ${(supuestos.margenEbitda * 100).toFixed(0)}% es optimista para etapa seed`
    );
  }
  if (supuestos.tasaDeCrecimientoAlta > 3.0) {
    w.push(
      `Tasa de crecimiento ${(supuestos.tasaDeCrecimientoAlta * 100).toFixed(0)}% excede benchmarks de industria`
    );
  }
  if (supuestos.arrActual <= 0) {
    w.push('ARR = 0 produce flujos vacíos — resultado solo indicativo');
  }
  return w;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Internal: compute enterprise value for a given set of complete assumptions.
 * Used by calcularDCF to build the value range WITHOUT recursion.
 */
function _calcularValorEmpresa(supuestos: Required<SupuestosDCF>): number {
  const projs = proyectarFlujos(supuestos);
  const vpn = projs.reduce((s, p) => s + p.valorPresente, 0);
  const { vpTerminal } = calcularValorTerminal(supuestos, projs);
  return roundUSD(vpn + vpTerminal);
}

/**
 * Calculate DCF valuation
 *
 * @param supuestos  Input assumptions (WACC, ARR, growth rates, EBITDA margin)
 * @returns          Full DCF result with projections, NPV and sensitivity matrix
 *
 * @example
 * ```ts
 * const resultado = calcularDCF({
 *   arrActual: 50_000,
 *   tasaDeCrecimientoAlta: 1.5,  // 150% growth year 1-3
 *   tasaDeCrecimientoBaja: 0.80, // 80% growth year 4-5
 *   margenEbitda: 0.15,
 *   capexComoFracciónDeIngresos: 0.05,
 *   wacc: 0.45,
 *   tasaDeCrecimientoTerminal: 0.03,
 * });
 * ```
 */
export function calcularDCF(supuestos: SupuestosDCF): FlujoDeCajaDescontado {
  const supuestosCompletos: Required<SupuestosDCF> = {
    años: supuestos.años || 5, // Default to 5 if not provided in config
    múltiploSalida: supuestos.múltiploSalida || 0, // Default to 0 (Gordon Growth) if not provided
    ...supuestos,
  };

  const proyecciones = proyectarFlujos(supuestosCompletos);
  const vpnFlujos = roundUSD(proyecciones.reduce((sum, p) => sum + p.valorPresente, 0));
  const { valorTerminal, vpTerminal } = calcularValorTerminal(supuestosCompletos, proyecciones);
  const valorEmpresa = roundUSD(vpnFlujos + vpTerminal);

  // Value range: ±20% on WACC — computed WITHOUT recursion
  const waccLow = Math.min(supuestosCompletos.wacc * 1.2, WACC_LATAM_MAXIMO);
  const waccHigh = Math.max(supuestosCompletos.wacc * 0.8, WACC_LATAM_MINIMO);
  const low = _calcularValorEmpresa({ ...supuestosCompletos, wacc: waccLow });
  const high = _calcularValorEmpresa({ ...supuestosCompletos, wacc: waccHigh });
  const rangoDeValor: EstimaciónDeRango = {
    bajo: Math.min(low, valorEmpresa),
    medio: valorEmpresa,
    alto: Math.max(high, valorEmpresa),
  };

  const matrizDeSensibilidad = construirMatrizDeSensibilidad(supuestosCompletos);
  const advertencias = construirAdvertencias(supuestosCompletos);

  return {
    supuestos,
    proyecciones,
    vpnFlujos,
    valorTerminal,
    vpTerminal,
    valorEmpresa,
    rangoDeValor,
    matrizDeSensibilidad,
    advertencias,
  };
}

/**
 * Quick present-value helper for a single cash flow
 */
export function valorPresente(flujo: number, wacc: number, año: number): number {
  if (wacc <= -1) throw new Error('WACC debe ser > -1');
  return flujo / Math.pow(1 + wacc, año);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function roundUSD(n: number): number {
  return Math.round(n);
}

function roundFrac(n: number): number {
  return Math.round(n * 1000) / 1000;
}
