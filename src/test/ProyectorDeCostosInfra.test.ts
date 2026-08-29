/**
 * Tests para ProyectorDeCostosInfra
 *
 * Incluye tests unitarios y property-based tests
 * Property tests validan:
 * - 5.1: Costos proyectados siempre >= costos base
 * - 5.2: Monotonicidad: 1año <= 2años <= 5años
 * - 5.2: Escalado realista: 10x < 100x < 1000x
 * - 5.2: Escalado sublineal: no es lineal (10x cuesta < 100)
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  proyectarCostosDeInfraestructura,
  leerCostosBase,
  proyectarEscenariosTemporal,
  proyectarEscenariosEscalado,
  CostosDeInfraestructuraProyectados,
} from '../components/ProyectorDeCostosInfra';
import { obtenerConfigPredeterminada } from '../config/schema';

describe('ProyectorDeCostosInfra', () => {
  describe('Unit Tests: leerCostosBase', () => {
    it('debe retornar estructura con 5 servicios', () => {
      const config = obtenerConfigPredeterminada();
      const costos = leerCostosBase(config);
      
      expect(Object.keys(costos).length).toBe(5);
      expect(costos).toHaveProperty('postgres');
      expect(costos).toHaveProperty('redis');
      expect(costos).toHaveProperty('hosting');
      expect(costos).toHaveProperty('cdn');
      expect(costos).toHaveProperty('apis');
    });

    it('debe retornar costos defaults correctos', () => {
      const config = obtenerConfigPredeterminada();
      const costos = leerCostosBase(config);
      
      expect(costos.postgres).toBe(500);
      expect(costos.redis).toBe(50);
      expect(costos.hosting).toBe(1000);
      expect(costos.cdn).toBe(100);
      expect(costos.apis).toBe(200);
    });

    it('debe calcular costo mensual total de 1850', () => {
      const config = obtenerConfigPredeterminada();
      const costos = leerCostosBase(config);
      const total = Object.values(costos).reduce((a, b) => a + b, 0);
      
      expect(total).toBe(1850);
    });

    it('todos los costos deben ser positivos', () => {
      const config = obtenerConfigPredeterminada();
      const costos = leerCostosBase(config);
      
      Object.values(costos).forEach(costo => {
        expect(costo).toBeGreaterThan(0);
      });
    });
  });

  describe('Unit Tests: proyectarEscenariosTemporal', () => {
    it('debe retornar 3 escenarios (1año, 2años, 5años)', () => {
      const escenarios = proyectarEscenariosTemporal(1000, obtenerConfigPredeterminada());
      
      expect(escenarios).toHaveLength(3);
      expect(escenarios.map(e => e.período)).toEqual(['1año', '2años', '5años']);
    });

    it('1 año: 12 meses sin inflación', () => {
      const costoMensual = 1000;
      const escenarios = proyectarEscenariosTemporal(costoMensual, obtenerConfigPredeterminada());
      const esc1año = escenarios[0];
      
      expect(esc1año.costoTotal).toBeCloseTo(12000, 0);
      expect(esc1año.costoPorMes).toBeCloseTo(1000, 0);
    });

    it('2 años: aplicar inflación 3% a año 2', () => {
      const costoMensual = 1000;
      const config = obtenerConfigPredeterminada();
      const escenarios = proyectarEscenariosTemporal(costoMensual, config);
      const esc2años = escenarios[1];
      
      // Año 1: 1000 * 12 = 12000
      // Año 2: 1000 * 12 * 1.03 = 12360
      // Total: 24360
      const costoEsperado = 12000 + 12360;
      expect(esc2años.costoTotal).toBeCloseTo(costoEsperado, 0);
      expect(esc2años.costoPorMes).toBeCloseTo(costoEsperado / 24, 0);
    });

    it('5 años: suma acumulativa con inflación', () => {
      const costoMensual = 1000;
      const config = obtenerConfigPredeterminada();
      const escenarios = proyectarEscenariosTemporal(costoMensual, config);
      const esc5años = escenarios[2];
      
      // Suma de 5 años con inflación acumulativa
      let costoEsperado = 0;
      for (let año = 0; año < 5; año++) {
        costoEsperado += 1000 * 12 * Math.pow(1.03, año);
      }
      
      expect(esc5años.costoTotal).toBeCloseTo(costoEsperado, 1);
      expect(esc5años.costoPorMes).toBeCloseTo(costoEsperado / 60, 1);
    });

    it('escenarios deben ser monótonos: 1año <= 2años <= 5años', () => {
      const costoMensual = 5000;
      const escenarios = proyectarEscenariosTemporal(costoMensual, obtenerConfigPredeterminada());
      
      expect(escenarios[0].costoTotal).toBeLessThanOrEqual(escenarios[1].costoTotal);
      expect(escenarios[1].costoTotal).toBeLessThanOrEqual(escenarios[2].costoTotal);
    });
  });

  describe('Unit Tests: proyectarEscenariosEscalado', () => {
    it('debe retornar 3 escenarios (10x, 100x, 1000x)', () => {
      const escenarios = proyectarEscenariosEscalado(1000);
      
      expect(escenarios).toHaveLength(3);
      expect(escenarios.map(e => e.factor)).toEqual(['10x', '100x', '1000x']);
    });

    it('10x: multiplicador debe ser 8x', () => {
      const costoMensual = 1000;
      const escenarios = proyectarEscenariosEscalado(costoMensual);
      const esc10x = escenarios[0];
      
      expect(esc10x.costoMensual).toBe(8000);
      expect(esc10x.costoAnual).toBe(96000);
    });

    it('100x: multiplicador debe ser 50x', () => {
      const costoMensual = 1000;
      const escenarios = proyectarEscenariosEscalado(costoMensual);
      const esc100x = escenarios[1];
      
      expect(esc100x.costoMensual).toBe(50000);
      expect(esc100x.costoAnual).toBe(600000);
    });

    it('1000x: multiplicador debe ser 300x', () => {
      const costoMensual = 1000;
      const escenarios = proyectarEscenariosEscalado(costoMensual);
      const esc1000x = escenarios[2];
      
      expect(esc1000x.costoMensual).toBe(300000);
      expect(esc1000x.costoAnual).toBe(3600000);
    });

    it('escenarios deben ser monótonos: 10x <= 100x <= 1000x', () => {
      const costoMensual = 5000;
      const escenarios = proyectarEscenariosEscalado(costoMensual);
      
      expect(escenarios[0].costoMensual).toBeLessThanOrEqual(escenarios[1].costoMensual);
      expect(escenarios[1].costoMensual).toBeLessThanOrEqual(escenarios[2].costoMensual);
    });

    it('escalados deben ser sublineales (no lineal 10x, 100x, 1000x)', () => {
      const costoMensual = 100;
      const escenarios = proyectarEscenariosEscalado(costoMensual);
      
      // Lineal sería: 10×100=1000, 100×100=10000, 1000×100=100000
      // Sublineal debe ser: <1000, <10000, <100000 (más que base pero menos que lineal)
      expect(escenarios[0].costoMensual).toBe(800);    // 8x < 10x
      expect(escenarios[1].costoMensual).toBe(5000);   // 50x < 100x
      expect(escenarios[2].costoMensual).toBe(30000);  // 300x < 1000x
    });

    it('costo anual debe ser costo mensual × 12', () => {
      const costoMensual = 2500;
      const escenarios = proyectarEscenariosEscalado(costoMensual);
      
      escenarios.forEach(escenario => {
        expect(escenario.costoAnual).toBe(escenario.costoMensual * 12);
      });
    });
  });

  describe('Unit Tests: proyectarCostosDeInfraestructura', () => {
    it('debe retornar estructura con costos base, escenarios temporal y escalado', () => {
      const config = obtenerConfigPredeterminada();
      const resultado = proyectarCostosDeInfraestructura(config);
      
      expect(resultado).toHaveProperty('costosMensualesBase');
      expect(resultado).toHaveProperty('escenariosTemporal');
      expect(resultado).toHaveProperty('escenariosEscalado');
    });

    it('costos mensuales base: dev 20%, staging 30%, prod 50%', () => {
      const config = obtenerConfigPredeterminada();
      const resultado = proyectarCostosDeInfraestructura(config);
      const base = resultado.costosMensualesBase;
      
      const total = base.total;
      expect(base.dev).toBeCloseTo(total * 0.2, 1);
      expect(base.staging).toBeCloseTo(total * 0.3, 1);
      expect(base.prod).toBeCloseTo(total * 0.5, 1);
    });

    it('escenariosTemporal debe retornar 3 períodos', () => {
      const config = obtenerConfigPredeterminada();
      const resultado = proyectarCostosDeInfraestructura(config);
      
      expect(resultado.escenariosTemporal).toHaveLength(3);
    });

    it('escenariosEscalado debe retornar 3 factores', () => {
      const config = obtenerConfigPredeterminada();
      const resultado = proyectarCostosDeInfraestructura(config);
      
      expect(resultado.escenariosEscalado).toHaveLength(3);
    });

    it('suma de ambientes debe igualar total', () => {
      const config = obtenerConfigPredeterminada();
      const resultado = proyectarCostosDeInfraestructura(config);
      const base = resultado.costosMensualesBase;
      
      const sumaAmbientes = base.dev + base.staging + base.prod;
      expect(sumaAmbientes).toBeCloseTo(base.total, 1);
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * PROPERTY 1: Costos proyectados siempre >= costos base
     * Valida: requirements 5.1 (ingesta correcta)
     */
    it('costos proyectados >= costos base (monotonicidad)', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 100000 }), // costo mensual
          (costoMensual) => {
            const escenarios = proyectarEscenariosTemporal(
              costoMensual,
              obtenerConfigPredeterminada()
            );
            
            // Todos los costos totales deben ser >= al costo base anual
            const costoBaseAnual = costoMensual * 12;
            escenarios.forEach(e => {
              expect(e.costoTotal).toBeGreaterThanOrEqual(costoBaseAnual);
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * PROPERTY 2: Costo 5-años >= costo 2-años >= costo 1-año
     * Valida: requirements 5.2 (proyección monotónica)
     */
    it('escenarios temporales son monótonos: 1año <= 2años <= 5años', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 50000 }), // costo mensual
          (costoMensual) => {
            const escenarios = proyectarEscenariosTemporal(
              costoMensual,
              obtenerConfigPredeterminada()
            );
            
            // Verificar monotonicidad estricta creciente
            expect(escenarios[0].costoTotal).toBeLessThanOrEqual(escenarios[1].costoTotal);
            expect(escenarios[1].costoTotal).toBeLessThanOrEqual(escenarios[2].costoTotal);
            // Al menos una desigualdad debe ser estricta (con inflación)
            expect(escenarios[2].costoTotal).toBeGreaterThan(escenarios[1].costoTotal);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * PROPERTY 3: Escalados cuestan más que base pero menos que lineal
     * Valida: requirements 5.2 (escalado sublineal)
     */
    it('escalados son sublineales: base < 8x < 100x < 300x pero no lineales', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 10000 }), // costo mensual base
          (costoMensual) => {
            const escenarios = proyectarEscenariosEscalado(costoMensual);
            
            // 10x debe costar más que base pero menos que lineal 10x
            expect(escenarios[0].costoMensual).toBeGreaterThan(costoMensual);
            expect(escenarios[0].costoMensual).toBeLessThan(costoMensual * 10);
            
            // 100x debe costar más que 10x pero menos que lineal 100x
            expect(escenarios[1].costoMensual).toBeGreaterThan(escenarios[0].costoMensual);
            expect(escenarios[1].costoMensual).toBeLessThan(costoMensual * 100);
            
            // 1000x debe costar más que 100x pero menos que lineal 1000x
            expect(escenarios[2].costoMensual).toBeGreaterThan(escenarios[1].costoMensual);
            expect(escenarios[2].costoMensual).toBeLessThan(costoMensual * 1000);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * PROPERTY 4: Costo por mes = costo total / meses
     * Valida: consistencia de conversión de unidades
     */
    it('costoPorMes = costoTotal / meses (conversión bidireccional)', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 50000 }), // costo mensual
          (costoMensual) => {
            const escenarios = proyectarEscenariosTemporal(
              costoMensual,
              obtenerConfigPredeterminada()
            );
            
            // Verificar conversión para cada período
            expect(escenarios[0].costoPorMes).toBeCloseTo(escenarios[0].costoTotal / 12, 0);
            expect(escenarios[1].costoPorMes).toBeCloseTo(escenarios[1].costoTotal / 24, 0);
            expect(escenarios[2].costoPorMes).toBeCloseTo(escenarios[2].costoTotal / 60, 0);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * PROPERTY 5: Costo anual = costo mensual × 12
     * Valida: consistencia de conversión (escenarios escalados)
     */
    it('costoAnual = costoMensual × 12 (escalados)', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 50000 }), // costo mensual
          (costoMensual) => {
            const escenarios = proyectarEscenariosEscalado(costoMensual);
            
            escenarios.forEach(e => {
              expect(e.costoAnual).toBe(e.costoMensual * 12);
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * PROPERTY 6: Costos base siempre positivos
     * Valida: no hay costos negativos o cero
     */
    it('todos los costos deben ser positivos', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 100000 }), // costo mensual
          (costoMensual) => {
            const escenarios1 = proyectarEscenariosTemporal(
              costoMensual,
              obtenerConfigPredeterminada()
            );
            const escenarios2 = proyectarEscenariosEscalado(costoMensual);
            
            escenarios1.forEach(e => {
              expect(e.costoTotal).toBeGreaterThan(0);
              expect(e.costoPorMes).toBeGreaterThan(0);
            });
            
            escenarios2.forEach(e => {
              expect(e.costoMensual).toBeGreaterThan(0);
              expect(e.costoAnual).toBeGreaterThan(0);
            });
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
