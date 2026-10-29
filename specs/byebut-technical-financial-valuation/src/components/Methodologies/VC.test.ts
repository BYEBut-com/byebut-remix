/**
 * Tests unitarios para VC Methodologies (Berkus, Scorecard, Comparables, Adquirentes)
 *
 * Cubre:
 * - Property 15: prima estratégica solo en escenarios con acquirer
 * - Invariantes Berkus: sum ≤ 2.5M, % del máximo correcto
 * - Invariantes Scorecard: multiplicador ponderado, valoración ≥ 0
 * - Comparables: mediana dentro del rango, descuento aplica correctamente
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  calcularBerkus,
  calcularScorecard,
  calcularComparables,
  calcularEscenariosDEAdquirentes,
  BERKUS_FACTORES,
  MÚLTIPLOS_SAAS_2026,
  LÍNEAS_BASE_DEFECTO,
  SCORECARD_PESOS_DEFECTO,
} from './VC';

// ─── Berkus ───────────────────────────────────────────────────────────────────

describe('calcularBerkus()', () => {
  it('suma de factores = totalValuación', () => {
    const r = calcularBerkus([
      { factor: BERKUS_FACTORES[0], valor: 300_000, justificación: 'OK' },
      { factor: BERKUS_FACTORES[1], valor: 400_000, justificación: 'OK' },
      { factor: BERKUS_FACTORES[2], valor: 250_000, justificación: 'OK' },
      { factor: BERKUS_FACTORES[3], valor: 100_000, justificación: 'OK' },
      { factor: BERKUS_FACTORES[4], valor: 200_000, justificación: 'OK' },
    ]);
    const suma = r.factores.reduce((s, f) => s + f.valor, 0);
    expect(suma).toBe(r.totalValuación);
  });

  it('totalValuación ≤ máximoPosible (2_500_000)', () => {
    const r = calcularBerkus([
      { factor: BERKUS_FACTORES[0], valor: 500_000, justificación: 'Máximo' },
      { factor: BERKUS_FACTORES[1], valor: 500_000, justificación: 'Máximo' },
      { factor: BERKUS_FACTORES[2], valor: 500_000, justificación: 'Máximo' },
      { factor: BERKUS_FACTORES[3], valor: 500_000, justificación: 'Máximo' },
      { factor: BERKUS_FACTORES[4], valor: 500_000, justificación: 'Máximo' },
    ]);
    expect(r.totalValuación).toBeLessThanOrEqual(r.máximoPosible);
    expect(r.totalValuación).toBe(2_500_000);
  });

  it('valores > 500K se clampan a 500K', () => {
    const r = calcularBerkus([
      { factor: BERKUS_FACTORES[0], valor: 999_999, justificación: 'Excesivo' },
    ]);
    const f = r.factores.find((x) => x.factor === BERKUS_FACTORES[0]);
    expect(f!.valor).toBe(500_000);
  });

  it('factores sin evaluar aparecen con valor 0', () => {
    const r = calcularBerkus([{ factor: BERKUS_FACTORES[0], valor: 200_000, justificación: 'OK' }]);
    expect(r.factores).toHaveLength(BERKUS_FACTORES.length);
    const faltantes = r.factores.filter((f) => f.factor !== BERKUS_FACTORES[0]);
    faltantes.forEach((f) => expect(f.valor).toBe(0));
  });

  it('lista vacía → valoración 0', () => {
    const r = calcularBerkus([]);
    expect(r.totalValuación).toBe(0);
    expect(r.porcentajeDelMáximo).toBe(0);
  });

  it('porcentajeDelMáximo es correcto', () => {
    const r = calcularBerkus([
      { factor: BERKUS_FACTORES[0], valor: 250_000, justificación: 'Mitad' },
    ]);
    // 250K / 2.5M = 10%
    expect(r.porcentajeDelMáximo).toBeCloseTo(10, 1);
  });

  // Property: totalValuación siempre ≤ máximoPosible
  it('Property: totalValuación ≤ máximoPosible para cualquier entrada', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            valor: fc.integer({ min: 0, max: 1_000_000 }),
          }),
          { minLength: 0, maxLength: BERKUS_FACTORES.length }
        ),
        (entradas) => {
          const berkusEntradas = entradas.slice(0, BERKUS_FACTORES.length).map((e, i) => ({
            factor: BERKUS_FACTORES[i],
            valor: e.valor,
            justificación: 'test',
          }));
          const r = calcularBerkus(berkusEntradas);
          return r.totalValuación <= r.máximoPosible;
        }
      )
    );
  });
});

// ─── Scorecard ────────────────────────────────────────────────────────────────

describe('calcularScorecard()', () => {
  const entradas = Object.keys(SCORECARD_PESOS_DEFECTO).map((factor) => ({
    factor,
    puntaje: 1.0,
    justificación: 'Neutro',
  }));

  it('puntaje 1.0 en todos los factores → multiplicador ≈ 1.0', () => {
    const r = calcularScorecard(entradas);
    expect(r.multiplicadorTotal).toBeCloseTo(1.0, 2);
  });

  it('puntaje 1.0 → valoración ≈ línea base (±1%)', () => {
    const r = calcularScorecard(entradas);
    expect(r.valoración.latAm).toBeCloseTo(LÍNEAS_BASE_DEFECTO.latAm, -2);
  });

  it('puntaje 2.0 en todos → valoración ≈ 2× línea base', () => {
    const doblado = entradas.map((e) => ({ ...e, puntaje: 2.0 }));
    const r = calcularScorecard(doblado);
    expect(r.valoración.latAm).toBeCloseTo(LÍNEAS_BASE_DEFECTO.latAm * 2, -2);
  });

  it('puntaje 0.0 en todos → valoración = 0', () => {
    const cero = entradas.map((e) => ({ ...e, puntaje: 0.0 }));
    const r = calcularScorecard(cero);
    expect(r.valoración.latAm).toBe(0);
  });

  it('entrada vacía → multiplicador 1.0 (puntaje neutro por defecto)', () => {
    const r = calcularScorecard([]);
    expect(r.multiplicadorTotal).toBeCloseTo(1.0, 2);
  });

  it('puntaje > 2.0 se clampan a 2.0', () => {
    const extremo = [
      { factor: Object.keys(SCORECARD_PESOS_DEFECTO)[0], puntaje: 99, justificación: 'X' },
    ];
    const r = calcularScorecard(extremo);
    const f = r.factores.find((x) => x.factor === extremo[0].factor);
    expect(f!.puntaje).toBeLessThanOrEqual(2.0);
  });

  it('valoración ≥ 0 siempre', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ puntaje: fc.float({ min: 0, max: 2, noNaN: true }) }), {
          minLength: 0,
          maxLength: 7,
        }),
        (raw) => {
          const e = raw.map((x, i) => ({
            factor: Object.keys(SCORECARD_PESOS_DEFECTO)[i % 7],
            puntaje: x.puntaje,
            justificación: 'test',
          }));
          const r = calcularScorecard(e);
          return r.valoración.latAm >= 0 && r.valoración.us >= 0 && r.valoración.eu >= 0;
        }
      )
    );
  });
});

// ─── Market Comparables ───────────────────────────────────────────────────────

describe('calcularComparables()', () => {
  it('usa los múltiplos SAAS 2026 por defecto', () => {
    const r = calcularComparables(100_000);
    expect(r.comparables).toBe(MÚLTIPLOS_SAAS_2026);
  });

  it('valoraciónMediana = arrActual × múltiploMediano', () => {
    const r = calcularComparables(100_000);
    expect(r.valoraciónMediana).toBe(Math.round(100_000 * r.múltiploMediano));
  });

  it('rango de valor: bajo ≤ medio ≤ alto', () => {
    const r = calcularComparables(200_000);
    expect(r.valoraciónRango.bajo).toBeLessThanOrEqual(r.valoraciónRango.medio);
    expect(r.valoraciónRango.medio).toBeLessThanOrEqual(r.valoraciónRango.alto);
  });

  it('descuento LatAm reduce la valoración ajustada', () => {
    const sinDescuento = calcularComparables(100_000, MÚLTIPLOS_SAAS_2026, 0);
    const conDescuento = calcularComparables(100_000, MÚLTIPLOS_SAAS_2026, 0.3);
    expect(conDescuento.valoraciónAjustada.medio).toBeLessThan(
      sinDescuento.valoraciónAjustada.medio
    );
  });

  it('descuento 0 → valoraciónAjustada = valoraciónRango', () => {
    const r = calcularComparables(100_000, MÚLTIPLOS_SAAS_2026, 0);
    expect(r.valoraciónAjustada.medio).toBe(r.valoraciónRango.medio);
  });

  it('ARR mayor → valoración mayor (mismos múltiplos)', () => {
    const small = calcularComparables(50_000);
    const large = calcularComparables(500_000);
    expect(large.valoraciónMediana).toBeGreaterThan(small.valoraciónMediana);
  });

  it('Property: valoraciónAjustada.bajo ≤ valoraciónAjustada.medio', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1_000, max: 10_000_000 }),
        fc.float({ min: 0, max: 0.5, noNaN: true }),
        (arr, descuento) => {
          const r = calcularComparables(arr, MÚLTIPLOS_SAAS_2026, descuento);
          return (
            r.valoraciónAjustada.bajo <= r.valoraciónAjustada.medio &&
            r.valoraciónAjustada.medio <= r.valoraciónAjustada.alto
          );
        }
      )
    );
  });
});

// ─── Strategic Acquirers ──────────────────────────────────────────────────────

describe('calcularEscenariosDEAdquirentes()', () => {
  const escenarios = [
    {
      perfil: 'EdTech Global',
      tipoAdquirente: 'EdTech' as const,
      primaEstrategica: 0.4,
      valorSinergia: 200_000,
      justificación: 'Expansión LatAm',
    },
    {
      perfil: 'Telco LatAm',
      tipoAdquirente: 'Telco' as const,
      primaEstrategica: 0.25,
      valorSinergia: 100_000,
      justificación: 'Bundle familiar',
    },
  ];

  it('Property 15: primaEstrategica > 0 siempre aumenta valorTotal vs valor base', () => {
    const base = 1_000_000;
    const r = calcularEscenariosDEAdquirentes(base, escenarios);
    r.escenarios.forEach((e) => {
      if (e.primaEstrategica > 0 || e.valorSinergia > 0) {
        expect(e.valorTotal).toBeGreaterThan(base);
      }
    });
  });

  it('mejorEscenario.valorTotal ≥ peorEscenario.valorTotal', () => {
    const r = calcularEscenariosDEAdquirentes(1_000_000, escenarios);
    expect(r.mejorEscenario.valorTotal).toBeGreaterThanOrEqual(r.peorEscenario.valorTotal);
  });

  it('rangoDeValor.bajo = peorEscenario.valorTotal', () => {
    const r = calcularEscenariosDEAdquirentes(500_000, escenarios);
    expect(r.rangoDeValor.bajo).toBe(r.peorEscenario.valorTotal);
  });

  it('rangoDeValor.alto = mejorEscenario.valorTotal', () => {
    const r = calcularEscenariosDEAdquirentes(500_000, escenarios);
    expect(r.rangoDeValor.alto).toBe(r.mejorEscenario.valorTotal);
  });

  it('prima estratégica 0 y sinergia 0 → valorTotal = valorBase', () => {
    const r = calcularEscenariosDEAdquirentes(1_000_000, [
      {
        perfil: 'Sin prima',
        tipoAdquirente: 'Other',
        primaEstrategica: 0,
        valorSinergia: 0,
        justificación: 'Nada',
      },
    ]);
    expect(r.escenarios[0].valorTotal).toBe(1_000_000);
  });

  it('escenarios vacíos lanza error', () => {
    expect(() => calcularEscenariosDEAdquirentes(1_000_000, [])).toThrow();
  });

  it('primas negativas se ignoran (clamped a 0)', () => {
    const r = calcularEscenariosDEAdquirentes(1_000_000, [
      {
        perfil: 'Negativo',
        tipoAdquirente: 'Other',
        primaEstrategica: -0.5,
        valorSinergia: -100,
        justificación: 'X',
      },
    ]);
    expect(r.escenarios[0].valorTotal).toBe(1_000_000);
  });

  it('Property: valorTotal nunca menor que valorBase (con prima ≥ 0)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 100_000, max: 5_000_000 }),
        fc.float({ min: 0, max: 1.0, noNaN: true }),
        fc.integer({ min: 0, max: 500_000 }),
        (base, prima, sinergia) => {
          const r = calcularEscenariosDEAdquirentes(base, [
            {
              perfil: 'Test',
              tipoAdquirente: 'Other',
              primaEstrategica: prima,
              valorSinergia: sinergia,
              justificación: 'X',
            },
          ]);
          return r.escenarios[0].valorTotal >= base;
        }
      )
    );
  });
});
