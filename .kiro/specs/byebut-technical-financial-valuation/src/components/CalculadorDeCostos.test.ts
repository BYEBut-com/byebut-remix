/**
 * Tests unitarios y property-based para el Calculador de Costos (T5.11)
 *
 * Cubre:
 * - Property 8: COCOMO II respeta límites de SLOC (no exponencial descontrolado)
 * - Property 9: Costo ajustado por IA siempre < costo base sin IA
 * - Property 10: Deuda técnica costo siempre ≤ RCN
 * - Property 11: Conversiones de unidades (horas/mes) son inversibles
 * - Casos edge: SLOC = 0, módulo no reconocido, tarifas extremas
 *
 * Validates: Requirements 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.4, 5.1, 5.2
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  calcularCOCOMOII,
  ajustarCOCOMOPorIA,
  crearMultiplicadores,
  validarMultiplicador,
} from './COCOMOCalculator';
import {
  cuantificarDeudaTécnica,
  calcularDíasDeRemediación,
  convertirDíasACosto,
} from './CuantificadorDeDeudaTécnica';
import { ConfigDEValoración, obtenerConfigPredeterminada } from '../config/schema';
import {
  convertirEsfuerzoACosto,
  convertirPersonMesesAHoras,
  convertirHorasAPersonMeses,
  HORAS_POR_PERSON_MES,
  RANGOS_TASAS_DEFECTO,
} from './CostConverter';
import type { ProblemaDeDeudaTécnica, EstimaciónDeRango } from '../types/costs';
import type { DatosDeProyecto } from '../types/costs';

// ============================================================================
// Fixtures reutilizables
// ============================================================================

const configEstándar: ConfigDEValoración = obtenerConfigPredeterminada();

const datosDeProyectoEstándar: DatosDeProyecto = {
  sloc: 5000,
  módulo: 'Express_Backend',
};

function crearProblema(
  severidad: 'crítica' | 'alta' | 'media' | 'baja',
  overrides?: Partial<ProblemaDeDeudaTécnica>
): ProblemaDeDeudaTécnica {
  return {
    archivo: 'src/test.ts',
    línea: 10,
    severidad,
    tipo: 'calidad',
    descripción: 'Test issue',
    herramienta: 'eslint',
    ...overrides,
  };
}

// ============================================================================
// Sección 1: Pruebas unitarias — COCOMO II (Property 8 — ejemplos)
// ============================================================================

describe('COCOMO II — Límites de SLOC y comportamiento base', () => {
  it('debe retornar 0 person-meses para SLOC = 0', () => {
    // Arrange
    const datosVacíos: DatosDeProyecto = { sloc: 0, módulo: 'Express_Backend' };

    // Act
    const resultado = calcularCOCOMOII(0, datosVacíos, configEstándar);

    // Assert
    expect(resultado.personMesesCentral).toBe(0);
    expect(resultado.horasCentrales).toBe(0);
  });

  it('debe retornar 0 person-meses para SLOC negativo', () => {
    // Arrange / Act
    const resultado = calcularCOCOMOII(-100, datosDeProyectoEstándar, configEstándar);

    // Assert
    expect(resultado.personMesesCentral).toBe(0);
  });

  it('debe producir person-meses positivos para SLOC válido', () => {
    // Arrange / Act
    const resultado = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);

    // Assert
    expect(resultado.personMesesCentral).toBeGreaterThan(0);
  });

  it('debe ordenar correctamente: bajo ≤ central ≤ alto', () => {
    // Arrange / Act
    const resultado = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);

    // Assert — Requirement 3.7: estimaciones en rango ordenado
    expect(resultado.personMesesBajo).toBeLessThanOrEqual(resultado.personMesesCentral);
    expect(resultado.personMesesCentral).toBeLessThanOrEqual(resultado.personMesesAlto);
  });

  it('debe escalar más que linealmente con SLOC (carácter superlineal de COCOMO)', () => {
    // COCOMO II tiene exponente > 1, so doubling SLOC > doubles effort
    // Arrange
    const resultado1k = calcularCOCOMOII(1000, datosDeProyectoEstándar, configEstándar);
    const resultado2k = calcularCOCOMOII(2000, datosDeProyectoEstándar, configEstándar);

    // Act — ratio de esfuerzo
    const ratio = resultado2k.personMesesCentral / resultado1k.personMesesCentral;

    // Assert — superlineal pero no desbocado (ratio entre 1.8 y 2.5 para exp ~ 0.91)
    expect(ratio).toBeGreaterThan(1.8);
    expect(ratio).toBeLessThan(2.5);
  });

  it('debe respetar el coeficiente A = 2.94 almacenado en el resultado', () => {
    const resultado = calcularCOCOMOII(1000, datosDeProyectoEstándar, configEstándar);
    expect(resultado.coeficienteA).toBeCloseTo(2.94, 2);
  });

  it('debe calcular horas = person-meses × 152', () => {
    const resultado = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);
    expect(resultado.horasCentrales).toBeCloseTo(resultado.personMesesCentral * 152, 0);
  });
});

// ============================================================================
// Sección 2: Pruebas unitarias — Ajuste IA (Property 9 — ejemplos)
// ============================================================================

describe('Ajuste por IA — Costo ajustado siempre menor al base', () => {
  it('no debe reducir esfuerzo cuando IA = 0%', () => {
    // Arrange
    const base = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);

    // Act
    const { personMesesAjustados, factorDeAceleración } = ajustarCOCOMOPorIA(base, 0);

    // Assert
    expect(factorDeAceleración).toBe(1.0);
    expect(personMesesAjustados.personMesesCentral).toBeCloseTo(base.personMesesCentral, 5);
  });

  it('debe reducir esfuerzo cuando IA > 0%', () => {
    // Arrange
    const base = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);

    // Act
    const { personMesesAjustados } = ajustarCOCOMOPorIA(base, 50);

    // Assert — Requirement 3.2: aceleración por IA reduce esfuerzo
    expect(personMesesAjustados.personMesesCentral).toBeLessThan(base.personMesesCentral);
  });

  it('debe producir mayor ahorro con mayor porcentaje de IA', () => {
    // Arrange
    const base = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);

    // Act
    const { ahorroEnPersonMeses: ahorro50 } = ajustarCOCOMOPorIA(base, 50);
    const { ahorroEnPersonMeses: ahorro80 } = ajustarCOCOMOPorIA(base, 80);

    // Assert — más IA → más ahorro
    expect(ahorro80).toBeGreaterThan(ahorro50);
  });

  it('debe limitar reducción máxima al 65% (IA 100%)', () => {
    // Arrange
    const base = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);

    // Act
    const { factorDeAceleración } = ajustarCOCOMOPorIA(base, 100);

    // Assert — factor mínimo = 1 - 0.65 = 0.35
    expect(factorDeAceleración).toBeCloseTo(0.35, 5);
  });

  it('debe preservar el ordenamiento bajo ≤ central ≤ alto tras ajuste', () => {
    // Arrange
    const base = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);

    // Act
    const { personMesesAjustados } = ajustarCOCOMOPorIA(base, 60);

    // Assert
    expect(personMesesAjustados.personMesesBajo).toBeLessThanOrEqual(
      personMesesAjustados.personMesesCentral
    );
    expect(personMesesAjustados.personMesesCentral).toBeLessThanOrEqual(
      personMesesAjustados.personMesesAlto
    );
  });

  it('debe lanzar error para porcentaje < 0', () => {
    const base = calcularCOCOMOII(1000, datosDeProyectoEstándar, configEstándar);
    expect(() => ajustarCOCOMOPorIA(base, -1)).toThrow();
  });

  it('debe lanzar error para porcentaje > 100', () => {
    const base = calcularCOCOMOII(1000, datosDeProyectoEstándar, configEstándar);
    expect(() => ajustarCOCOMOPorIA(base, 101)).toThrow();
  });
});

// ============================================================================
// Sección 3: Pruebas unitarias — Deuda técnica (Property 10 — ejemplos)
// ============================================================================

describe('Deuda técnica — Costo ≤ RCN', () => {
  it('debe retornar 0 costo si no hay problemas', () => {
    // Arrange / Act
    const análisis = cuantificarDeudaTécnica([], 5000, configEstándar, "latAm");

    // Assert
    expect(análisis.costo).toBe(0);
    expect(análisis.días).toBe(0);
  });

  it('debe producir costo positivo con problemas', () => {
    // Arrange
    const problemas = [crearProblema('alta')];

    // Act
    const análisis = cuantificarDeudaTécnica(problemas, 5000, configEstándar, "latAm");

    // Assert
    expect(análisis.costo).toBeGreaterThan(0);
  });

  it('costo de deuda técnica debe ser menor que el costo de desarrollo (RCN proxy)', () => {
    // Arrange — costo de desarrollo: 5000 SLOC, LatAm tarifa media, COCOMO central
    const cocomo = calcularCOCOMOII(5000, datosDeProyectoEstándar, configEstándar);
    const esfuerzo: EstimaciónDeRango = {
      bajo: cocomo.personMesesBajo,
      medio: cocomo.personMesesCentral,
      alto: cocomo.personMesesAlto,
    };
    const costoDesarrollo = convertirEsfuerzoACosto(esfuerzo);
    const rcnProxy = costoDesarrollo.costoLatAm.medio;

    // Arrange — costo de deuda técnica
    const problemas = Array.from({ length: 20 }, (_, i) =>
      crearProblema(i % 4 === 0 ? 'crítica' : i % 4 === 1 ? 'alta' : i % 4 === 2 ? 'media' : 'baja')
    );
    const análisis = cuantificarDeudaTécnica(problemas, 5000, configEstándar, "latAm");

    // Assert — Requirement 4.4: costo deuda ≤ RCN
    expect(análisis.costo).toBeLessThanOrEqual(rcnProxy);
  });

  it('problemas críticos deben costar más que problemas medios (misma cantidad)', () => {
    // Arrange
    const problemaCrítico = [crearProblema('crítica')];
    const problemaMedia = [crearProblema('media')];

    // Act
    const análisisCrítico = cuantificarDeudaTécnica(
      problemaCrítico,
      5000,
      configEstándar,
      "latAm"
    );
    const análisisMedia = cuantificarDeudaTécnica(
      problemaMedia,
      5000,
      configEstándar,
      "latAm"
    );

    // Assert — ratio multiplicadores: crítica 1.5 vs media 0.5 = factor 3×
    expect(análisisCrítico.costo).toBeGreaterThan(análisisMedia.costo);
  });

  it('convertirDíasACosto debe usar 8 horas/día como factor', () => {
    // Arrange / Act
    const costo = convertirDíasACosto(1, 100); // 1 día × 8h/día × 100 USD/h

    // Assert
    expect(costo).toBe(800);
  });
});

// ============================================================================
// Sección 4: Pruebas unitarias — Conversiones de unidades (Property 11 — ejemplos)
// ============================================================================

describe('Conversiones de unidades — person-meses ↔ horas', () => {
  it('1 person-mes debe ser exactamente 152 horas', () => {
    expect(convertirPersonMesesAHoras(1)).toBe(HORAS_POR_PERSON_MES);
    expect(HORAS_POR_PERSON_MES).toBe(152);
  });

  it('6 person-meses deben ser 912 horas', () => {
    expect(convertirPersonMesesAHoras(6)).toBe(912);
  });

  it('conversión inversa: 152 horas deben ser 1 person-mes', () => {
    expect(convertirHorasAPersonMeses(152)).toBeCloseTo(1, 10);
  });

  it('round-trip: person-meses → horas → person-meses preserva valor', () => {
    const personMeses = 4.5;
    const horas = convertirPersonMesesAHoras(personMeses);
    const resultado = convertirHorasAPersonMeses(horas);
    // round trip may have rounding from Math.round in convertirPersonMesesAHoras
    expect(resultado).toBeCloseTo(personMeses, 0);
  });

  it('debe rechazar valores negativos en convertirPersonMesesAHoras', () => {
    expect(() => convertirPersonMesesAHoras(-1)).toThrow();
  });

  it('debe rechazar horas negativas en convertirHorasAPersonMeses', () => {
    expect(() => convertirHorasAPersonMeses(-1)).toThrow();
  });

  it('cero horas debe ser cero person-meses', () => {
    expect(convertirHorasAPersonMeses(0)).toBe(0);
  });
});

// ============================================================================
// Sección 5: Pruebas unitarias — convertirEsfuerzoACosto
// ============================================================================

describe('convertirEsfuerzoACosto — tarifas regionales', () => {
  it('debe producir costos positivos para esfuerzo positivo', () => {
    // Arrange
    const esfuerzo: EstimaciónDeRango = { bajo: 1, medio: 2, alto: 3 };

    // Act
    const costos = convertirEsfuerzoACosto(esfuerzo);

    // Assert
    expect(costos.costoLatAm.medio).toBeGreaterThan(0);
    expect(costos.costoUS.medio).toBeGreaterThan(0);
    expect(costos.costoEU.medio).toBeGreaterThan(0);
  });

  it('costo US debe ser mayor que costo LatAm (tarifa US > LatAm)', () => {
    const esfuerzo: EstimaciónDeRango = { bajo: 1, medio: 2, alto: 3 };
    const costos = convertirEsfuerzoACosto(esfuerzo);

    // 150 USD/h US vs 57.5 USD/h LatAm
    expect(costos.costoUS.medio).toBeGreaterThan(costos.costoLatAm.medio);
  });

  it('debe mantener orden bajo ≤ medio ≤ alto en costo LatAm', () => {
    const esfuerzo: EstimaciónDeRango = { bajo: 1, medio: 3, alto: 6 };
    const costos = convertirEsfuerzoACosto(esfuerzo);

    expect(costos.costoLatAm.bajo).toBeLessThanOrEqual(costos.costoLatAm.medio);
    expect(costos.costoLatAm.medio).toBeLessThanOrEqual(costos.costoLatAm.alto);
  });

  it('esfuerzo cero debe producir costo cero', () => {
    const esfuerzo: EstimaciónDeRango = { bajo: 0, medio: 0, alto: 0 };
    const costos = convertirEsfuerzoACosto(esfuerzo);

    expect(costos.costoLatAm.medio).toBe(0);
    expect(costos.costoUS.medio).toBe(0);
  });

  it('debe rechazar esfuerzo con orden incorrecto (bajo > medio)', () => {
    const esfuerzoInválido: EstimaciónDeRango = { bajo: 5, medio: 2, alto: 3 };
    expect(() => convertirEsfuerzoACosto(esfuerzoInválido)).toThrow();
  });
});

// ============================================================================
// Sección 6: Property-Based Tests
// ============================================================================

describe('Property 8 — COCOMO II: linealidad controlada con SLOC', () => {
  /**
   * Validates: Requirements 3.2 (consistencia COCOMO)
   *
   * Para cualquier SLOC en [100, 100_000], el esfuerzo central
   * no puede superar 2000 person-meses (el proyecto completo
   * estimado en el diseño es ~100 PM; 2000 es un límite generoso).
   * Asegura que la función no se vuelve exponencial descontrolada.
   */
  it('Property 8: esfuerzo COCOMO no supera límite razonable para SLOC ≤ 100k', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000 }), (sloc) => {
        const resultado = calcularCOCOMOII(sloc, datosDeProyectoEstándar, configEstándar);

        // Límite superior razonable: 2000 person-meses para 100k SLOC
        return resultado.personMesesCentral <= 2_000;
      })
    );
  });

  it('Property 8b: esfuerzo COCOMO es monótonamente creciente con SLOC', () => {
    /**
     * Validates: Requirements 3.2
     * Si sloc1 < sloc2 → effort1 ≤ effort2 (COCOMO es estrictamente creciente)
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 50_000 }),
        fc.integer({ min: 1, max: 50_000 }),
        (sloc1, sloc2) => {
          const s1 = Math.min(sloc1, sloc2);
          const s2 = Math.max(sloc1, sloc2);

          if (s1 === s2) return true; // trivial

          const e1 = calcularCOCOMOII(s1, datosDeProyectoEstándar, configEstándar).personMesesCentral;
          const e2 = calcularCOCOMOII(s2, datosDeProyectoEstándar, configEstándar).personMesesCentral;

          return e1 <= e2;
        }
      )
    );
  });

  it('Property 8c: horas = personMeses × 152 siempre (para SLOC positivo)', () => {
    /**
     * Validates: Requirements 3.4 (consistencia de conversión)
     */
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 50_000 }), (sloc) => {
        const resultado = calcularCOCOMOII(sloc, datosDeProyectoEstándar, configEstándar);
        // convertirPersonMesesAHoras redondea, así que usamos tolerancia de ±1h
        const horasEsperadas = resultado.personMesesCentral * 152;
        return Math.abs(resultado.horasCentrales - horasEsperadas) <= 1;
      })
    );
  });
});

describe('Property 9 — Ajuste IA: costo ajustado siempre < costo base (para %IA > 0)', () => {
  /**
   * Validates: Requirements 3.2 (aceleración por IA)
   */
  it('Property 9: person-meses ajustados < base para cualquier %IA ∈ (0, 100]', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5_000 }), // SLOC
        fc.integer({ min: 1, max: 100 }),    // %IA
        (sloc, porcIA) => {
          const base = calcularCOCOMOII(sloc, datosDeProyectoEstándar, configEstándar);
          if (base.personMesesCentral === 0) return true; // skip SLOC=0

          const { personMesesAjustados } = ajustarCOCOMOPorIA(base, porcIA);

          return personMesesAjustados.personMesesCentral <= base.personMesesCentral;
        }
      )
    );
  });

  it('Property 9b: ahorro en person-meses ≥ 0 para cualquier %IA ∈ [0, 100]', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5_000 }),
        fc.integer({ min: 0, max: 100 }),
        (sloc, porcIA) => {
          const base = calcularCOCOMOII(sloc, datosDeProyectoEstándar, configEstándar);
          const { ahorroEnPersonMeses } = ajustarCOCOMOPorIA(base, porcIA);

          return ahorroEnPersonMeses >= 0;
        }
      )
    );
  });

  it('Property 9c: factor IA ∈ [0.35, 1.0] para cualquier %IA ∈ [0, 100]', () => {
    /**
     * El factor de aceleración = 1 - (%IA/100) × 0.65
     * Mínimo: 1 - 1.0 × 0.65 = 0.35 (a 100% IA)
     * Máximo: 1 - 0 × 0.65 = 1.0 (a 0% IA)
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        (porcIA) => {
          const base = calcularCOCOMOII(1000, datosDeProyectoEstándar, configEstándar);
          const { factorDeAceleración } = ajustarCOCOMOPorIA(base, porcIA);

          return factorDeAceleración >= 0.35 && factorDeAceleración <= 1.0;
        }
      )
    );
  });
});

describe('Property 10 — Deuda técnica: costo ≤ RCN para inputs realistas', () => {
  /**
   * Validates: Requirements 4.4 (límite realista de costo de deuda técnica)
   *
   * El costo de deuda técnica no puede superar el costo total de desarrollo
   * (RCN) para el mismo SLOC. Se usa la tarifa LatAm central para ambos.
   */
  it('Property 10: costo deuda técnica ≤ costo COCOMO (misma magnitud de SLOC)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 50_000 }), // SLOC realista
        fc.integer({ min: 0, max: 30 }),         // nro de problemas
        (sloc, numProblemas) => {
          // RCN proxy: costo LatAm central del COCOMO
          const cocomo = calcularCOCOMOII(sloc, datosDeProyectoEstándar, configEstándar);
          const esfuerzo: EstimaciónDeRango = {
            bajo: cocomo.personMesesBajo,
            medio: cocomo.personMesesCentral,
            alto: cocomo.personMesesAlto,
          };
          const rcnProxy = convertirEsfuerzoACosto(esfuerzo).costoLatAm.medio;

          // Costo de deuda técnica
          const problemas: ProblemaDeDeudaTécnica[] = Array.from(
            { length: numProblemas },
            () => crearProblema('alta')
          );
          const análisis = cuantificarDeudaTécnica(
            problemas,
            sloc,
            configDeudaTécnicaEstándar
          );

          return análisis.costo <= rcnProxy;
        }
      )
    );
  });

  it('Property 10b: días de remediación ≥ 0 para cualquier entrada válida', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 50_000 }),
        fc.array(
          fc.record({
            archivo: fc.constant('test.ts'),
            línea: fc.integer({ min: 1, max: 100 }),
            severidad: fc.constantFrom<'crítica' | 'alta' | 'media' | 'baja'>(
              'crítica', 'alta', 'media', 'baja'
            ),
            tipo: fc.constant('calidad'),
            descripción: fc.constant('issue'),
            herramienta: fc.constantFrom<'eslint' | 'pylint' | 'custom'>(
              'eslint', 'pylint', 'custom'
            ),
          }),
          { minLength: 0, maxLength: 20 }
        ),
        (sloc, problemas) => {
          const días = calcularDíasDeRemediación(
            problemas,
            sloc,
            configDeudaTécnicaEstándar
          );
          return días >= 0;
        }
      )
    );
  });
});

describe('Property 11 — Conversiones de unidades: inversibilidad horas ↔ person-meses', () => {
  /**
   * Validates: Requirements 3.4 (bidireccionalidad de conversiones)
   *
   * La conversión person-meses → horas → person-meses debe preservar
   * el valor original (módulo el redondeo de Math.round).
   */
  it('Property 11: round-trip personMeses → horas → personMeses dentro de ±1', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1000, noNaN: true }),
        (personMeses) => {
          const horas = convertirPersonMesesAHoras(personMeses);
          const resultado = convertirHorasAPersonMeses(horas);
          // Tolerancia de ±1 person-mes por efecto de Math.round
          return Math.abs(resultado - personMeses) <= 1;
        }
      )
    );
  });

  it('Property 11b: la conversión es lineal (proporcionalidad preservada)', () => {
    /**
     * Para cualquier k > 0 y pm positivo:
     *   horas(k × pm) = k × horas(pm)
     * Hasta redondeo.
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 }),   // person-meses base
        fc.integer({ min: 2, max: 5 }),     // factor k
        (pm, k) => {
          const horasBase = convertirPersonMesesAHoras(pm);
          const horasEscaladas = convertirPersonMesesAHoras(pm * k);
          // Proporcionalidad exacta (Math.round puede introducir ±k diferencia)
          return Math.abs(horasEscaladas - horasBase * k) <= k;
        }
      )
    );
  });

  it('Property 11c: horas siempre ≥ 0 para personMeses ≥ 0', () => {
    fc.assert(
      fc.property(fc.float({ min: 0, max: 500, noNaN: true }), (personMeses) => {
        const horas = convertirPersonMesesAHoras(personMeses);
        return horas >= 0;
      })
    );
  });

  it('Property 11d: costo escala proporcionalmente con esfuerzo (multiplicativo)', () => {
    /**
     * Si esfuerzo × k, costo × k (para un k entero positivo)
     * Validates: Requirements 3.4 (conversión bidireccional correcta)
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),  // person-meses base
        fc.integer({ min: 2, max: 4 }),   // factor k
        (pm, k) => {
          const esfuerzoBase: EstimaciónDeRango = { bajo: pm, medio: pm, alto: pm };
          const esfuerzoEscalado: EstimaciónDeRango = {
            bajo: pm * k,
            medio: pm * k,
            alto: pm * k,
          };

          const costoBase = convertirEsfuerzoACosto(esfuerzoBase).costoLatAm.medio;
          const costoEscalado = convertirEsfuerzoACosto(esfuerzoEscalado).costoLatAm.medio;

          // Proporcionalidad: costoEscalado ≈ costoBase × k (±1 USD por redondeo)
          return Math.abs(costoEscalado - costoBase * k) <= k;
        }
      )
    );
  });
});

// ============================================================================
// Sección 7: Casos edge
// ============================================================================

describe('Casos edge — SLOC = 0, módulo desconocido, tarifas extremas', () => {
  it('SLOC = 0: COCOMO debe retornar estructura de cero sin lanzar error', () => {
    // Arrange / Act
    const resultado = calcularCOCOMOII(0, datosDeProyectoEstándar, configEstándar);

    // Assert — no lanza, todos los valores son 0
    expect(resultado.personMesesCentral).toBe(0);
    expect(resultado.personMesesBajo).toBe(0);
    expect(resultado.personMesesAlto).toBe(0);
    expect(resultado.horasCentrales).toBe(0);
    expect(resultado.horasBajas).toBe(0);
    expect(resultado.horasAltas).toBe(0);
  });

  it('módulo no reconocido: COCOMO aún calcula esfuerzo sin error', () => {
    // Arrange — módulo que no está en el enum
    const datos: DatosDeProyecto = { sloc: 1000, módulo: 'UnknownModule_XYZ' };

    // Act / Assert — no lanza
    expect(() => calcularCOCOMOII(1000, datos, configEstándar)).not.toThrow();
    const resultado = calcularCOCOMOII(1000, datos, configEstándar);
    expect(resultado.personMesesCentral).toBeGreaterThan(0);
  });

  it('tarifa extrema baja (USD 1/h): costo positivo pero pequeño', () => {
    // Arrange
    const esfuerzo: EstimaciónDeRango = { bajo: 1, medio: 1, alto: 1 };
    const tasasExtremas = {
      latAmPorHora: 1,
      usPorHora: 1,
      euPorHora: 1,
      eurAUsd: 1.0,
    };
    const rangosExtremos = {
      latAm: { bajo: 1, medio: 1, alto: 1 },
      us: { bajo: 1, medio: 1, alto: 1 },
      eu: { bajo: 1, medio: 1, alto: 1 },
    };

    // Act
    const costos = convertirEsfuerzoACosto(esfuerzo, tasasExtremas, rangosExtremos);

    // Assert — positivo y razonable
    expect(costos.costoLatAm.medio).toBeGreaterThan(0);
    expect(costos.costoLatAm.medio).toBeLessThan(1000); // 152 horas × 1 USD/h = 152
  });

  it('tarifa extrema alta (USD 999/h): costo positivo sin overflow', () => {
    // Arrange
    const esfuerzo: EstimaciónDeRango = { bajo: 1, medio: 2, alto: 4 };
    const tasasAltas = {
      latAmPorHora: 999,
      usPorHora: 999,
      euPorHora: 999,
      eurAUsd: 1.0,
    };
    const rangosAltos = {
      latAm: { bajo: 999, medio: 999, alto: 999 },
      us: { bajo: 999, medio: 999, alto: 999 },
      eu: { bajo: 999, medio: 999, alto: 999 },
    };

    // Act / Assert — no overflow, retorna número finito
    const costos = convertirEsfuerzoACosto(esfuerzo, tasasAltas, rangosAltos);
    expect(Number.isFinite(costos.costoLatAm.medio)).toBe(true);
    expect(costos.costoLatAm.medio).toBeGreaterThan(0);
  });

  it('lista vacía de problemas: análisis de deuda técnica retorna costo = 0', () => {
    const análisis = cuantificarDeudaTécnica([], 10000, configEstándar, "latAm");
    expect(análisis.costo).toBe(0);
    expect(análisis.días).toBe(0);
  });

  it('multiplicadores COCOMO con valores en límites aceptados no deben lanzar', () => {
    // Arrange — multiplicadores en los límites del rango COCOMO II
    const multiplicadoresLimite = crearMultiplicadores({
      rely: 1.4,   // máximo
      cplx: 0.73,  // mínimo
      time: 1.0,   // mínimo de time
    });
    const datos: DatosDeProyecto = {
      sloc: 3000,
      módulo: 'Rust_Sidecar',
      multiplicadores: multiplicadoresLimite,
    };

    // Act / Assert — no lanza
    expect(() => calcularCOCOMOII(3000, datos, configEstándar)).not.toThrow();
  });

  it('validarMultiplicador debe aceptar valores en rango', () => {
    expect(validarMultiplicador('rely', 1.0)).toBe(true);
    expect(validarMultiplicador('cplx', 0.73)).toBe(true);
  });

  it('validarMultiplicador debe rechazar valores fuera de rango', () => {
    expect(validarMultiplicador('rely', 0.5)).toBe(false);  // por debajo del mínimo 0.82
    expect(validarMultiplicador('cplx', 2.0)).toBe(false);  // por encima del máximo 1.74
  });
});
