/**
 * T6.3: Tests para Calculador RCNLD
 * 
 * Valida la implementación de RCNLD (RCN Menos Depreciación) con tests unitarios
 * y property-based tests.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import {
  calcularRCNLD,
  calcularRCNLDPorModulo,
  validarTasaDeObsolescencia,
  obtenerTasaDeObsolescencia,
  calcularMontoDeObsolescencia,
  calcularCostoDeDeudaTécnica,
  TASAS_DE_OBSOLESCENCIA_PREDETERMINADAS,
} from '../components/CalculadorRCNLD';
import {
  CostoDeReposiciónNuevo,
  DatosDeObsolescencia,
} from '../types/valuation';
import { AnálisisDeDeudaTécnica } from '../types/costs';

describe('T6.3: Calculador RCNLD', () => {
  /**
   * Test 1: Validación de tasas de obsolescencia
   */
  describe('T6.3.1: Validar tasas de obsolescencia', () => {
    it('debe aceptar tasas dentro del rango permitido (10% a 30%)', () => {
      expect(validarTasaDeObsolescencia(0.10)).toBe(true);
      expect(validarTasaDeObsolescencia(0.15)).toBe(true);
      expect(validarTasaDeObsolescencia(0.30)).toBe(true);
    });

    it('debe rechazar tasas fuera del rango permitido', () => {
      expect(validarTasaDeObsolescencia(0.05)).toBe(false);
      expect(validarTasaDeObsolescencia(0.35)).toBe(false);
      expect(validarTasaDeObsolescencia(-0.15)).toBe(false);
    });

    it('debe obtener tasa predeterminada por tipo de módulo', () => {
      expect(obtenerTasaDeObsolescencia('frontend')).toBe(0.15);
      expect(obtenerTasaDeObsolescencia('backend')).toBe(0.20);
      expect(obtenerTasaDeObsolescencia('rust')).toBe(0.10);
      expect(obtenerTasaDeObsolescencia('python')).toBe(0.25);
      expect(obtenerTasaDeObsolescencia('database')).toBe(0.15);
    });

    it('debe usar tasa personalizada si se proporciona', () => {
      expect(obtenerTasaDeObsolescencia('frontend', 0.22)).toBe(0.22);
      expect(obtenerTasaDeObsolescencia(undefined, 0.12)).toBe(0.12);
    });

    it('debe lanzar error si tasa personalizada está fuera de rango', () => {
      expect(() => obtenerTasaDeObsolescencia('frontend', 0.05)).toThrow();
      expect(() => obtenerTasaDeObsolescencia('backend', 0.40)).toThrow();
    });
  });

  /**
   * Test 2: Cálculo de monto de obsolescencia
   */
  describe('T6.3.2: Calcular monto de obsolescencia', () => {
    it('debe calcular correctamente el monto de obsolescencia', () => {
      const rcnBase = 1000000;
      const tasa = 0.20;
      const resultado = calcularMontoDeObsolescencia(rcnBase, tasa);
      expect(resultado).toBe(200000);
    });

    it('debe manejar valores pequeños', () => {
      const resultado = calcularMontoDeObsolescencia(1000, 0.15);
      expect(resultado).toBe(150);
    });

    it('debe manejar tasas extremas dentro del rango', () => {
      const rcnBase = 1000000;
      expect(calcularMontoDeObsolescencia(rcnBase, 0.10)).toBe(100000);
      expect(calcularMontoDeObsolescencia(rcnBase, 0.30)).toBe(300000);
    });
  });

  /**
   * Test 3: Cálculo de costo de deuda técnica
   */
  describe('T6.3.3: Calcular costo de deuda técnica', () => {
    it('debe retornar 0 si no hay deuda técnica', () => {
      expect(calcularCostoDeDeudaTécnica(undefined)).toBe(0);
    });

    it('debe usar el costo directo si está disponible', () => {
      const deuda: AnálisisDeDeudaTécnica = {
        problemas: [],
        costo: 50000,
        días: 10,
      };
      expect(calcularCostoDeDeudaTécnica(deuda)).toBe(50000);
    });

    it('debe calcular costo basado en días si no hay costo directo', () => {
      const deuda: AnálisisDeDeudaTécnica = {
        problemas: [],
        costo: 0,
        días: 20,
      };
      expect(calcularCostoDeDeudaTécnica(deuda, 500)).toBe(10000);
    });

    it('debe usar tarifa diaria personalizada', () => {
      const deuda: AnálisisDeDeudaTécnica = {
        problemas: [],
        costo: 0,
        días: 10,
      };
      expect(calcularCostoDeDeudaTécnica(deuda, 1000)).toBe(10000);
    });
  });

  /**
   * Test 4: Cálculo completo de RCNLD - caso simple
   */
  describe('T6.3.4: Calcular RCNLD simple', () => {
    let rcnBase: CostoDeReposiciónNuevo;
    let datosDeObsolescencia: DatosDeObsolescencia;

    beforeAll(() => {
      rcnBase = {
        total: 1000000,
        desglose: {
          desarrollo: 600000,
          infraestructura: 200000,
          testing: 150000,
          documentación: 50000,
        },
      };

      datosDeObsolescencia = {
        tasaDeObsolescencia: 0.20,
        tipoDeModulo: 'backend',
        justificación: 'Stack establecido con cambios regulares',
      };
    });

    it('debe calcular RCNLD sin deuda técnica', () => {
      const resultado = calcularRCNLD(rcnBase, datosDeObsolescencia);

      // RCNLD bajo: 1000000 - (1000000 * 0.20) = 800000
      expect(resultado.rcnld.bajo).toBe(800000);

      // Sin deuda técnica
      expect(resultado.costoDEDeudaTécnica).toBe(0);
      expect(resultado.tasaDeObsolescencia).toBe(0.20);
      expect(resultado.montoDeObsolescencia).toBe(200000);
    });

    it('debe incluir deuda técnica en cálculo', () => {
      const deuda: AnálisisDeDeudaTécnica = {
        problemas: [
          {
            descripción: 'Código legacy',
            severidad: 'alta',
            ubicación: 'src/old',
          },
        ],
        costo: 100000,
        días: 20,
      };

      const resultado = calcularRCNLD(rcnBase, datosDeObsolescencia, deuda);

      // RCNLD bajo: 800000
      expect(resultado.rcnld.bajo).toBe(800000);
      // RCNLD medio: 800000 + (100000 * 0.5) = 850000
      expect(resultado.rcnld.medio).toBe(850000);
      // RCNLD alto: 800000 + 100000 = 900000
      expect(resultado.rcnld.alto).toBe(900000);
      expect(resultado.costoDEDeudaTécnica).toBe(100000);
    });

    it('debe generar justificación descriptiva', () => {
      const resultado = calcularRCNLD(rcnBase, datosDeObsolescencia);
      expect(resultado.justificación).toContain('1.000.000');
      expect(resultado.justificación).toContain('20.0%');
      expect(resultado.justificación).toContain('backend');
    });
  });

  /**
   * Test 5: RCNLD con diferentes tipos de módulo
   */
  describe('T6.3.5: RCNLD con tasas por tipo de módulo', () => {
    const rcnBase: CostoDeReposiciónNuevo = {
      total: 1000000,
      desglose: {
        desarrollo: 600000,
        infraestructura: 200000,
        testing: 150000,
        documentación: 50000,
      },
    };

    it('debe aplicar tasa baja para Rust (10%)', () => {
      const datos: DatosDeObsolescencia = {
        tasaDeObsolescencia: 0.10,
        tipoDeModulo: 'rust',
        justificación: 'Bajo cambio esperado',
      };
      const resultado = calcularRCNLD(rcnBase, datos);
      expect(resultado.montoDeObsolescencia).toBe(100000);
      expect(resultado.rcnld.bajo).toBe(900000);
    });

    it('debe aplicar tasa alta para Python (25%)', () => {
      const datos: DatosDeObsolescencia = {
        tasaDeObsolescencia: 0.25,
        tipoDeModulo: 'python',
        justificación: 'Volatilidad en dispositivos',
      };
      const resultado = calcularRCNLD(rcnBase, datos);
      expect(resultado.montoDeObsolescencia).toBe(250000);
      expect(resultado.rcnld.bajo).toBe(750000);
    });

    it('debe aplicar tasa media para Frontend (15%)', () => {
      const datos: DatosDeObsolescencia = {
        tasaDeObsolescencia: 0.15,
        tipoDeModulo: 'frontend',
        justificación: 'Framework estable',
      };
      const resultado = calcularRCNLD(rcnBase, datos);
      expect(resultado.montoDeObsolescencia).toBe(150000);
      expect(resultado.rcnld.bajo).toBe(850000);
    });
  });

  /**
   * Test 6: Validación de invariantes (Property 14)
   */
  describe('T6.3.6: Property 14 - RCNLD ≤ RCN', () => {
    /**
     * PROPERTY 14: RCN nunca es cero
     * Valida: requirements.3.2 (cálculos realistas)
     */
    it('Property 14a: RCNLD bajo siempre es menor o igual a RCN', () => {
      const testCases = [
        { rcn: 100000, tasa: 0.10 },
        { rcn: 500000, tasa: 0.20 },
        { rcn: 2000000, tasa: 0.30 },
        { rcn: 1000, tasa: 0.15 },
      ];

      testCases.forEach(({ rcn, tasa }) => {
        const rcnObj: CostoDeReposiciónNuevo = {
          total: rcn,
          desglose: {
            desarrollo: rcn * 0.6,
            infraestructura: rcn * 0.2,
            testing: rcn * 0.15,
            documentación: rcn * 0.05,
          },
        };

        const datos: DatosDeObsolescencia = {
          tasaDeObsolescencia: tasa,
          justificación: 'Test',
        };

        const resultado = calcularRCNLD(rcnObj, datos);

        // RCNLD bajo debe ser menor al RCN
        expect(resultado.rcnld.bajo).toBeLessThanOrEqual(rcn);
        // RCNLD bajo debe ser positivo (nunca negativo)
        expect(resultado.rcnld.bajo).toBeGreaterThan(0);
      });
    });

    it('Property 14b: RCNLD con deuda técnica > RCNLD bajo', () => {
      const rcn: CostoDeReposiciónNuevo = {
        total: 1000000,
        desglose: {
          desarrollo: 600000,
          infraestructura: 200000,
          testing: 150000,
          documentación: 50000,
        },
      };

      const datos: DatosDeObsolescencia = {
        tasaDeObsolescencia: 0.20,
        justificación: 'Test',
      };

      const deuda: AnálisisDeDeudaTécnica = {
        problemas: [],
        costo: 50000,
        días: 10,
      };

      const resultado = calcularRCNLD(rcn, datos, deuda);

      // Medio debe ser > bajo
      expect(resultado.rcnld.medio).toBeGreaterThan(resultado.rcnld.bajo);
      // Alto debe ser > medio
      expect(resultado.rcnld.alto).toBeGreaterThan(resultado.rcnld.medio);
      // Alto debe ser <= RCN original (en muchos casos)
      // Si no hay deuda técnica: rcnld.bajo = rcn * (1 - tasa)
      // Si hay deuda: rcnld.alto = rcn * (1 - tasa) + deuda
      expect(resultado.rcnld.alto).toBeLessThanOrEqual(
        rcn.total + deuda.costo
      );
    });
  });

  /**
   * Test 7: RCNLD consolidado por módulo
   */
  describe('T6.3.7: RCNLD consolidado por módulos', () => {
    it('debe calcular RCNLD consolidado para múltiples módulos', () => {
      const modulos = [
        {
          nombre: 'Frontend Next.js',
          rcn: {
            total: 500000,
            desglose: {
              desarrollo: 300000,
              infraestructura: 100000,
              testing: 75000,
              documentación: 25000,
            },
          },
          tipoDeModulo: 'frontend',
        },
        {
          nombre: 'Backend Express',
          rcn: {
            total: 600000,
            desglose: {
              desarrollo: 360000,
              infraestructura: 120000,
              testing: 90000,
              documentación: 30000,
            },
          },
          tipoDeModulo: 'backend',
        },
      ];

      const resultado = calcularRCNLDPorModulo(modulos);

      // Verificar consolidado
      expect(resultado.rcnldConsolidado.rcn.total).toBe(1100000);

      // Verificar que cada módulo tiene RCNLD calculado
      expect(resultado.rcnldPorModulo.length).toBe(2);
      expect(resultado.rcnldPorModulo[0].nombre).toBe('Frontend Next.js');
      expect(resultado.rcnldPorModulo[1].nombre).toBe('Backend Express');

      // Verificar que RCNLD consolidado es suma de módulos
      const sumBajo =
        resultado.rcnldPorModulo[0].rcnld.rcnld.bajo +
        resultado.rcnldPorModulo[1].rcnld.rcnld.bajo;
      expect(resultado.rcnldConsolidado.rcnld.bajo).toBe(sumBajo);
    });

    it('debe manejar módulos con deuda técnica', () => {
      const modulos = [
        {
          nombre: 'Module A',
          rcn: {
            total: 500000,
            desglose: {
              desarrollo: 300000,
              infraestructura: 100000,
              testing: 75000,
              documentación: 25000,
            },
          },
          tipoDeModulo: 'backend',
          deudaTécnica: {
            problemas: [],
            costo: 50000,
            días: 10,
          },
        },
      ];

      const resultado = calcularRCNLDPorModulo(modulos);

      expect(resultado.rcnldPorModulo[0].rcnld.costoDEDeudaTécnica).toBe(50000);
      expect(resultado.rcnldConsolidado.costoDEDeudaTécnica).toBe(50000);
    });
  });

  /**
   * Test 8: Edge cases
   */
  describe('T6.3.8: Edge cases', () => {
    it('debe manejar RCN muy pequeño', () => {
      const rcn: CostoDeReposiciónNuevo = {
        total: 100,
        desglose: {
          desarrollo: 60,
          infraestructura: 20,
          testing: 15,
          documentación: 5,
        },
      };

      const datos: DatosDeObsolescencia = {
        tasaDeObsolescencia: 0.20,
        justificación: 'Test',
      };

      const resultado = calcularRCNLD(rcn, datos);

      expect(resultado.montoDeObsolescencia).toBe(20);
      expect(resultado.rcnld.bajo).toBe(80);
    });

    it('debe manejar RCN muy grande', () => {
      const rcn: CostoDeReposiciónNuevo = {
        total: 100000000, // $100M
        desglose: {
          desarrollo: 60000000,
          infraestructura: 20000000,
          testing: 15000000,
          documentación: 5000000,
        },
      };

      const datos: DatosDeObsolescencia = {
        tasaDeObsolescencia: 0.20,
        justificación: 'Test',
      };

      const resultado = calcularRCNLD(rcn, datos);

      expect(resultado.montoDeObsolescencia).toBe(20000000);
      expect(resultado.rcnld.bajo).toBe(80000000);
    });

    it('debe lanzar error si RCN es negativo', () => {
      const rcn: CostoDeReposiciónNuevo = {
        total: -1000,
        desglose: {
          desarrollo: -600,
          infraestructura: -200,
          testing: -150,
          documentación: -50,
        },
      };

      const datos: DatosDeObsolescencia = {
        tasaDeObsolescencia: 0.20,
        justificación: 'Test',
      };

      expect(() => calcularRCNLD(rcn, datos)).toThrow();
    });

    it('debe lanzar error si datos de obsolescencia son null', () => {
      const rcn: CostoDeReposiciónNuevo = {
        total: 1000000,
        desglose: {
          desarrollo: 600000,
          infraestructura: 200000,
          testing: 150000,
          documentación: 50000,
        },
      };

      expect(() => calcularRCNLD(rcn, null as any)).toThrow();
    });
  });

  /**
   * Test 9: Verificación de conservatismo en RCNLD
   */
  describe('T6.3.9: Conservatismo RCNLD', () => {
    it('RCNLD bajo siempre es igual a RCN * (1 - tasa)', () => {
      const testCases = [
        { rcn: 1000000, tasa: 0.10 },
        { rcn: 500000, tasa: 0.25 },
        { rcn: 2500000, tasa: 0.30 },
      ];

      testCases.forEach(({ rcn, tasa }) => {
        const rcnObj: CostoDeReposiciónNuevo = {
          total: rcn,
          desglose: {
            desarrollo: rcn * 0.6,
            infraestructura: rcn * 0.2,
            testing: rcn * 0.15,
            documentación: rcn * 0.05,
          },
        };

        const datos: DatosDeObsolescencia = {
          tasaDeObsolescencia: tasa,
          justificación: 'Test',
        };

        const resultado = calcularRCNLD(rcnObj, datos);
        const expected = rcn * (1 - tasa);

        expect(resultado.rcnld.bajo).toBe(expected);
      });
    });
  });
});
