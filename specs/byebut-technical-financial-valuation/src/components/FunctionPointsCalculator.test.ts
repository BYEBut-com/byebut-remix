/**
 * Unit tests for Function Points Calculator
 *
 * Tests cover:
 * - Basic conversion formulas
 * - Edge cases (zero, large values)
 * - Configuration validation
 * - Inverse conversion (round-trip)
 * - Helper functions
 */

import { describe, it, expect } from 'vitest';
import {
  convertirFunctionPointsAHoras,
  convertirPersonMesesAFunctionPoints,
  estimarFunctionPointsDesdeCaracteristicas,
  validarConversionDEFunctionPoints,
  ConfigDeFunctionPoints,
} from './FunctionPointsCalculator';

describe('FunctionPointsCalculator', () => {
  // Standard configuration from valuation_config.yaml
  const configEstándar: ConfigDeFunctionPoints = {
    horasPorFP: {
      bajo: 6,
      medio: 9,
      alto: 12,
    },
  };

  describe('convertirFunctionPointsAHoras', () => {
    it('debería convertir Function Points a horas correctamente', () => {
      const resultado = convertirFunctionPointsAHoras(100, configEstándar);

      expect(resultado.funcionesPuntos).toBe(100);
      expect(resultado.horasEstimadas.bajo).toBe(600); // 100 * 6
      expect(resultado.horasEstimadas.medio).toBe(900); // 100 * 9
      expect(resultado.horasEstimadas.alto).toBe(1200); // 100 * 12
    });

    it('debería calcular person-meses correctamente desde horas', () => {
      const resultado = convertirFunctionPointsAHoras(100, configEstándar);

      // 600 horas / 152 horas por mes ≈ 3.95 person-meses
      expect(resultado.personMesesEstimados.bajo).toBeCloseTo(600 / 152, 1);
      expect(resultado.personMesesEstimados.medio).toBeCloseTo(900 / 152, 1);
      expect(resultado.personMesesEstimados.alto).toBeCloseTo(1200 / 152, 1);
    });

    it('debería manejar zero Function Points', () => {
      const resultado = convertirFunctionPointsAHoras(0, configEstándar);

      expect(resultado.funcionesPuntos).toBe(0);
      expect(resultado.horasEstimadas.bajo).toBe(0);
      expect(resultado.horasEstimadas.medio).toBe(0);
      expect(resultado.horasEstimadas.alto).toBe(0);
      expect(resultado.personMesesEstimados.bajo).toBe(0);
      expect(resultado.personMesesEstimados.medio).toBe(0);
      expect(resultado.personMesesEstimados.alto).toBe(0);
    });

    it('debería manejar valores grandes de Function Points', () => {
      const resultado = convertirFunctionPointsAHoras(10000, configEstándar);

      expect(resultado.horasEstimadas.bajo).toBe(60000);
      expect(resultado.horasEstimadas.medio).toBe(90000);
      expect(resultado.horasEstimadas.alto).toBe(120000);
    });

    it('debería generar tasas en orden correcto', () => {
      const resultado = convertirFunctionPointsAHoras(100, configEstándar);

      expect(resultado.tasasAplicadas.horasPorFPBajo).toBeLessThanOrEqual(
        resultado.tasasAplicadas.horasPorFPMedio
      );
      expect(resultado.tasasAplicadas.horasPorFPMedio).toBeLessThanOrEqual(
        resultado.tasasAplicadas.horasPorFPAlto
      );
    });

    it('debería propagar información de configuración', () => {
      const resultado = convertirFunctionPointsAHoras(100, configEstándar);

      expect(resultado.detalles.horasDeLaborPorMes).toBe(152);
      expect(resultado.detalles.justificación).toContain('100');
      expect(resultado.detalles.justificación).toContain('IFPUG');
    });

    it('debería rechazar Function Points negativos', () => {
      expect(() => convertirFunctionPointsAHoras(-10, configEstándar)).toThrow(
        'Function Points no puede ser negativo'
      );
    });

    it('debería rechazar configuración inválida (tasas negativas)', () => {
      const configInválida: ConfigDeFunctionPoints = {
        horasPorFP: {
          bajo: -6,
          medio: 9,
          alto: 12,
        },
      };

      expect(() => convertirFunctionPointsAHoras(100, configInválida)).toThrow(
        'Las tasas de horasPorFP deben ser positivas'
      );
    });

    it('debería rechazar configuración con tasas sin orden correcto', () => {
      const configInválida: ConfigDeFunctionPoints = {
        horasPorFP: {
          bajo: 12,
          medio: 9,
          alto: 6, // alto < medio < bajo: incorrecto
        },
      };

      expect(() => convertirFunctionPointsAHoras(100, configInválida)).toThrow(
        'Las tasas de horasPorFP deben estar en orden'
      );
    });

    it('debería rechazar configuración null/undefined', () => {
      const configInválida = {
        horasPorFP: null,
      } as any;

      expect(() => convertirFunctionPointsAHoras(100, configInválida)).toThrow(
        'Configuración de horasPorFP inválida'
      );
    });
  });

  describe('convertirPersonMesesAFunctionPoints (inverse conversion)', () => {
    it('debería convertir person-meses de vuelta a Function Points', () => {
      // Si tenemos 900 person-horas (usando tasa media de 9 horas/FP), debería ser 100 FP
      const horasEstimadas = 900;
      const tasaMedia = 9;
      const personMesesEstimado = horasEstimadas / 152;

      const fpRecalculados = convertirPersonMesesAFunctionPoints(personMesesEstimado, tasaMedia);

      expect(fpRecalculados).toBeCloseTo(100, 1);
    });

    it('debería ser el inverso exacto de convertirFunctionPointsAHoras', () => {
      const fpOriginales = 200;
      const tasaMedia = configEstándar.horasPorFP.medio;

      // Forward: FP -> hours -> person-months
      const resultado = convertirFunctionPointsAHoras(fpOriginales, configEstándar);

      // Backward: person-months -> FP
      const fpRecalculados = convertirPersonMesesAFunctionPoints(
        resultado.personMesesEstimados.medio,
        tasaMedia
      );

      expect(fpRecalculados).toBeCloseTo(fpOriginales, 0);
    });

    it('debería manejar cero correctamente', () => {
      const resultado = convertirPersonMesesAFunctionPoints(0, 9);
      expect(resultado).toBe(0);
    });

    it('debería manejar tasa cero como cero', () => {
      const resultado = convertirPersonMesesAFunctionPoints(10, 0);
      expect(resultado).toBe(0);
    });

    it('debería manejar person-months negativo como cero', () => {
      const resultado = convertirPersonMesesAFunctionPoints(-5, 9);
      expect(resultado).toBe(0);
    });
  });

  describe('estimarFunctionPointsDesdeCaracteristicas', () => {
    it('debería estimar Function Points desde SLOC solo', () => {
      // 1000 SLOC / 50 = 20 FP (heurística base)
      const fp = estimarFunctionPointsDesdeCaracteristicas(1000, 0, 0);
      expect(fp).toBe(20);
    });

    it('debería añadir FP por endpoints', () => {
      // 1000 SLOC / 50 = 20 FP + 5 endpoints = 25 FP
      const fp = estimarFunctionPointsDesdeCaracteristicas(1000, 5, 0);
      expect(fp).toBe(25);
    });

    it('debería añadir FP por tablas de base de datos', () => {
      // 1000 SLOC / 50 = 20 FP + 3 tablas * 2 = 26 FP
      const fp = estimarFunctionPointsDesdeCaracteristicas(1000, 0, 3);
      expect(fp).toBe(26);
    });

    it('debería combinar todas las fuentes', () => {
      // 1000 SLOC / 50 = 20 FP
      // + 10 endpoints = 10 FP
      // + 5 tablas * 2 = 10 FP
      // Total = 40 FP
      const fp = estimarFunctionPointsDesdeCaracteristicas(1000, 10, 5);
      expect(fp).toBe(40);
    });

    it('debería manejar cero SLOC', () => {
      const fp = estimarFunctionPointsDesdeCaracteristicas(0, 5, 3);
      expect(fp).toBe(0);
    });

    it('debería manejar SLOC pequeño', () => {
      // 100 SLOC / 50 = 2 FP (redondeado)
      const fp = estimarFunctionPointsDesdeCaracteristicas(100, 0, 0);
      expect(fp).toBe(2);
    });

    it('debería redondear resultados correctamente', () => {
      // 123 SLOC / 50 = 2.46 FP (redondeado a 2)
      // + 1 endpoint = 3 FP
      const fp = estimarFunctionPointsDesdeCaracteristicas(123, 1, 0);
      expect(fp).toBe(3);
    });
  });

  describe('validarConversionDEFunctionPoints', () => {
    it('debería validar conversión correcta', () => {
      // 100 FP * 9 horas/FP = 900 horas (tasa media)
      const válida = validarConversionDEFunctionPoints(100, 900, 9);
      expect(válida).toBe(true);
    });

    it('debería validar conversión dentro de tolerancia (±10%)', () => {
      // 100 FP * 9 = 900 horas
      // 900 * 1.05 = 945 horas (5% más, dentro de 10%)
      const válida = validarConversionDEFunctionPoints(100, 945, 9);
      expect(válida).toBe(true);
    });

    it('debería rechazar conversión fuera de tolerancia', () => {
      // 100 FP * 9 = 900 horas esperado
      // 1100 horas es 12.2% diferencia (fuera de 10%)
      const válida = validarConversionDEFunctionPoints(100, 1100, 9);
      expect(válida).toBe(false);
    });

    it('debería manejar cero FP como válido', () => {
      const válida = validarConversionDEFunctionPoints(0, 0, 9);
      expect(válida).toBe(true);
    });

    it('debería rechazar cero horas con FP > 0', () => {
      const válida = validarConversionDEFunctionPoints(100, 0, 9);
      expect(válida).toBe(false);
    });
  });

  describe('Property-Based Tests', () => {
    it('P3: Conversión de FP a horas y luego a person-meses debe ser bidireccional', () => {
      // Arrange: múltiples valores de FP
      const fpValues = [1, 10, 50, 100, 500, 1000];

      for (const fp of fpValues) {
        // Act: convert FP -> horas -> person-meses
        const resultadoHoras = convertirFunctionPointsAHoras(fp, configEstándar);
        const tasaMedia = configEstándar.horasPorFP.medio;

        // Assert: inverso debe recuperar FP original
        const fpRecuperados = convertirPersonMesesAFunctionPoints(
          resultadoHoras.personMesesEstimados.medio,
          tasaMedia
        );

        expect(fpRecuperados).toBeCloseTo(fp, 0);
      }
    });

    it('P5: La relación (horas = FP × tasa) debe ser exacta', () => {
      // Arrange: múltiples valores de FP y tasas
      const testCases = [
        { fp: 100, tasa: 6, esperado: 600 },
        { fp: 100, tasa: 9, esperado: 900 },
        { fp: 100, tasa: 12, esperado: 1200 },
        { fp: 250, tasa: 9, esperado: 2250 },
        { fp: 50, tasa: 10, esperado: 500 },
      ];

      for (const testCase of testCases) {
        // Act
        const config: ConfigDeFunctionPoints = {
          horasPorFP: {
            bajo: testCase.tasa,
            medio: testCase.tasa,
            alto: testCase.tasa,
          },
        };
        const resultado = convertirFunctionPointsAHoras(testCase.fp, config);

        // Assert
        expect(resultado.horasEstimadas.medio).toBe(testCase.esperado);
      }
    });

    it('P11: La suma de componentes debe ser preservada en conversión', () => {
      // Arrange: dos módulos con sus FP
      const fp1 = 100;
      const fp2 = 150;
      const fpTotal = fp1 + fp2;

      // Act: calcular conversión por separado
      const resultado1 = convertirFunctionPointsAHoras(fp1, configEstándar);
      const resultado2 = convertirFunctionPointsAHoras(fp2, configEstándar);

      // Act: calcular conversión del total
      const resultadoTotal = convertirFunctionPointsAHoras(fpTotal, configEstándar);

      // Assert: suma de resultados individuales == resultado total
      expect(resultado1.horasEstimadas.medio + resultado2.horasEstimadas.medio).toBe(
        resultadoTotal.horasEstimadas.medio
      );
      expect(
        resultado1.personMesesEstimados.medio + resultado2.personMesesEstimados.medio
      ).toBeCloseTo(resultadoTotal.personMesesEstimados.medio, 5);
    });

    it('P14: person-meses bajo <= medio <= alto debe mantenerse', () => {
      const testCases = [1, 10, 50, 100, 500];

      for (const fp of testCases) {
        const resultado = convertirFunctionPointsAHoras(fp, configEstándar);

        expect(resultado.personMesesEstimados.bajo).toBeLessThanOrEqual(
          resultado.personMesesEstimados.medio
        );
        expect(resultado.personMesesEstimados.medio).toBeLessThanOrEqual(
          resultado.personMesesEstimados.alto
        );
      }
    });
  });
});
