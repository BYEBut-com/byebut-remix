/**
 * Tests for COCOMO II calculation (T5.2, T5.3)
 *
 * **Property 8: COCOMO II respects SLOC limits (not exponential runaway)**
 * **Property 9: IA-adjusted cost is always ≤ base cost**
 * **Property 10: IA adjustment reduces effort, never increases it**
 */

import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import {
  calcularCOCOMOII,
  ajustarCOCOMOPorIA,
  crearMultiplicadores,
  validarMultiplicador,
} from '../components/COCOMOCalculator';
import { DatosDeProyecto, EsfuerzoMultiplicadores } from '../types/costs';

describe('T5.2: COCOMO II Base Calculation', () => {
  it('should return zero estimates for zero SLOC', () => {
    const datos: DatosDeProyecto = { sloc: 0, módulo: 'Test' };
    const result = calcularCOCOMOII(0, datos);

    expect(result.personMesesCentral).toBe(0);
    expect(result.personMesesBajo).toBe(0);
    expect(result.personMesesAlto).toBe(0);
    expect(result.horasCentrales).toBe(0);
  });

  it('should calculate positive effort for positive SLOC', () => {
    const datos: DatosDeProyecto = { sloc: 1000, módulo: 'Test' };
    const result = calcularCOCOMOII(1000, datos);

    expect(result.personMesesCentral).toBeGreaterThan(0);
    expect(result.personMesesBajo).toBeGreaterThan(0);
    expect(result.personMesesAlto).toBeGreaterThan(0);
  });

  it('should maintain range relationship: bajo < medio < alto', () => {
    const datos: DatosDeProyecto = { sloc: 5000, módulo: 'Backend' };
    const result = calcularCOCOMOII(5000, datos);

    expect(result.personMesesBajo).toBeLessThan(result.personMesesCentral);
    expect(result.personMesesCentral).toBeLessThan(result.personMesesAlto);
  });

  it('should apply effort multipliers correctly', () => {
    const multiplicadores = crearMultiplicadores({
      cplx: 1.5, // high complexity multiplier
    });

    const datosConMultiplicador: DatosDeProyecto = {
      sloc: 1000,
      módulo: 'Test',
      multiplicadores,
    };

    const datosDefecto: DatosDeProyecto = {
      sloc: 1000,
      módulo: 'Test',
    };

    const resultConMultiplicador = calcularCOCOMOII(1000, datosConMultiplicador);
    const resultDefecto = calcularCOCOMOII(1000, datosDefecto);

    // Higher complexity should result in higher effort
    expect(resultConMultiplicador.personMesesCentral).toBeGreaterThan(
      resultDefecto.personMesesCentral
    );
  });

  it('should calculate hours from person-months (152 hours/month)', () => {
    const datos: DatosDeProyecto = { sloc: 1000, módulo: 'Test' };
    const result = calcularCOCOMOII(1000, datos);

    expect(result.horasCentrales).toBe(result.personMesesCentral * 152);
    expect(result.horasBajas).toBe(result.personMesesBajo * 152);
    expect(result.horasAltas).toBe(result.personMesesAlto * 152);
  });

  it('should set delivery date in future', () => {
    const datos: DatosDeProyecto = { sloc: 1000, módulo: 'Test' };
    const result = calcularCOCOMOII(1000, datos);
    const now = new Date();

    expect(result.fechaEntregaProbable.getTime()).toBeGreaterThan(now.getTime());
  });

  it('should handle small SLOC (< 1000)', () => {
    const datos: DatosDeProyecto = { sloc: 100, módulo: 'Micro' };
    const result = calcularCOCOMOII(100, datos);

    expect(result.personMesesCentral).toBeGreaterThan(0);
    expect(result.personMesesCentral).toBeLessThan(10); // Should be small
  });

  it('should handle large SLOC (> 100,000)', () => {
    const datos: DatosDeProyecto = { sloc: 500000, módulo: 'Enterprise' };
    const result = calcularCOCOMOII(500000, datos);

    expect(result.personMesesCentral).toBeGreaterThan(0);
    expect(result.personMesesCentral).toBeLessThan(5000); // Should not be astronomical
  });
});

describe('T5.3: COCOMO II IA Adjustment', () => {
  let baseEstimates: ReturnType<typeof calcularCOCOMOII>;

  beforeEach(() => {
    const datos: DatosDeProyecto = { sloc: 10000, módulo: 'Test' };
    baseEstimates = calcularCOCOMOII(10000, datos);
  });

  it('should return base estimates when %IA = 0', () => {
    const result = ajustarCOCOMOPorIA(baseEstimates, 0);

    expect(result.personMesesAjustados.personMesesCentral).toBe(baseEstimates.personMesesCentral);
    expect(result.factorDeAceleración).toBe(1.0);
    expect(result.ahorroEnPersonMeses).toBe(0);
  });

  it('should reduce effort when %IA > 0', () => {
    const result = ajustarCOCOMOPorIA(baseEstimates, 50);

    expect(result.personMesesAjustados.personMesesCentral).toBeLessThan(
      baseEstimates.personMesesCentral
    );
    expect(result.ahorroEnPersonMeses).toBeGreaterThan(0);
    expect(result.factorDeAceleración).toBeLessThan(1.0);
  });

  it('should apply 50% IA as example', () => {
    const result = ajustarCOCOMOPorIA(baseEstimates, 50);

    // Formula: 1 - (50/100) * 0.65 = 1 - 0.325 = 0.675
    expect(result.factorDeAceleración).toBeCloseTo(0.675, 2);
    expect(result.personMesesAjustados.personMesesCentral).toBeCloseTo(
      baseEstimates.personMesesCentral * 0.675,
      0
    );
  });

  it('should apply maximum acceleration at 100% IA', () => {
    const result = ajustarCOCOMOPorIA(baseEstimates, 100);

    // Formula: 1 - (100/100) * 0.65 = 1 - 0.65 = 0.35
    expect(result.factorDeAceleración).toBeCloseTo(0.35, 2);
    expect(result.personMesesAjustados.personMesesCentral).toBeCloseTo(
      baseEstimates.personMesesCentral * 0.35,
      0
    );
  });

  it('should throw error for invalid %IA', () => {
    expect(() => ajustarCOCOMOPorIA(baseEstimates, -1)).toThrow();
    expect(() => ajustarCOCOMOPorIA(baseEstimates, 101)).toThrow();
  });

  it('should maintain range relationships after adjustment', () => {
    const result = ajustarCOCOMOPorIA(baseEstimates, 50);
    const adjusted = result.personMesesAjustados;

    expect(adjusted.personMesesBajo).toBeLessThan(adjusted.personMesesCentral);
    expect(adjusted.personMesesCentral).toBeLessThan(adjusted.personMesesAlto);
  });

  it('should save hours proportionally', () => {
    const result = ajustarCOCOMOPorIA(baseEstimates, 30);

    const expectedSavings = baseEstimates.horasCentrales * (1 - result.factorDeAceleración);
    expect(result.ahorroEnHoras).toBeCloseTo(expectedSavings, 0);
  });
});

describe('Effort Multiplier Validation', () => {
  it('should validate RELY within range', () => {
    expect(validarMultiplicador('rely', 0.82)).toBe(true);
    expect(validarMultiplicador('rely', 1.4)).toBe(true);
    expect(validarMultiplicador('rely', 0.5)).toBe(false);
    expect(validarMultiplicador('rely', 1.5)).toBe(false);
  });

  it('should validate CPLX within range', () => {
    expect(validarMultiplicador('cplx', 0.73)).toBe(true);
    expect(validarMultiplicador('cplx', 1.74)).toBe(true);
    expect(validarMultiplicador('cplx', 0.5)).toBe(false);
    expect(validarMultiplicador('cplx', 2.0)).toBe(false);
  });

  it('should create valid default multipliers', () => {
    const mults = crearMultiplicadores();

    expect(validarMultiplicador('rely', mults.rely)).toBe(true);
    expect(validarMultiplicador('data', mults.data)).toBe(true);
    expect(validarMultiplicador('cplx', mults.cplx)).toBe(true);
    expect(validarMultiplicador('ruse', mults.ruse)).toBe(true);
    expect(validarMultiplicador('docu', mults.docu)).toBe(true);
    expect(validarMultiplicador('time', mults.time)).toBe(true);
    expect(validarMultiplicador('stor', mults.stor)).toBe(true);
    expect(validarMultiplicador('pvol', mults.pvol)).toBe(true);
  });
});

describe('Property Tests: COCOMO II', () => {
  /**
   * **Property 8: COCOMO II respects SLOC limits (not exponential runaway)**
   * Validates: Requirements 3.2 (COCOMO consistency)
   */
  it('Property 8: COCOMO effort scales reasonably with SLOC', () => {
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 1000000 }), (sloc) => {
        const datos: DatosDeProyecto = { sloc, módulo: 'Test' };
        const result = calcularCOCOMOII(sloc, datos);

        // Effort should be positive
        expect(result.personMesesCentral).toBeGreaterThan(0);

        // Effort shouldn't be astronomical (rough upper bound)
        // For 1M SLOC, shouldn't exceed ~5000 person-months
        expect(result.personMesesCentral).toBeLessThan(5000);

        // Range should be: bajo < medio < alto
        expect(result.personMesesBajo).toBeLessThan(result.personMesesCentral);
        expect(result.personMesesCentral).toBeLessThan(result.personMesesAlto);
      }),
      { numRuns: 50 }
    );
  });

  /**
   * **Property 9: IA adjustment always reduces effort**
   * Validates: Requirements 3.2 (IA acceleration)
   */
  it('Property 9: IA adjustment never increases effort', () => {
    fc.assert(
      fc.property(
        fc.tuple(fc.integer({ min: 100, max: 100000 }), fc.integer({ min: 1, max: 100 })),
        ([sloc, iaPercent]) => {
          const datos: DatosDeProyecto = { sloc, módulo: 'Test' };
          const baseEstimates = calcularCOCOMOII(sloc, datos);
          const result = ajustarCOCOMOPorIA(baseEstimates, iaPercent);

          // Adjusted should be ≤ base
          expect(result.personMesesAjustados.personMesesCentral).toBeLessThanOrEqual(
            baseEstimates.personMesesCentral * 1.001
          ); // Allow 0.1% rounding error

          // Savings should be ≥ 0
          expect(result.ahorroEnPersonMeses).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * **Property 10: Effort multipliers are always positive and < 2.0**
   */
  it('Property 10: Effort multipliers stay within COCOMO bounds', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1000, max: 100000 }), (sloc) => {
        const datos: DatosDeProyecto = { sloc, módulo: 'Test' };
        const result = calcularCOCOMOII(sloc, datos);

        // All multipliers should be positive
        expect(result.multiplicadores.rely).toBeGreaterThan(0);
        expect(result.multiplicadores.data).toBeGreaterThan(0);
        expect(result.multiplicadores.cplx).toBeGreaterThan(0);

        // Product should be reasonable
        expect(result.productoDEMultiplicadores).toBeGreaterThan(0);
        expect(result.productoDEMultiplicadores).toBeLessThan(5.0);
      }),
      { numRuns: 30 }
    );
  });
});
