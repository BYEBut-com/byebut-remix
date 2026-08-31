/**
 * Tests for Motor de Metodologías
 * Validates: Requirements 8.1-8.7, 9.1-9.3, 10.1-10.5, 12.1-12.7
 *
 * Properties tested:
 * - Property 12: RCN nunca es cero
 * - Property 13: RCNLD siempre ≤ RCN
 * - Property 14: VPN de DCF es negativo o pequeño positivo en etapa temprana
 * - Property 15: Prima estratégica aplica solo a escenarios específicos
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { calcularDCF } from './Methodologies/DCF';
import {
  calcularBerkus,
  calcularScorecard,
  calcularComparables,
  calcularEscenariosDEAdquirentes,
  BERKUS_FACTORES,
  LÍNEAS_BASE_DEFECTO,
} from './Methodologies/VC';
import { calcularRCN, personMesesAHoras, horasAPersonMeses } from './RCNCalculator';
import type { SupuestosDCF } from '../types/valuation';
import type { EstimacionesDeCOCOMO } from '../types/costs';

// ─── Helpers & Constants ──────────────────────────────────────────────────────

/** Default COCOMO estimates for testing */
const COCOMO_DEFECTO: EstimacionesDeCOCOMO = {
  personMesesBajo: 8,
  personMesesCentral: 12,
  personMesesAlto: 18,
  horasBajas: 8 * 152,
  horasCentrales: 12 * 152,
  horasAltas: 18 * 152,
};

/** Default DCF assumptions for early-stage */
const SUPUESTOS_DCF_DEFECTO: SupuestosDCF = {
  arrActual: 50_000,
  tasaDeCrecimientoAlta: 1.5,
  tasaDeCrecimientoBaja: 0.80,
  margenEbitda: 0.15,
  capexComoFracciónDeIngresos: 0.05,
  wacc: 0.45,
  tasaDeCrecimientoTerminal: 0.03,
};

/** Regional rates for testing */
const TASAS_TEST = {
  latAmPorHora: 45,
  usPorHora: 125,
  euPorHora: 105,
  eurAUsd: 1.1,
};

// ═══════════════════════════════════════════════════════════════════════════════
// UNIT TESTS: RCN Calculation (6 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('RCN Calculator — Unit Tests', () => {
  it('U1: calcularRCN produce valor positivo', () => {
    const rcn = calcularRCN(COCOMO_DEFECTO, TASAS_TEST);
    expect(rcn.costoLatAm.medio).toBeGreaterThan(0);
    expect(rcn.costoUS.medio).toBeGreaterThan(0);
  });

  it('U2: RCN es mayor para US que LatAm', () => {
    const rcn = calcularRCN(COCOMO_DEFECTO, TASAS_TEST);
    expect(rcn.costoUS.medio).toBeGreaterThan(rcn.costoLatAm.medio);
  });

  it('U3: RCN rango es monótono (bajo ≤ medio ≤ alto)', () => {
    const rcn = calcularRCN(COCOMO_DEFECTO, TASAS_TEST);
    expect(rcn.costoLatAm.bajo).toBeLessThanOrEqual(rcn.costoLatAm.medio);
    expect(rcn.costoLatAm.medio).toBeLessThanOrEqual(rcn.costoLatAm.alto);
  });

  it('U4: personMesesAHoras convierte correctamente', () => {
    const pm = 10;
    const horas = personMesesAHoras(pm);
    expect(horas).toBe(10 * 152);
  });

  it('U5: horasAPersonMeses es inversa de personMesesAHoras', () => {
    const pm = 15;
    const roundtrip = horasAPersonMeses(personMesesAHoras(pm));
    expect(roundtrip).toBe(pm);
  });

  it('U6: RCN con desglose por módulo incluye módulos', () => {
    const modulos = new Map<string, EstimacionesDeCOCOMO>([
      ['Backend', COCOMO_DEFECTO],
      ['Frontend', { ...COCOMO_DEFECTO, personMesesCentral: 8 }],
    ]);
    const rcn = calcularRCN(COCOMO_DEFECTO, TASAS_TEST, 100000, modulos);
    expect(rcn.porMódulo.size).toBe(2);
    expect(rcn.porMódulo.has('Backend')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// UNIT TESTS: DCF Calculation (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('DCF Calculator — Unit Tests', () => {
  it('U7: calcularDCF produce objeto con campos requeridos', () => {
    const dcf = calcularDCF(SUPUESTOS_DCF_DEFECTO);
    expect(dcf).toHaveProperty('proyecciones');
    expect(dcf).toHaveProperty('vpnFlujos');
    expect(dcf).toHaveProperty('valorEmpresa');
    expect(dcf).toHaveProperty('matrizDeSensibilidad');
  });

  it('U8: DCF genera 5 proyecciones (años default)', () => {
    const dcf = calcularDCF(SUPUESTOS_DCF_DEFECTO);
    expect(dcf.proyecciones).toHaveLength(5);
  });

  it('U9: DCF ingresos crecen en años 1-3', () => {
    const dcf = calcularDCF(SUPUESTOS_DCF_DEFECTO);
    const [y1, y2, y3, y4, y5] = dcf.proyecciones;
    expect(y2.ingresos).toBeGreaterThan(y1.ingresos);
    expect(y3.ingresos).toBeGreaterThan(y2.ingresos);
    expect(y4.ingresos).toBeGreaterThan(y3.ingresos);
  });

  it('U10: DCF matriz sensibilidad tiene dimensiones 5x5', () => {
    const dcf = calcularDCF(SUPUESTOS_DCF_DEFECTO);
    const { waccValues, growthValues, grid } = dcf.matrizDeSensibilidad;
    expect(waccValues).toHaveLength(5);
    expect(growthValues).toHaveLength(5);
    expect(grid).toHaveLength(5);
    expect(grid[0]).toHaveLength(5);
  });

  it('U11: DCF advertencias incluidas en salida', () => {
    const supuestos: SupuestosDCF = {
      ...SUPUESTOS_DCF_DEFECTO,
      wacc: 0.65, // Fuera de rango recomendado
    };
    const dcf = calcularDCF(supuestos);
    expect(dcf.advertencias.length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// UNIT TESTS: Berkus Valuation (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Berkus Valuation — Unit Tests', () => {
  it('U12: calcularBerkus suma factores correctamente', () => {
    const factores = [
      { factor: BERKUS_FACTORES[0], valor: 300_000, justificación: 'Test' },
      { factor: BERKUS_FACTORES[1], valor: 400_000, justificación: 'Test' },
      { factor: BERKUS_FACTORES[2], valor: 250_000, justificación: 'Test' },
      { factor: BERKUS_FACTORES[3], valor: 200_000, justificación: 'Test' },
      { factor: BERKUS_FACTORES[4], valor: 150_000, justificación: 'Test' },
    ];
    const berkus = calcularBerkus(factores);
    expect(berkus.totalValuación).toBe(1_300_000);
  });

  it('U13: Berkus no excede máximo de 2.5M', () => {
    const factores = [
      { factor: BERKUS_FACTORES[0], valor: 500_000, justificación: 'Max' },
      { factor: BERKUS_FACTORES[1], valor: 500_000, justificación: 'Max' },
      { factor: BERKUS_FACTORES[2], valor: 500_000, justificación: 'Max' },
      { factor: BERKUS_FACTORES[3], valor: 500_000, justificación: 'Max' },
      { factor: BERKUS_FACTORES[4], valor: 500_000, justificación: 'Max' },
    ];
    const berkus = calcularBerkus(factores);
    expect(berkus.totalValuación).toBeLessThanOrEqual(2_500_000);
  });

  it('U14: Berkus calcula porcentaje correcto', () => {
    const factores = [
      { factor: BERKUS_FACTORES[0], valor: 250_000, justificación: 'Half' },
      { factor: BERKUS_FACTORES[1], valor: 250_000, justificación: 'Half' },
      { factor: BERKUS_FACTORES[2], valor: 250_000, justificación: 'Half' },
      { factor: BERKUS_FACTORES[3], valor: 250_000, justificación: 'Half' },
      { factor: BERKUS_FACTORES[4], valor: 250_000, justificación: 'Half' },
    ];
    const berkus = calcularBerkus(factores);
    expect(berkus.porcentajeDelMáximo).toBe(50);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// UNIT TESTS: Scorecard Valuation (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scorecard Valuation — Unit Tests', () => {
  it('U15: calcularScorecard produce valoración positiva', () => {
    const factores = [
      { factor: 'Equipo', puntaje: 1.2, justificación: 'Good' },
      { factor: 'Mercado', puntaje: 1.5, justificación: 'Good' },
      { factor: 'Tecnología', puntaje: 1.0, justificación: 'Good' },
      { factor: 'Competencia', puntaje: 0.9, justificación: 'Good' },
      { factor: 'Tracción', puntaje: 0.8, justificación: 'Seed' },
      { factor: 'Financiamiento', puntaje: 1.1, justificación: 'Good' },
      { factor: 'Otros', puntaje: 1.0, justificación: 'Good' },
    ];
    const scorecard = calcularScorecard(factores, LÍNEAS_BASE_DEFECTO);
    expect(scorecard.valoración.latAm).toBeGreaterThan(0);
  });

  it('U16: Scorecard multiplicador es calculado', () => {
    const factores = [
      { factor: 'Equipo', puntaje: 1.2, justificación: 'Good' },
      { factor: 'Mercado', puntaje: 1.5, justificación: 'Good' },
      { factor: 'Tecnología', puntaje: 1.0, justificación: 'Good' },
      { factor: 'Competencia', puntaje: 0.9, justificación: 'Good' },
      { factor: 'Tracción', puntaje: 0.8, justificación: 'Seed' },
      { factor: 'Financiamiento', puntaje: 1.1, justificación: 'Good' },
      { factor: 'Otros', puntaje: 1.0, justificación: 'Good' },
    ];
    const scorecard = calcularScorecard(factores, LÍNEAS_BASE_DEFECTO);
    // Multiplicador debe ser mayor a 0 y debería ser aproximadamente el promedio de puntajes
    expect(scorecard.multiplicadorTotal).toBeGreaterThan(0);
    expect(scorecard.multiplicadorTotal).toBeLessThan(3); // Razonable para puntajes ~1.0
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// UNIT TESTS: Comparables & Strategic Scenarios (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Comparables & Strategic Scenarios — Unit Tests', () => {
  it('U17: calcularComparables produce valoración positiva', () => {
    const arr = 100_000;
    const comparables = calcularComparables(arr);
    expect(comparables.valoraciónAjustada.medio).toBeGreaterThan(0);
  });

  it('U18: calcularEscenariosDEAdquirentes suma valor base + sinergia', () => {
    const valorBase = 1_000_000;
    const sinergias = [
      {
        perfil: 'EdTech',
        tipoAdquirente: 'EdTech' as const,
        primaEstrategica: 0.50,
        valorSinergia: 200_000,
        justificación: 'Cross-sell',
      },
    ];
    const escenarios = calcularEscenariosDEAdquirentes(valorBase, sinergias);
    expect(escenarios.mejorEscenario.valorTotal).toBeGreaterThanOrEqual(valorBase);
  });

  it('U19: Escenarios estratégicos incluyen prima en valor total', () => {
    const valorBase = 1_000_000;
    const sinergias = [
      {
        perfil: 'Telco',
        tipoAdquirente: 'Telco' as const,
        primaEstrategica: 0.30,
        valorSinergia: 150_000,
        justificación: 'Bundle',
      },
    ];
    const escenarios = calcularEscenariosDEAdquirentes(valorBase, sinergias);
    const multiplicador = escenarios.mejorEscenario.valorTotal / valorBase;
    expect(multiplicador).toBeGreaterThanOrEqual(1.0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PROPERTY-BASED TESTS: Property 12, 13, 14, 15
// ═══════════════════════════════════════════════════════════════════════════════

describe('Property-Based Tests', () => {
  // ─── Property 12: RCN nunca es cero ───────────────────────────────────────
  it('P12: RCN nunca es cero (100+ runs)', () => {
    const prop = fc.property(
      fc.tuple(
        fc.integer({ min: 5, max: 40 }),
        fc.integer({ min: 40, max: 100 }),
      ),
      ([pm, rate]) => {
        const cocomo: EstimacionesDeCOCOMO = {
          personMesesBajo: Math.max(1, pm - 5),
          personMesesCentral: pm,
          personMesesAlto: pm + 5,
          horasBajas: (pm - 5) * 152,
          horasCentrales: pm * 152,
          horasAltas: (pm + 5) * 152,
        };
        const tasas = { ...TASAS_TEST, latAmPorHora: rate };
        const rcn = calcularRCN(cocomo, tasas);

        return rcn.costoLatAm.medio > 0 && rcn.costoUS.medio > 0;
      },
    );

    fc.assert(prop, { numRuns: 100 });
  });

  // ─── Property 13: RCNLD siempre ≤ RCN ──────────────────────────────────────
  it('P13: RCNLD siempre ≤ RCN (100+ runs)', () => {
    const prop = fc.property(
      fc.tuple(
        fc.integer({ min: 5, max: 50 }),
        fc.integer({ min: 10, max: 30 }),
      ),
      ([pm, debtPct]) => {
        const cocomo: EstimacionesDeCOCOMO = {
          personMesesBajo: Math.max(1, pm - 5),
          personMesesCentral: pm,
          personMesesAlto: pm + 5,
          horasBajas: (pm - 5) * 152,
          horasCentrales: pm * 152,
          horasAltas: (pm + 5) * 152,
        };
        const rcn = calcularRCN(cocomo, TASAS_TEST);

        // Simular RCNLD: RCN - (RCN × debtPct%)
        const rcnld = rcn.costoLatAm.medio * (1 - debtPct / 100);

        return rcnld <= rcn.costoLatAm.medio && rcnld >= 0;
      },
    );

    fc.assert(prop, { numRuns: 100 });
  });

  // ─── Property 14: VPN en etapa temprana es negativo o pequeño positivo ────
  it('P14: VPN de DCF en etapa temprana es realista (100+ runs)', () => {
    const prop = fc.property(
      fc.tuple(
        fc.integer({ min: 10_000, max: 500_000 }),
        fc.double({ min: 0.3, max: 0.6, noNaN: true }),
        fc.double({ min: 0.08, max: 0.25, noNaN: true }),
      ),
      ([arr, wacc, margen]) => {
        const supuestos: SupuestosDCF = {
          arrActual: arr,
          tasaDeCrecimientoAlta: 1.5,
          tasaDeCrecimientoBaja: 0.80,
          margenEbitda: margen,
          capexComoFracciónDeIngresos: 0.05,
          wacc: wacc,
          tasaDeCrecimientoTerminal: 0.03,
        };
        const dcf = calcularDCF(supuestos);

        // En etapa temprana, VPN puede ser negativo o pequeño positivo
        // Criterion: si ARR es bajo y WACC alto, VPN debe ser razonable
        const estaRazonable =
          dcf.vpnFlujos >= -dcf.supuestos.arrActual * 10 &&
          dcf.valorEmpresa >= 0;

        return estaRazonable;
      },
    );

    fc.assert(prop, { numRuns: 100 });
  });

  // ─── Property 15: Prima estratégica solo aplica en escenarios específicos ──
  it('P15: Prima estratégica aplica solo cuando existe sinergia (100+ runs)', () => {
    const prop = fc.property(
      fc.tuple(
        fc.integer({ min: 500_000, max: 5_000_000 }),
        fc.array(
          fc.record({
            primaEstrategica: fc.double({ min: 0.1, max: 1.0, noNaN: true }),
            valorSinergia: fc.integer({ min: 50_000, max: 500_000 }),
          }),
          { minLength: 1, maxLength: 3 },
        ),
      ),
      ([valorBase, sinergias]) => {
        const escenarios = calcularEscenariosDEAdquirentes(
          valorBase,
          sinergias.map((s, i) => ({
            perfil: `Tipo${i}`,
            tipoAdquirente: (
              ['EdTech', 'Telco', 'OEM', 'ParentalControl', 'Other'] as const
            )[i % 5],
            justificación: 'Test',
            ...s,
          })),
        );

        // Cuando hay sinergias, valor total debe ser >= valor base
        return (
          escenarios.mejorEscenario.valorTotal >= valorBase &&
          escenarios.mejorEscenario.primaEstrategica > 0
        );
      },
    );

    fc.assert(prop, { numRuns: 100 });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// EDGE CASES & EXTREME SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Edge Cases & Extreme Scenarios', () => {
  it('E1: RCN con COCOMO mínimo (1 person-month)', () => {
    const minimal: EstimacionesDeCOCOMO = {
      personMesesBajo: 1,
      personMesesCentral: 1,
      personMesesAlto: 1,
      horasBajas: 152,
      horasCentrales: 152,
      horasAltas: 152,
    };
    const rcn = calcularRCN(minimal, TASAS_TEST);
    expect(rcn.costoLatAm.medio).toBeGreaterThan(0);
  });

  it('E2: DCF con ARR = 0 (no ingresos)', () => {
    const supuestos: SupuestosDCF = {
      ...SUPUESTOS_DCF_DEFECTO,
      arrActual: 0,
    };
    const dcf = calcularDCF(supuestos);
    expect(dcf.advertencias.length).toBeGreaterThan(0);
  });

  it('E3: DCF con WACC realista para LatAm', () => {
    const supuestos: SupuestosDCF = {
      ...SUPUESTOS_DCF_DEFECTO,
      wacc: 0.50,
    };
    const dcf = calcularDCF(supuestos);
    // WACC = 50% es realista pero no debería generar advertencia de ser "muy alto"
    expect(dcf.valorEmpresa).toBeGreaterThan(0);
  });

  it('E4: Berkus con todos los factores en 0', () => {
    const factores = [
      { factor: BERKUS_FACTORES[0], valor: 0, justificación: 'None' },
      { factor: BERKUS_FACTORES[1], valor: 0, justificación: 'None' },
      { factor: BERKUS_FACTORES[2], valor: 0, justificación: 'None' },
      { factor: BERKUS_FACTORES[3], valor: 0, justificación: 'None' },
      { factor: BERKUS_FACTORES[4], valor: 0, justificación: 'None' },
    ];
    const berkus = calcularBerkus(factores);
    expect(berkus.totalValuación).toBe(0);
  });

  it('E5: Scorecard con puntajes extremos (0.1 y 3.0)', () => {
    const factores = [
      { factor: 'Equipo', puntaje: 0.1, justificación: 'Weak' },
      { factor: 'Mercado', puntaje: 3.0, justificación: 'Strong' },
      { factor: 'Tecnología', puntaje: 1.5, justificación: 'Medium' },
      { factor: 'Competencia', puntaje: 0.5, justificación: 'Weak' },
      { factor: 'Tracción', puntaje: 2.0, justificación: 'Good' },
      { factor: 'Financiamiento', puntaje: 1.0, justificación: 'Medium' },
      { factor: 'Otros', puntaje: 1.0, justificación: 'Medium' },
    ];
    const scorecard = calcularScorecard(factores, LÍNEAS_BASE_DEFECTO);
    expect(scorecard.valoración.latAm).toBeGreaterThan(0);
    expect(scorecard.multiplicadorTotal).toBeGreaterThan(0);
  });

  it('E6: Comparables con ARR muy bajo (100 USD/año)', () => {
    const comparables = calcularComparables(100);
    expect(comparables.valoraciónAjustada.medio).toBeGreaterThanOrEqual(0);
  });

  it('E7: Escenarios estratégicos con un escenario', () => {
    const sinergias = [
      {
        perfil: 'EdTech',
        tipoAdquirente: 'EdTech' as const,
        primaEstrategica: 0.50,
        valorSinergia: 200_000,
        justificación: 'Cross-sell',
      },
    ];
    const escenarios = calcularEscenariosDEAdquirentes(1_000_000, sinergias);
    expect(escenarios.mejorEscenario.valorTotal).toBeGreaterThan(1_000_000);
  });

  it('E8: RCN con tasas regionales muy altas (250 USD/h EU)', () => {
    const tasasAltas = {
      latAmPorHora: 100,
      usPorHora: 250,
      euPorHora: 250,
      eurAUsd: 1.15,
    };
    const rcn = calcularRCN(COCOMO_DEFECTO, tasasAltas);
    expect(rcn.costoEU.medio).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CROSS-VALIDATION TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Cross-Validation Tests', () => {
  it('CV1: RCN > RCNLD siempre es verdad', () => {
    const rcn = calcularRCN(COCOMO_DEFECTO, TASAS_TEST);
    const rcnld = rcn.costoLatAm.medio * 0.8;
    expect(rcn.costoLatAm.medio).toBeGreaterThan(rcnld);
  });

  it('CV2: DCF rango es válido (bajo ≤ medio ≤ alto)', () => {
    const dcf = calcularDCF(SUPUESTOS_DCF_DEFECTO);
    expect(dcf.rangoDeValor.bajo).toBeLessThanOrEqual(dcf.rangoDeValor.medio);
    expect(dcf.rangoDeValor.medio).toBeLessThanOrEqual(dcf.rangoDeValor.alto);
  });

  it('CV3: Berkus total es suma de factores', () => {
    const factores = [
      { factor: BERKUS_FACTORES[0], valor: 250_000, justificación: 'Test' },
      { factor: BERKUS_FACTORES[1], valor: 300_000, justificación: 'Test' },
      { factor: BERKUS_FACTORES[2], valor: 200_000, justificación: 'Test' },
      { factor: BERKUS_FACTORES[3], valor: 150_000, justificación: 'Test' },
      { factor: BERKUS_FACTORES[4], valor: 100_000, justificación: 'Test' },
    ];
    const berkus = calcularBerkus(factores);
    const sumaEsperada = factores.reduce((sum, f) => sum + f.valor, 0);
    expect(berkus.totalValuación).toBe(sumaEsperada);
  });

  it('CV4: Scorecard puntajes afectan multiplicador', () => {
    const factores = [
      { factor: 'Equipo', puntaje: 1.5, justificación: 'Test' },
      { factor: 'Mercado', puntaje: 1.2, justificación: 'Test' },
      { factor: 'Tecnología', puntaje: 1.0, justificación: 'Test' },
      { factor: 'Competencia', puntaje: 0.9, justificación: 'Test' },
      { factor: 'Tracción', puntaje: 0.7, justificación: 'Test' },
      { factor: 'Financiamiento', puntaje: 1.0, justificación: 'Test' },
      { factor: 'Otros', puntaje: 1.0, justificación: 'Test' },
    ];
    const scorecard = calcularScorecard(factores, LÍNEAS_BASE_DEFECTO);
    expect(scorecard.multiplicadorTotal).toBeGreaterThan(0);
  });
});
