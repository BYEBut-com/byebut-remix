/**
 * Tests para T6.7: Calculador de Scorecard
 */

import { describe, it, expect } from 'vitest';
import { 
  calcularScorecard, 
  calcularScorecardPorRegión,
  calcularScorecardConJustificaciones,
  PESOS_SCORECARD,
  LINEAS_BASE_REGIONALES
} from '../components/CalculadorDeScorecard';

describe('Calculador de Scorecard', () => {
  describe('calcularScorecard - Tests básicos', () => {
    it('debe calcular correctamente con puntuaciones promedio (1.0)', () => {
      const resultado = calcularScorecard({
        equipo: 1.0,
        mercado: 1.0,
        tecnología: 1.0,
        producto: 1.0,
        necesidadDelMercado: 1.0,
        canalesDeVentas: 1.0,
        otros: 1.0,
      }, 3500000);

      expect(resultado.total).toBeCloseTo(3500000, -3);
      expect(resultado.ajuste).toBeCloseTo(0, 1);
    });

    it('debe calcular con puntuaciones excelentes (2.0)', () => {
      const resultado = calcularScorecard({
        equipo: 2.0,
        mercado: 2.0,
        tecnología: 2.0,
        producto: 2.0,
        necesidadDelMercado: 2.0,
        canalesDeVentas: 2.0,
        otros: 2.0,
      }, 3500000);

      expect(resultado.total).toBeCloseTo(7000000, -3);
      expect(resultado.ajuste).toBeCloseTo(100, 1);
    });

    it('debe calcular con puntuaciones bajas (0.5)', () => {
      const resultado = calcularScorecard({
        equipo: 0.5,
        mercado: 0.5,
        tecnología: 0.5,
        producto: 0.5,
        necesidadDelMercado: 0.5,
        canalesDeVentas: 0.5,
        otros: 0.5,
      }, 3500000);

      expect(resultado.total).toBeCloseTo(1750000, -3);
      expect(resultado.ajuste).toBeCloseTo(-50, 1);
    });
  });

  describe('calcularScorecard - Property-based tests', () => {
    it('Property 16.1: Ajuste está dentro de [-50%, 100%]', () => {
      const combinaciones = [
        { equipo: 0.5, mercado: 0.5, tecnología: 0.5, producto: 0.5, necesidadDelMercado: 0.5, canalesDeVentas: 0.5, otros: 0.5 },
        { equipo: 2.0, mercado: 2.0, tecnología: 2.0, producto: 2.0, necesidadDelMercado: 2.0, canalesDeVentas: 2.0, otros: 2.0 },
        { equipo: 1.0, mercado: 1.5, tecnología: 0.8, producto: 1.2, necesidadDelMercado: 1.1, canalesDeVentas: 0.9, otros: 1.3 },
      ];

      combinaciones.forEach((combo) => {
        const resultado = calcularScorecard(combo, 1000000);
        expect(resultado.ajuste).toBeGreaterThanOrEqual(-50);
        expect(resultado.ajuste).toBeLessThanOrEqual(100);
      });
    });

    it('Property 16.3: Suma de porcentajes de factores = 100%', () => {
      const resultado = calcularScorecard({
        equipo: 1.5,
        mercado: 1.2,
        tecnología: 0.8,
        producto: 1.1,
        necesidadDelMercado: 1.0,
        canalesDeVentas: 0.9,
        otros: 1.3,
      }, 3500000);

      const sumaPortcentajes = resultado.factores.reduce((sum, f) => sum + f.porcentaje, 0);
      expect(sumaPortcentajes).toBeCloseTo(100, 1);
    });
  });

  describe('calcularScorecard - Validación de entrada', () => {
    it('debe rechazar puntuación < 0.5', () => {
      expect(() => {
        calcularScorecard({
          equipo: 0.3,
          mercado: 1.0,
          tecnología: 1.0,
          producto: 1.0,
          necesidadDelMercado: 1.0,
          canalesDeVentas: 1.0,
          otros: 1.0,
        }, 1000000);
      }).toThrow('Puntuación inválida');
    });

    it('debe rechazar puntuación > 2.0', () => {
      expect(() => {
        calcularScorecard({
          equipo: 2.5,
          mercado: 1.0,
          tecnología: 1.0,
          producto: 1.0,
          necesidadDelMercado: 1.0,
          canalesDeVentas: 1.0,
          otros: 1.0,
        }, 1000000);
      }).toThrow('Puntuación inválida');
    });
  });

  describe('calcularScorecardPorRegión', () => {
    it('debe aplicar línea base de LatAm correctamente', () => {
      const resultado = calcularScorecardPorRegión({
        equipo: 1.0,
        mercado: 1.0,
        tecnología: 1.0,
        producto: 1.0,
        necesidadDelMercado: 1.0,
        canalesDeVentas: 1.0,
        otros: 1.0,
      }, 'latAm', 'medio');

      expect(resultado.baseline).toBe(LINEAS_BASE_REGIONALES.latAm.medio);
      expect(resultado.total).toBeCloseTo(3500000, -3);
    });

    it('debe aplicar línea base de US correctamente', () => {
      const resultado = calcularScorecardPorRegión({
        equipo: 1.0,
        mercado: 1.0,
        tecnología: 1.0,
        producto: 1.0,
        necesidadDelMercado: 1.0,
        canalesDeVentas: 1.0,
        otros: 1.0,
      }, 'us', 'medio');

      expect(resultado.baseline).toBe(LINEAS_BASE_REGIONALES.us.medio);
      expect(resultado.total).toBeCloseTo(7500000, -3);
    });
  });

  describe('Constantes de configuración', () => {
    it('PESOS_SCORECARD deben sumar 1.0', () => {
      const suma = Object.values(PESOS_SCORECARD).reduce((a, b) => a + b, 0);
      expect(suma).toBeCloseTo(1.0, 5);
    });

    it('Equipo debe tener mayor peso que Canales de Ventas', () => {
      expect(PESOS_SCORECARD.equipo).toBeGreaterThan(PESOS_SCORECARD.canalesDeVentas);
    });
  });
});
