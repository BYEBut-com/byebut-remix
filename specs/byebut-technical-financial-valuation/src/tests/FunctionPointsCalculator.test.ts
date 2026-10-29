/**
 * Function Points Calculator - Unit and Property-Based Tests
 *
 * Tests for IFPUG Function Points calculation method.
 * Validates cost estimation methodology per Requirements 3.3, 3.5
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  calcularFunctionPoints,
  estimarFunctionPointsDesdeAnalisis,
  fpACosto,
  estimarFunctionPointsParaByeBut,
  validarConsistenciaFunctionPoints,
  convertirFunctionPointsAPersonHoras,
} from '../components/FunctionPointsCalculator';
import type { AnálisisDeFunctionPoints } from '../types/costs';

describe('FunctionPointsCalculator - Unit Tests', () => {
  describe('calcularFunctionPoints', () => {
    it('should calculate UFP with basic components', () => {
      const análisis: AnálisisDeFunctionPoints = {
        entradasExternas: { simple: 2, promedio: 3, compleja: 1 },
        salidasExternas: { simple: 1, promedio: 2, compleja: 0 },
        consultasExternas: { simple: 5, promedio: 2, compleja: 0 },
        archivosLógicosInternos: { simple: 1, promedio: 2, compleja: 0 },
        archivosDeInterfazExterna: { simple: 1, promedio: 1, compleja: 0 },
      };

      const resultado = calcularFunctionPoints(análisis);

      // Manual calculation:
      // EI: (2*3) + (3*4) + (1*6) = 6 + 12 + 6 = 24
      // EO: (1*4) + (2*5) + (0*7) = 4 + 10 + 0 = 14
      // EQ: (5*3) + (2*4) + (0*6) = 15 + 8 + 0 = 23
      // ILF: (1*7) + (2*10) + (0*15) = 7 + 20 + 0 = 27
      // EIF: (1*5) + (1*7) + (0*10) = 5 + 7 + 0 = 12
      // Total: 24 + 14 + 23 + 27 + 12 = 100 FP

      expect(resultado.fpSinAjustar).toBe(100);
      expect(resultado.aportePorComponente.entradasExternas).toBe(24);
      expect(resultado.aportePorComponente.salidasExternas).toBe(14);
      expect(resultado.aportePorComponente.consultasExternas).toBe(23);
      expect(resultado.aportePorComponente.archivosLógicosInternos).toBe(27);
      expect(resultado.aportePorComponente.archivosDeInterfazExterna).toBe(12);
    });

    it('should handle zero components gracefully', () => {
      const análisis: AnálisisDeFunctionPoints = {
        entradasExternas: { simple: 0, promedio: 0, compleja: 0 },
        salidasExternas: { simple: 0, promedio: 0, compleja: 0 },
        consultasExternas: { simple: 0, promedio: 0, compleja: 0 },
        archivosLógicosInternos: { simple: 0, promedio: 0, compleja: 0 },
        archivosDeInterfazExterna: { simple: 0, promedio: 0, compleja: 0 },
      };

      const resultado = calcularFunctionPoints(análisis);

      expect(resultado.fpSinAjustar).toBe(0);
      expect(resultado.horasImplementación.medio).toBe(0);
      expect(resultado.personMesesImplementación.medio).toBe(0);
    });

    it('should calculate effort ranges correctly', () => {
      const análisis: AnálisisDeFunctionPoints = {
        entradasExternas: { simple: 5, promedio: 0, compleja: 0 },
        salidasExternas: { simple: 0, promedio: 0, compleja: 0 },
        consultasExternas: { simple: 0, promedio: 0, compleja: 0 },
        archivosLógicosInternos: { simple: 0, promedio: 0, compleja: 0 },
        archivosDeInterfazExterna: { simple: 0, promedio: 0, compleja: 0 },
      };

      const resultado = calcularFunctionPoints(análisis);

      // 5 simple entries = 15 FP
      expect(resultado.fpSinAjustar).toBe(15);

      // Hours: low 6/fp, mid 9/fp, high 12/fp
      expect(resultado.horasImplementación.bajo).toBe(90);
      expect(resultado.horasImplementación.medio).toBe(135);
      expect(resultado.horasImplementación.alto).toBe(180);

      // Person-months at 152 hours/month
      expect(resultado.personMesesImplementación.bajo).toBeCloseTo(90 / 152, 1);
      expect(resultado.personMesesImplementación.medio).toBeCloseTo(135 / 152, 1);
      expect(resultado.personMesesImplementación.alto).toBeCloseTo(180 / 152, 1);
    });

    it('should throw error on null analysis', () => {
      expect(() => calcularFunctionPoints(null as any)).toThrow();
    });

    it('should provide detailed component breakdown', () => {
      const análisis: AnálisisDeFunctionPoints = {
        entradasExternas: { simple: 3, promedio: 4, compleja: 2 },
        salidasExternas: { simple: 1, promedio: 2, compleja: 1 },
        consultasExternas: { simple: 8, promedio: 3, compleja: 1 },
        archivosLógicosInternos: { simple: 2, promedio: 2, compleja: 1 },
        archivosDeInterfazExterna: { simple: 2, promedio: 2, compleja: 1 },
      };

      const resultado = calcularFunctionPoints(análisis);

      expect(resultado.análisisDetallado).toEqual(análisis);
      expect(resultado.pesosPorComponente).toBeDefined();
      expect(resultado.justificación).toContain('Function Points');
    });
  });

  describe('estimarFunctionPointsDesdeAnalisis', () => {
    it('should estimate FP from parsed codebase data', () => {
      const datos = {
        endpointsPost: 5,
        endpointsPut: 3,
        endpointsDelete: 2,
        endpointsGet: 20,
        tablasBaseDatos: 6,
        serviciosExternos: 3,
        pantallasInputComplejas: 4,
        reportesExportacion: 5,
      };

      const resultado = estimarFunctionPointsDesdeAnalisis(datos);

      expect(resultado.fpSinAjustar).toBeGreaterThan(0);
      expect(resultado.horasImplementación.medio).toBeGreaterThan(0);
      expect(resultado.personMesesImplementación.medio).toBeGreaterThan(0);
    });

    it('should handle zero endpoint counts', () => {
      const datos = {
        endpointsPost: 0,
        endpointsPut: 0,
        endpointsDelete: 0,
        endpointsGet: 0,
        tablasBaseDatos: 0,
        serviciosExternos: 0,
        pantallasInputComplejas: 0,
        reportesExportacion: 0,
      };

      const resultado = estimarFunctionPointsDesdeAnalisis(datos);

      expect(resultado.fpSinAjustar).toBe(0);
    });
  });

  describe('fpACosto', () => {
    it('should convert FP to regional costs', () => {
      const análisis: AnálisisDeFunctionPoints = {
        entradasExternas: { simple: 5, promedio: 0, compleja: 0 },
        salidasExternas: { simple: 0, promedio: 0, compleja: 0 },
        consultasExternas: { simple: 0, promedio: 0, compleja: 0 },
        archivosLógicosInternos: { simple: 0, promedio: 0, compleja: 0 },
        archivosDeInterfazExterna: { simple: 0, promedio: 0, compleja: 0 },
      };

      const fpEstimates = calcularFunctionPoints(análisis);
      const tasas = {
        latAmPorHora: 50,
        usPorHora: 150,
        euPorHora: 140,
      };

      const costos = fpACosto(fpEstimates, tasas);

      // 15 FP = 90-180 hours
      expect(costos.costoLatAm.bajo).toBe(90 * 50); // 4500
      expect(costos.costoUS.medio).toBe(135 * 150); // 20250
      expect(costos.costoEU.alto).toBe(180 * 140); // 25200
    });
  });

  describe('estimarFunctionPointsParaByeBut', () => {
    it('should generate reasonable estimates for ByeBut', () => {
      const resultado = estimarFunctionPointsParaByeBut();

      expect(resultado.fpSinAjustar).toBeGreaterThan(400);
      expect(resultado.fpSinAjustar).toBeLessThan(700);
      expect(resultado.personMesesImplementación.medio).toBeGreaterThan(0);
      expect(resultado.aportePorComponente.consultasExternas).toBeGreaterThan(
        resultado.aportePorComponente.entradasExternas
      );
    });
  });

  describe('validarConsistenciaFunctionPoints', () => {
    it('should accept typical SLOC/FP ratio (50-100)', () => {
      const { válido, advertencias } = validarConsistenciaFunctionPoints(100, 5000);

      expect(válido).toBe(true);
      expect(advertencias).toHaveLength(0);
    });

    it('should warn on very low SLOC/FP ratio', () => {
      const { válido, advertencias } = validarConsistenciaFunctionPoints(100, 1000);

      expect(válido).toBe(false);
      expect(advertencias.length).toBeGreaterThan(0);
      expect(advertencias[0]).toContain('muy bajo');
    });

    it('should warn on very high SLOC/FP ratio', () => {
      const { válido, advertencias } = validarConsistenciaFunctionPoints(10, 2000);

      expect(válido).toBe(false);
      expect(advertencias.length).toBeGreaterThan(0);
      expect(advertencias[0]).toContain('muy alto');
    });

    it('should reject zero FP', () => {
      const { válido, advertencias } = validarConsistenciaFunctionPoints(0, 1000);

      expect(válido).toBe(false);
      expect(advertencias[0]).toContain('debe ser > 0');
    });
  });

  describe('convertirFunctionPointsAPersonHoras - Task 5.5', () => {
    /**
     * Validates: Requirements 3.3, 3.5 (FP to person-horas conversion)
     */
    it('should convert Function Points to hours using standard rates', () => {
      const resultado = convertirFunctionPointsAPersonHoras(100);

      // 100 FP × 6-12 hours/FP
      expect(resultado.funcionesPuntos).toBe(100);
      expect(resultado.horasEstimadas.bajo).toBe(600); // 100 × 6
      expect(resultado.horasEstimadas.medio).toBe(900); // 100 × 9
      expect(resultado.horasEstimadas.alto).toBe(1200); // 100 × 12
    });

    it('should convert hours to person-months using 152 hours/month standard', () => {
      const resultado = convertirFunctionPointsAPersonHoras(100);

      // 600 horas / 152 horas/mes ≈ 3.95 person-meses
      expect(resultado.personMesesEstimados.bajo).toBeCloseTo(600 / 152, 1);
      expect(resultado.personMesesEstimados.medio).toBeCloseTo(900 / 152, 1);
      expect(resultado.personMesesEstimados.alto).toBeCloseTo(1200 / 152, 1);
    });

    it('should handle zero Function Points', () => {
      const resultado = convertirFunctionPointsAPersonHoras(0);

      expect(resultado.funcionesPuntos).toBe(0);
      expect(resultado.horasEstimadas.bajo).toBe(0);
      expect(resultado.horasEstimadas.medio).toBe(0);
      expect(resultado.horasEstimadas.alto).toBe(0);
      expect(resultado.personMesesEstimados.bajo).toBe(0);
      expect(resultado.personMesesEstimados.medio).toBe(0);
      expect(resultado.personMesesEstimados.alto).toBe(0);
    });

    it('should handle large Function Point values', () => {
      const resultado = convertirFunctionPointsAPersonHoras(10000);

      expect(resultado.horasEstimadas.bajo).toBe(60000);
      expect(resultado.horasEstimadas.medio).toBe(90000);
      expect(resultado.horasEstimadas.alto).toBe(120000);
    });

    it('should support custom conversion rates', () => {
      const tasasPersonalizadas = { bajo: 5, medio: 8, alto: 11 };
      const resultado = convertirFunctionPointsAPersonHoras(100, tasasPersonalizadas);

      expect(resultado.horasEstimadas.bajo).toBe(500);
      expect(resultado.horasEstimadas.medio).toBe(800);
      expect(resultado.horasEstimadas.alto).toBe(1100);
    });

    it('should reject negative Function Points', () => {
      expect(() => convertirFunctionPointsAPersonHoras(-10)).toThrow(
        'Function Points no puede ser negativo'
      );
    });

    it('should reject improperly ordered custom rates', () => {
      const tasasInválidas = { bajo: 12, medio: 9, alto: 6 }; // Reversed order
      expect(() => convertirFunctionPointsAPersonHoras(100, tasasInválidas)).toThrow(
        'Las tasas de horasPorFP deben estar en orden'
      );
    });

    it('should provide effort ranges that maintain order', () => {
      const resultado = convertirFunctionPointsAPersonHoras(500);

      expect(resultado.horasEstimadas.bajo).toBeLessThanOrEqual(resultado.horasEstimadas.medio);
      expect(resultado.horasEstimadas.medio).toBeLessThanOrEqual(resultado.horasEstimadas.alto);

      expect(resultado.personMesesEstimados.bajo).toBeLessThanOrEqual(
        resultado.personMesesEstimados.medio
      );
      expect(resultado.personMesesEstimados.medio).toBeLessThanOrEqual(
        resultado.personMesesEstimados.alto
      );
    });

    it('should provide justification details', () => {
      const resultado = convertirFunctionPointsAPersonHoras(100);

      expect(resultado.detalles.horasDeLaborPorMes).toBe(152);
      expect(resultado.detalles.justificación).toContain('100');
      expect(resultado.detalles.justificación).toContain('IFPUG');
      expect(resultado.detalles.justificación).toContain('152');
    });

    it('should apply custom rates to the calculation', () => {
      const tasas = { bajo: 4, medio: 7, alto: 10 };
      const resultado = convertirFunctionPointsAPersonHoras(200, tasas);

      expect(resultado.tasasAplicadas.horasPorFPBajo).toBe(4);
      expect(resultado.tasasAplicadas.horasPorFPMedio).toBe(7);
      expect(resultado.tasasAplicadas.horasPorFPAlto).toBe(10);
    });
  });
});

describe('FunctionPointsCalculator - Property-Based Tests', () => {
  /**
   * Property: UFP total equals sum of all components
   * **Validates: Requirements 3.3 (calculation correctness)**
   */
  it('should have UFP total equal to sum of components', () => {
    fc.assert(
      fc.property(
        fc.record({
          eiSimple: fc.nat(50),
          eiPromedio: fc.nat(50),
          eiCompleja: fc.nat(50),
          eoSimple: fc.nat(30),
          eoPromedio: fc.nat(30),
          eoCompleja: fc.nat(30),
          eqSimple: fc.nat(100),
          eqPromedio: fc.nat(100),
          eqCompleja: fc.nat(50),
          ilfSimple: fc.nat(20),
          ilfPromedio: fc.nat(20),
          ilfCompleja: fc.nat(10),
          eifSimple: fc.nat(10),
          eifPromedio: fc.nat(10),
          eifCompleja: fc.nat(10),
        }),
        (props) => {
          const análisis: AnálisisDeFunctionPoints = {
            entradasExternas: {
              simple: props.eiSimple,
              promedio: props.eiPromedio,
              compleja: props.eiCompleja,
            },
            salidasExternas: {
              simple: props.eoSimple,
              promedio: props.eoPromedio,
              compleja: props.eoCompleja,
            },
            consultasExternas: {
              simple: props.eqSimple,
              promedio: props.eqPromedio,
              compleja: props.eqCompleja,
            },
            archivosLógicosInternos: {
              simple: props.ilfSimple,
              promedio: props.ilfPromedio,
              compleja: props.ilfCompleja,
            },
            archivosDeInterfazExterna: {
              simple: props.eifSimple,
              promedio: props.eifPromedio,
              compleja: props.eifCompleja,
            },
          };

          const resultado = calcularFunctionPoints(análisis);

          // Calculate expected total manually
          const expectedTotal = (props.eiSimple * 3 +
            props.eiPromedio * 4 +
            props.eiCompleja * 6 +
            props.eoSimple * 4 +
            props.eoPromedio * 5 +
            props.eoCompleja * 7 +
            props.eqSimple * 3 +
            props.eqPromedio * 4 +
            props.eqCompleja * 6 +
            props.ilfSimple * 7 +
            props.ilfPromedio * 10 +
            props.ilfCompleja * 15 +
            props.eifSimple * 5 +
            props.eifPromedio * 7 +
            props.eifCompleja * 10) as number;

          expect(resultado.fpSinAjustar).toBe(expectedTotal);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Component aporte always >= 0 and sum equals total
   * **Validates: Requirements 3.3 (sum consistency)**
   */
  it('should have non-negative component contributions that sum to total', () => {
    fc.assert(
      fc.property(
        fc.record({
          eiSimple: fc.nat(20),
          eiPromedio: fc.nat(20),
          eiCompleja: fc.nat(20),
          eoSimple: fc.nat(15),
          eoPromedio: fc.nat(15),
          eoCompleja: fc.nat(15),
          eqSimple: fc.nat(50),
          eqPromedio: fc.nat(50),
          eqCompleja: fc.nat(30),
          ilfSimple: fc.nat(10),
          ilfPromedio: fc.nat(10),
          ilfCompleja: fc.nat(5),
          eifSimple: fc.nat(8),
          eifPromedio: fc.nat(8),
          eifCompleja: fc.nat(5),
        }),
        (props) => {
          const análisis: AnálisisDeFunctionPoints = {
            entradasExternas: {
              simple: props.eiSimple,
              promedio: props.eiPromedio,
              compleja: props.eiCompleja,
            },
            salidasExternas: {
              simple: props.eoSimple,
              promedio: props.eoPromedio,
              compleja: props.eoCompleja,
            },
            consultasExternas: {
              simple: props.eqSimple,
              promedio: props.eqPromedio,
              compleja: props.eqCompleja,
            },
            archivosLógicosInternos: {
              simple: props.ilfSimple,
              promedio: props.ilfPromedio,
              compleja: props.ilfCompleja,
            },
            archivosDeInterfazExterna: {
              simple: props.eifSimple,
              promedio: props.eifPromedio,
              compleja: props.eifCompleja,
            },
          };

          const resultado = calcularFunctionPoints(análisis);
          const aporte = resultado.aportePorComponente;

          // All components non-negative
          expect(aporte.entradasExternas).toBeGreaterThanOrEqual(0);
          expect(aporte.salidasExternas).toBeGreaterThanOrEqual(0);
          expect(aporte.consultasExternas).toBeGreaterThanOrEqual(0);
          expect(aporte.archivosLógicosInternos).toBeGreaterThanOrEqual(0);
          expect(aporte.archivosDeInterfazExterna).toBeGreaterThanOrEqual(0);

          // Sum equals total
          const suma =
            aporte.entradasExternas +
            aporte.salidasExternas +
            aporte.consultasExternas +
            aporte.archivosLógicosInternos +
            aporte.archivosDeInterfazExterna;

          expect(suma).toBe(resultado.fpSinAjustar);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Effort ranges maintain order low <= medium <= high
   * **Validates: Requirements 3.5 (effort consistency)**
   */
  it('should maintain effort range ordering: low <= medium <= high', () => {
    fc.assert(
      fc.property(
        fc.record({
          eiSimple: fc.nat(50),
          eiPromedio: fc.nat(50),
          eiCompleja: fc.nat(50),
          eoSimple: fc.nat(30),
          eoPromedio: fc.nat(30),
          eoCompleja: fc.nat(30),
          eqSimple: fc.nat(100),
          eqPromedio: fc.nat(100),
          eqCompleja: fc.nat(50),
          ilfSimple: fc.nat(20),
          ilfPromedio: fc.nat(20),
          ilfCompleja: fc.nat(10),
          eifSimple: fc.nat(10),
          eifPromedio: fc.nat(10),
          eifCompleja: fc.nat(10),
        }),
        (props) => {
          const análisis: AnálisisDeFunctionPoints = {
            entradasExternas: {
              simple: props.eiSimple,
              promedio: props.eiPromedio,
              compleja: props.eiCompleja,
            },
            salidasExternas: {
              simple: props.eoSimple,
              promedio: props.eoPromedio,
              compleja: props.eoCompleja,
            },
            consultasExternas: {
              simple: props.eqSimple,
              promedio: props.eqPromedio,
              compleja: props.eqCompleja,
            },
            archivosLógicosInternos: {
              simple: props.ilfSimple,
              promedio: props.ilfPromedio,
              compleja: props.ilfCompleja,
            },
            archivosDeInterfazExterna: {
              simple: props.eifSimple,
              promedio: props.eifPromedio,
              compleja: props.eifCompleja,
            },
          };

          const resultado = calcularFunctionPoints(análisis);

          expect(resultado.horasImplementación.bajo).toBeLessThanOrEqual(
            resultado.horasImplementación.medio
          );
          expect(resultado.horasImplementación.medio).toBeLessThanOrEqual(
            resultado.horasImplementación.alto
          );

          expect(resultado.personMesesImplementación.bajo).toBeLessThanOrEqual(
            resultado.personMesesImplementación.medio
          );
          expect(resultado.personMesesImplementación.medio).toBeLessThanOrEqual(
            resultado.personMesesImplementación.alto
          );
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Hours-to-person-months conversion is consistent (divide by 152)
   * **Validates: Requirements 3.5 (unit conversions)**
   */
  it('should correctly convert hours to person-months using 152 hours/month', () => {
    fc.assert(
      fc.property(
        fc.record({
          eiSimple: fc.nat(20),
          eiPromedio: fc.nat(20),
          eiCompleja: fc.nat(20),
          eoSimple: fc.nat(15),
          eoPromedio: fc.nat(15),
          eoCompleja: fc.nat(15),
        }),
        (props) => {
          const análisis: AnálisisDeFunctionPoints = {
            entradasExternas: {
              simple: props.eiSimple,
              promedio: props.eiPromedio,
              compleja: props.eiCompleja,
            },
            salidasExternas: {
              simple: props.eoSimple,
              promedio: props.eoPromedio,
              compleja: props.eoCompleja,
            },
            consultasExternas: { simple: 0, promedio: 0, compleja: 0 },
            archivosLógicosInternos: { simple: 0, promedio: 0, compleja: 0 },
            archivosDeInterfazExterna: { simple: 0, promedio: 0, compleja: 0 },
          };

          const resultado = calcularFunctionPoints(análisis);

          // Verify conversion: meses = horas / 152
          const mesosCalculadosDeBajo = resultado.horasImplementación.bajo / 152;
          const mesosCalculadosDeMedio = resultado.horasImplementación.medio / 152;
          const mesosCalculadosDeAlto = resultado.horasImplementación.alto / 152;

          expect(resultado.personMesesImplementación.bajo).toBeCloseTo(mesosCalculadosDeBajo, 5);
          expect(resultado.personMesesImplementación.medio).toBeCloseTo(mesosCalculadosDeMedio, 5);
          expect(resultado.personMesesImplementación.alto).toBeCloseTo(mesosCalculadosDeAlto, 5);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 3: Conversión bidireccional FP → horas → person-meses
   * **Validates: Requirements 3.5 (FP to person-horas conversion)**
   */
  it('should provide inverse conversion: hours to person-months', () => {
    fc.assert(
      fc.property(fc.nat({ min: 1, max: 500 }), (fp) => {
        const resultado = convertirFunctionPointsAPersonHoras(fp);

        // Verify: person-months = hours / 152
        expect(resultado.personMesesEstimados.bajo).toBeCloseTo(
          resultado.horasEstimadas.bajo / 152,
          5
        );
        expect(resultado.personMesesEstimados.medio).toBeCloseTo(
          resultado.horasEstimadas.medio / 152,
          5
        );
        expect(resultado.personMesesEstimados.alto).toBeCloseTo(
          resultado.horasEstimadas.alto / 152,
          5
        );
      }),
      { numRuns: 100 }
    );
  });

  /**
   * Property 5: Fórmula exacta (horas = FP × tasa) debe mantenerse
   * **Validates: Requirements 3.5 (FP conversion formula accuracy)**
   */
  it('should maintain exact formula: hours = FP × rate', () => {
    fc.assert(
      fc.property(fc.nat({ min: 1, max: 1000 }), (fp) => {
        const resultado = convertirFunctionPointsAPersonHoras(fp);

        // Verify formula exactness: Hours = FP × Rate
        expect(resultado.horasEstimadas.bajo).toBe(fp * resultado.tasasAplicadas.horasPorFPBajo);
        expect(resultado.horasEstimadas.medio).toBe(fp * resultado.tasasAplicadas.horasPorFPMedio);
        expect(resultado.horasEstimadas.alto).toBe(fp * resultado.tasasAplicadas.horasPorFPAlto);
      }),
      { numRuns: 100 }
    );
  });

  /**
   * Property 11: Sumatoria con múltiples conversiones debe preservarse
   * **Validates: Requirements 3.5 (conversion sum consistency)**
   */
  it('should preserve additive property: sum(FP_i) conversion = conversion(sum(FP_i))', () => {
    fc.assert(
      fc.property(
        fc.record({
          fp1: fc.nat({ min: 1, max: 200 }),
          fp2: fc.nat({ min: 1, max: 200 }),
          fp3: fc.nat({ min: 1, max: 200 }),
        }),
        (props) => {
          // Convert individually
          const r1 = convertirFunctionPointsAPersonHoras(props.fp1);
          const r2 = convertirFunctionPointsAPersonHoras(props.fp2);
          const r3 = convertirFunctionPointsAPersonHoras(props.fp3);

          // Convert sum
          const fpTotal = props.fp1 + props.fp2 + props.fp3;
          const resultadoTotal = convertirFunctionPointsAPersonHoras(fpTotal);

          // Assert: sum of individual hours = total hours
          const sumaHorasMedio =
            r1.horasEstimadas.medio + r2.horasEstimadas.medio + r3.horasEstimadas.medio;
          expect(sumaHorasMedio).toBe(resultadoTotal.horasEstimadas.medio);

          // Assert: sum of individual person-months ≈ total person-months
          const sumaPersonMesesMedio =
            r1.personMesesEstimados.medio +
            r2.personMesesEstimados.medio +
            r3.personMesesEstimados.medio;
          expect(sumaPersonMesesMedio).toBeCloseTo(resultadoTotal.personMesesEstimados.medio, 5);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 14: Rango debe mantenerse: bajo ≤ medio ≤ alto
   * **Validates: Requirements 3.5 (range ordering consistency)**
   */
  it('should maintain range ordering: bajo <= medio <= alto', () => {
    fc.assert(
      fc.property(fc.nat({ min: 1, max: 2000 }), (fp) => {
        const resultado = convertirFunctionPointsAPersonHoras(fp);

        // Horas ordering
        expect(resultado.horasEstimadas.bajo).toBeLessThanOrEqual(resultado.horasEstimadas.medio);
        expect(resultado.horasEstimadas.medio).toBeLessThanOrEqual(resultado.horasEstimadas.alto);

        // Person-meses ordering
        expect(resultado.personMesesEstimados.bajo).toBeLessThanOrEqual(
          resultado.personMesesEstimados.medio
        );
        expect(resultado.personMesesEstimados.medio).toBeLessThanOrEqual(
          resultado.personMesesEstimados.alto
        );
      }),
      { numRuns: 100 }
    );
  });
});
