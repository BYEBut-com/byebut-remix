/**
 * Tests para T6.6: Calculador de Berkus
 */

import { describe, it, expect } from 'vitest';
import { calcularBerkus, calcularBerkusConJustificaciones } from '../components/CalculadorDeBerkus';

describe('Calculador de Berkus', () => {
  describe('calcularBerkus - Tests básicos', () => {
    it('debe calcular correctamente con puntuaciones promedio', () => {
      const resultado = calcularBerkus({
        ideaSólida: 60,
        prototipo: 70,
        equipo: 75,
        relaciones: 65,
        lanzamiento: 50,
      });

      expect(resultado).toBeDefined();
      expect(resultado.total).toBeGreaterThan(0);
      expect(resultado.total).toBeLessThanOrEqual(2500000);
      expect(resultado.factores).toHaveLength(5);
    });

    it('debe calcular $0 cuando todas las puntuaciones son 0', () => {
      const resultado = calcularBerkus({
        ideaSólida: 0,
        prototipo: 0,
        equipo: 0,
        relaciones: 0,
        lanzamiento: 0,
      });

      expect(resultado.total).toBe(0);
    });

    it('debe calcular $2.5M cuando todas las puntuaciones son 100', () => {
      const resultado = calcularBerkus({
        ideaSólida: 100,
        prototipo: 100,
        equipo: 100,
        relaciones: 100,
        lanzamiento: 100,
      });

      expect(resultado.total).toBe(2500000);
    });
  });

  describe('calcularBerkus - Property-based tests', () => {
    it('Property 15.1: Total nunca excede $2.5M', () => {
      const combinaciones = [
        { ideaSólida: 100, prototipo: 100, equipo: 100, relaciones: 100, lanzamiento: 100 },
        { ideaSólida: 80, prototipo: 90, equipo: 85, relaciones: 95, lanzamiento: 75 },
        { ideaSólida: 50, prototipo: 50, equipo: 50, relaciones: 50, lanzamiento: 50 },
      ];

      combinaciones.forEach((combo) => {
        const resultado = calcularBerkus(combo);
        expect(resultado.total).toBeLessThanOrEqual(2500000);
      });
    });

    it('Property 15.2: Total >= 0 siempre', () => {
      const resultado = calcularBerkus({
        ideaSólida: 0,
        prototipo: 0,
        equipo: 0,
        relaciones: 0,
        lanzamiento: 0,
      });

      expect(resultado.total).toBeGreaterThanOrEqual(0);
    });

    it('Property 15.3: Suma de factores = total', () => {
      const resultado = calcularBerkus({
        ideaSólida: 60,
        prototipo: 70,
        equipo: 75,
        relaciones: 65,
        lanzamiento: 50,
      });

      const sumaFactores = resultado.factores.reduce((sum, f) => sum + f.peso, 0);
      expect(Math.abs(sumaFactores - resultado.total)).toBeLessThan(1);
    });
  });

  describe('calcularBerkus - Validación de entrada', () => {
    it('debe rechazar puntuación < 0', () => {
      expect(() => {
        calcularBerkus({
          ideaSólida: -10,
          prototipo: 50,
          equipo: 50,
          relaciones: 50,
          lanzamiento: 50,
        });
      }).toThrow('Puntuación inválida');
    });

    it('debe rechazar puntuación > 100', () => {
      expect(() => {
        calcularBerkus({
          ideaSólida: 150,
          prototipo: 50,
          equipo: 50,
          relaciones: 50,
          lanzamiento: 50,
        });
      }).toThrow('Puntuación inválida');
    });

    it('debe rechazar evaluación nula', () => {
      expect(() => {
        calcularBerkus(null as any);
      }).toThrow('Evaluación es requerida');
    });
  });

  describe('calcularBerkus - Interpretación de puntuaciones', () => {
    it('debe dar mayor valor a factor con 100 vs 0', () => {
      const resultadoAlto = calcularBerkus({
        ideaSólida: 100,
        prototipo: 0,
        equipo: 0,
        relaciones: 0,
        lanzamiento: 0,
      });

      const resultadoBajo = calcularBerkus({
        ideaSólida: 0,
        prototipo: 0,
        equipo: 0,
        relaciones: 0,
        lanzamiento: 0,
      });

      expect(resultadoAlto.total).toBeGreaterThan(resultadoBajo.total);
    });

    it('debe distribuir puntuación proporcionally', () => {
      const resultado = calcularBerkus({
        ideaSólida: 50,
        prototipo: 50,
        equipo: 50,
        relaciones: 50,
        lanzamiento: 50,
      });

      resultado.factores.forEach((f) => {
        expect(f.peso).toBe(250000);
      });
    });
  });

  describe('calcularBerkusConJustificaciones', () => {
    it('debe incluir justificaciones para cada factor', () => {
      const resultado = calcularBerkusConJustificaciones({
        ideaSólida: { puntuación: 80, justificación: 'Validado con 50 clientes piloto' },
        prototipo: { puntuación: 70, justificación: 'MVP funcional, falta UI polish' },
        equipo: { puntuación: 85, justificación: 'Co-founders con 10+ años en EdTech' },
        relaciones: { puntuación: 60, justificación: 'Piloto con 2 escuelas' },
        lanzamiento: { puntuación: 40, justificación: 'Lanzamiento planeado Q4 2026' },
      });

      expect(resultado.justificaciones).toHaveLength(5);
      expect(resultado.justificaciones[0].justificación).toContain('50 clientes');
    });
  });
});
