/**
 * Tests for RCN (Replacement Cost New) calculation (T6.2)
 *
 * **Property 11: RCN calculation respects regional rates**
 * **Property 12: Conversions between hours and person-months are reversible**
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  calcularRCN,
  personMesesAHoras,
  horasAPersonMeses,
  calcularCostoConMultiplicador,
  obtenerTasasRegionales,
  formatearCosto,
  calcularDuraciónDelProyecto,
} from '../components/RCNCalculator';
import { calcularCOCOMOII } from '../components/COCOMOCalculator';
import { DatosDeProyecto, DatosDeRegion, EstimacionesDeCOCOMO } from '../types/costs';

describe('T6.2: RCN (Replacement Cost New) Calculation', () => {
  let cocomoEstimates: EstimacionesDeCOCOMO;

  beforeEach(() => {
    const datos: DatosDeProyecto = { sloc: 10000, módulo: 'Test' };
    cocomoEstimates = calcularCOCOMOII(10000, datos);
  });

  it('should calculate RCN with default regional rates', () => {
    const result = calcularRCN(cocomoEstimates, undefined, 10000);

    expect(result).toHaveProperty('slocTotal');
    expect(result).toHaveProperty('esfuerzoTotalMeses');
    expect(result).toHaveProperty('costoLatAm');
    expect(result).toHaveProperty('costoUS');
    expect(result).toHaveProperty('costoEU');
  });

  it('should calculate costs in all regions', () => {
    const result = calcularRCN(cocomoEstimates, undefined, 10000);

    expect(result.costoLatAm.bajo).toBeGreaterThan(0);
    expect(result.costoLatAm.medio).toBeGreaterThan(0);
    expect(result.costoLatAm.alto).toBeGreaterThan(0);

    expect(result.costoUS.bajo).toBeGreaterThan(0);
    expect(result.costoUS.medio).toBeGreaterThan(0);
    expect(result.costoUS.alto).toBeGreaterThan(0);
  });

  it('should maintain range relationship: bajo < medio < alto', () => {
    const result = calcularRCN(cocomoEstimates, undefined, 10000);

    expect(result.costoLatAm.bajo).toBeLessThan(result.costoLatAm.medio);
    expect(result.costoLatAm.medio).toBeLessThan(result.costoLatAm.alto);

    expect(result.costoUS.bajo).toBeLessThan(result.costoUS.medio);
    expect(result.costoUS.medio).toBeLessThan(result.costoUS.alto);
  });

  it('should have US costs higher than LatAm (higher rates)', () => {
    const result = calcularRCN(cocomoEstimates, undefined, 10000);

    // US rates are 3x LatAm rates, so US costs should be higher
    expect(result.costoUS.medio).toBeGreaterThan(result.costoLatAm.medio);
  });

  it('should handle zero SLOC', () => {
    const datos: DatosDeProyecto = { sloc: 0, módulo: 'Empty' };
    const emptyEstimates = calcularCOCOMOII(0, datos);

    const result = calcularRCN(emptyEstimates, undefined, 0);

    expect(result.slocTotal).toBe(0);
    expect(result.esfuerzoTotalMeses.medio).toBe(0);
    expect(result.costoLatAm.medio).toBe(0);
  });

  it('should use custom regional rates', () => {
    const customRates: DatosDeRegion = {
      latAmPorHora: 50,
      usPorHora: 150,
      euPorHora: 120,
      eurAUsd: 1.1,
    };

    const result = calcularRCN(cocomoEstimates, customRates, 10000);

    expect(result.tasasUtilizadas.latAm).toBe(50);
    expect(result.tasasUtilizadas.us).toBe(150);
    expect(result.tasasUtilizadas.eu).toBe(120);
  });

  it('should track module breakdown', () => {
    const moduleBreakdown = new Map([
      ['Frontend', calcularCOCOMOII(3000, { sloc: 3000, módulo: 'Frontend' })],
      ['Backend', calcularCOCOMOII(4000, { sloc: 4000, módulo: 'Backend' })],
      ['Infrastructure', calcularCOCOMOII(3000, { sloc: 3000, módulo: 'Infrastructure' })],
    ]);

    const result = calcularRCN(cocomoEstimates, undefined, 10000, moduleBreakdown);

    expect(result.porMódulo.size).toBe(3);
    expect(result.porMódulo.has('Frontend')).toBe(true);
    expect(result.porMódulo.has('Backend')).toBe(true);
  });
});

describe('Hour-PersonMonth Conversion', () => {
  it('should convert person-months to hours (152 hours/month)', () => {
    expect(personMesesAHoras(1)).toBe(152);
    expect(personMesesAHoras(10)).toBe(1520);
    expect(personMesesAHoras(0.5)).toBe(76);
  });

  it('should convert hours to person-months', () => {
    expect(horasAPersonMeses(152)).toBe(1);
    expect(horasAPersonMeses(1520)).toBe(10);
    expect(horasAPersonMeses(76)).toBe(0.5);
  });

  it('should be reversible', () => {
    const original = 25;

    const hours = personMesesAHoras(original);
    const restored = horasAPersonMeses(hours);

    expect(restored).toBeCloseTo(original, 5);
  });

  it('should handle zero', () => {
    expect(personMesesAHoras(0)).toBe(0);
    expect(horasAPersonMeses(0)).toBe(0);
  });
});

describe('Cost Calculation Helpers', () => {
  it('should calculate cost with multiplier', () => {
    const cost = calcularCostoConMultiplicador(100, 50, 1.0);
    expect(cost).toBe(5000);
  });

  it('should apply regional multiplier', () => {
    const baseCost = calcularCostoConMultiplicador(100, 50, 1.0);
    const costWithMultiplier = calcularCostoConMultiplicador(100, 50, 1.5);

    expect(costWithMultiplier).toBeGreaterThan(baseCost);
  });

  it('should format currency', () => {
    const formatted = formatearCosto(10000, 'USD');
    expect(formatted).toContain('$');
    expect(formatted).toContain('10');
  });

  it('should handle EUR currency', () => {
    const formatted = formatearCosto(10000, 'EUR');
    expect(formatted).toContain('€');
  });

  it('should calculate project duration', () => {
    const duration1 = calcularDuraciónDelProyecto(12, 1);
    expect(duration1).toContain('year');

    const duration2 = calcularDuraciónDelProyecto(6, 1);
    expect(duration2).toContain('month');

    const duration3 = calcularDuraciónDelProyecto(24, 2);
    expect(duration3).toContain('year');
  });

  it('should throw error for invalid team size', () => {
    expect(() => calcularDuraciónDelProyecto(10, 0)).toThrow();
    expect(() => calcularDuraciónDelProyecto(10, -1)).toThrow();
  });
});

describe('Regional Rates Validation', () => {
  it('should return default rates when none provided', () => {
    const rates = obtenerTasasRegionales();

    expect(rates.latAmPorHora).toBeGreaterThan(0);
    expect(rates.usPorHora).toBeGreaterThan(0);
    expect(rates.euPorHora).toBeGreaterThan(0);
    expect(rates.eurAUsd).toBeGreaterThan(0);
  });

  it('should override default rates', () => {
    const custom = { latAmPorHora: 100 };
    const rates = obtenerTasasRegionales(custom);

    expect(rates.latAmPorHora).toBe(100);
    expect(rates.usPorHora).toBeGreaterThan(0); // Default used for others
  });

  it('should throw error for negative rates', () => {
    expect(() => obtenerTasasRegionales({ latAmPorHora: -10 })).toThrow();
  });

  it('should throw error for zero rates', () => {
    expect(() => obtenerTasasRegionales({ usPorHora: 0 })).toThrow();
  });
});

describe('Property Tests: RCN Calculation', () => {
  /**
   * **Property 11: RCN scales with COCOMO effort**
   * Validates: Requirements 3.2, 3.4, 3.6
   */
  it('Property 11: RCN cost is positive for positive effort', () => {
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 100000 }), (sloc) => {
        const datos: DatosDeProyecto = { sloc, módulo: 'Test' };
        const cocomoEst = calcularCOCOMOII(sloc, datos);
        const result = calcularRCN(cocomoEst, undefined, sloc);

        if (sloc > 0) {
          expect(result.costoLatAm.medio).toBeGreaterThan(0);
          expect(result.costoUS.medio).toBeGreaterThan(0);
        } else {
          expect(result.costoLatAm.medio).toBe(0);
        }
      }),
      { numRuns: 30 }
    );
  });

  /**
   * **Property 12: Hour-PersonMonth conversions are bijective**
   * Validates: Requirements 3.4 (conversion reversibility)
   */
  it('Property 12: Hour-PersonMonth conversions are reversible', () => {
    fc.assert(
      fc.property(
        fc.float({
          min: 0,
          max: 10000,
          noDefaultInfinity: true,
          noNaN: true,
        }),
        (personMeses) => {
          const hours = personMesesAHoras(personMeses);
          const restored = horasAPersonMeses(hours);

          expect(restored).toBeCloseTo(personMeses, 5);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * **Property 13: Cost increases with hours**
   */
  it('Property 13: Cost increases monotonically with effort', () => {
    fc.assert(
      fc.property(
        fc.tuple(fc.integer({ min: 100, max: 50000 }), fc.integer({ min: 100, max: 50000 })),
        ([sloc1, sloc2]) => {
          if (sloc1 === sloc2) return true; // Skip equal case

          const datos1: DatosDeProyecto = { sloc: sloc1, módulo: 'Test' };
          const datos2: DatosDeProyecto = { sloc: sloc2, módulo: 'Test' };

          const cocomo1 = calcularCOCOMOII(sloc1, datos1);
          const cocomo2 = calcularCOCOMOII(sloc2, datos2);

          const rcn1 = calcularRCN(cocomo1, undefined, sloc1);
          const rcn2 = calcularRCN(cocomo2, undefined, sloc2);

          // Higher SLOC should result in higher cost (for LatAm)
          if (sloc1 > sloc2) {
            expect(rcn1.costoLatAm.medio).toBeGreaterThan(rcn2.costoLatAm.medio);
          }
        }
      ),
      { numRuns: 30 }
    );
  });
});
