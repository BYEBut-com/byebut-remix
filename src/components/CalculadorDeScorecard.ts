/**
 * T6.7: Calculador de Valoración Scorecard (Venture Capital)
 * 
 * Implementa la metodología Scorecard para valoración de startups seed/A
 * Desarrollada por Bill Payne y adoptada por la comunidad VC
 * 
 * Estructura:
 * - Línea base regional (ej: USD 2-5M para SaaS seed en LatAm)
 * - Puntúa 7 factores con pesos específicos
 * - Ajusta la línea base según puntuaciones
 */

import { ValoraciónDeScorecard } from '../types/valuation';

/**
 * Factores que evalúa la metodología Scorecard
 */
export interface FactorScorecard {
  /** Nombre del factor */
  nombre: string;
  
  /** Descripción de lo que se evalúa */
  descripción: string;
  
  /** Puntuación relativa: 0.5 = bajo, 1.0 = promedio, 2.0 = excelente */
  puntuación: number;
  
  /** Peso del factor en el cálculo (suma de pesos = 1.0) */
  peso: number;
  
  /** Justificación de la puntuación */
  justificación: string;
}

/**
 * Pesos predeterminados para los 7 factores de Scorecard
 * Suma total: 1.0 (100%)
 */
const PESOS_SCORECARD = {
  equipo: 0.30,              // 30% - Más crítico: puede ejecutar
  mercado: 0.25,             // 25% - Tamaño y oportunidad
  tecnología: 0.15,          // 15% - Defensibilidad técnica
  producto: 0.10,            // 10% - Ajuste producto-mercado
  necesidadDelMercado: 0.10, // 10% - Validación de problema
  canalesDeVentas: 0.05,     // 5% - Go-to-market
  otros: 0.05,               // 5% - Factores diversos
};

/**
 * Líneas de base regionales para startups SaaS seed-stage
 * Fuente: VC markets LatAm, US, EU 2026
 */
const LINEAS_BASE_REGIONALES = {
  latAm: {
    bajo: 2000000,      // USD 2M
    medio: 3500000,     // USD 3.5M
    alto: 5000000,      // USD 5M
  },
  us: {
    bajo: 5000000,      // USD 5M
    medio: 7500000,     // USD 7.5M
    alto: 10000000,     // USD 10M
  },
  eu: {
    bajo: 3000000,      // EUR 3M
    medio: 5000000,     // EUR 5M
    alto: 8000000,      // EUR 8M
  },
};

/**
 * Valida que una puntuación Scorecard esté en rango válido
 * Rango: 0.5 a 2.0 (0.5x a 2.0x promedio)
 */
function validarPuntuaciónScorecard(puntuación: number): boolean {
  return puntuación >= 0.5 && puntuación <= 2.0;
}

/**
 * T6.7: Calcula la valoración Scorecard
 * 
 * Fórmula:
 *   Valoración = Línea Base × (1 + Σ(puntuación_i × peso_i - 1.0 × peso_i))
 *   Simplificado: Valoración = Línea Base × Σ(puntuación_i × peso_i)
 * 
 * @param evaluación - Puntuaciones de cada factor (0.5 a 2.0)
 * @param lineaBase - Valor de línea base en moneda local (USD, EUR, etc)
 * @returns Valoración Scorecard con desglose detallado
 */
export function calcularScorecard(evaluación: {
  equipo: number;
  mercado: number;
  tecnología: number;
  producto: number;
  necesidadDelMercado: number;
  canalesDeVentas: number;
  otros: number;
}, lineaBase: number): ValoraciónDeScorecard {
  // Validación de entrada
  if (!evaluación) {
    throw new Error('Evaluación es requerida');
  }

  if (lineaBase <= 0) {
    throw new Error('Línea base debe ser mayor a 0');
  }

  // Validar todas las puntuaciones
  const puntuaciones = Object.values(evaluación);
  puntuaciones.forEach((p) => {
    if (!validarPuntuaciónScorecard(p)) {
      throw new Error(
        `Puntuación inválida: ${p}. Debe estar entre 0.5 y 2.0.`
      );
    }
  });

  // Calcular puntaje ponderado total
  const puntajeEquipo = evaluación.equipo * PESOS_SCORECARD.equipo;
  const puntajeMercado = evaluación.mercado * PESOS_SCORECARD.mercado;
  const puntajeTecnología = evaluación.tecnología * PESOS_SCORECARD.tecnología;
  const puntajeProducto = evaluación.producto * PESOS_SCORECARD.producto;
  const puntajeNecesidad = evaluación.necesidadDelMercado * PESOS_SCORECARD.necesidadDelMercado;
  const puntajeCanales = evaluación.canalesDeVentas * PESOS_SCORECARD.canalesDeVentas;
  const puntajeOtros = evaluación.otros * PESOS_SCORECARD.otros;

  // Multiplicador total (suma de puntajes ponderados)
  const multiplicadorTotal = 
    puntajeEquipo +
    puntajeMercado +
    puntajeTecnología +
    puntajeProducto +
    puntajeNecesidad +
    puntajeCanales +
    puntajeOtros;

  // Valoración final
  const total = lineaBase * multiplicadorTotal;

  // Ajuste en porcentaje
  const ajuste = (multiplicadorTotal - 1.0) * 100;

  // Construir array de factores para reporte
  const factores: Array<{
    nombre: string;
    porcentaje: number;
  }> = [
    {
      nombre: 'Equipo',
      porcentaje: (puntajeEquipo / multiplicadorTotal) * 100,
    },
    {
      nombre: 'Mercado',
      porcentaje: (puntajeMercado / multiplicadorTotal) * 100,
    },
    {
      nombre: 'Tecnología',
      porcentaje: (puntajeTecnología / multiplicadorTotal) * 100,
    },
    {
      nombre: 'Producto',
      porcentaje: (puntajeProducto / multiplicadorTotal) * 100,
    },
    {
      nombre: 'Necesidad del Mercado',
      porcentaje: (puntajeNecesidad / multiplicadorTotal) * 100,
    },
    {
      nombre: 'Canales de Ventas',
      porcentaje: (puntajeCanales / multiplicadorTotal) * 100,
    },
    {
      nombre: 'Otros',
      porcentaje: (puntajeOtros / multiplicadorTotal) * 100,
    },
  ];

  return {
    baseline: lineaBase,
    factores,
    ajuste,
    total,
  };
}

/**
 * Calcula Scorecard con puntuaciones preestablecidas por región
 * Utiliza línea base regional
 */
export function calcularScorecardPorRegión(
  evaluación: {
    equipo: number;
    mercado: number;
    tecnología: number;
    producto: number;
    necesidadDelMercado: number;
    canalesDeVentas: number;
    otros: number;
  },
  región: 'latAm' | 'us' | 'eu' = 'latAm',
  nivelLineaBase: 'bajo' | 'medio' | 'alto' = 'medio'
): ValoraciónDeScorecard {
  const lineaBase = LINEAS_BASE_REGIONALES[región][nivelLineaBase];
  return calcularScorecard(evaluación, lineaBase);
}

/**
 * Calcula Scorecard con justificaciones textuales para cada factor
 */
export function calcularScorecardConJustificaciones(
  evaluación: {
    equipo: { puntuación: number; justificación: string };
    mercado: { puntuación: number; justificación: string };
    tecnología: { puntuación: number; justificación: string };
    producto: { puntuación: number; justificación: string };
    necesidadDelMercado: { puntuación: number; justificación: string };
    canalesDeVentas: { puntuación: number; justificación: string };
    otros: { puntuación: number; justificación: string };
  },
  lineaBase: number
): ValoraciónDeScorecard & {
  justificaciones: Array<{
    factor: string;
    puntuación: number;
    justificación: string;
    peso: number;
    contribución: number;
  }>;
} {
  // Extraer puntuaciones
  const puntuaciones = {
    equipo: evaluación.equipo.puntuación,
    mercado: evaluación.mercado.puntuación,
    tecnología: evaluación.tecnología.puntuación,
    producto: evaluación.producto.puntuación,
    necesidadDelMercado: evaluación.necesidadDelMercado.puntuación,
    canalesDeVentas: evaluación.canalesDeVentas.puntuación,
    otros: evaluación.otros.puntuación,
  };

  // Calcular Scorecard base
  const scorecardBase = calcularScorecard(puntuaciones, lineaBase);

  // Calcular multiplicadores para cada factor
  const multiplicadores = {
    equipo: puntuaciones.equipo * PESOS_SCORECARD.equipo,
    mercado: puntuaciones.mercado * PESOS_SCORECARD.mercado,
    tecnología: puntuaciones.tecnología * PESOS_SCORECARD.tecnología,
    producto: puntuaciones.producto * PESOS_SCORECARD.producto,
    necesidadDelMercado: puntuaciones.necesidadDelMercado * PESOS_SCORECARD.necesidadDelMercado,
    canalesDeVentas: puntuaciones.canalesDeVentas * PESOS_SCORECARD.canalesDeVentas,
    otros: puntuaciones.otros * PESOS_SCORECARD.otros,
  };

  const totalMultiplicador = Object.values(multiplicadores).reduce((a, b) => a + b, 0);

  // Construir justificaciones
  const justificaciones = [
    {
      factor: 'Equipo',
      puntuación: puntuaciones.equipo,
      justificación: evaluación.equipo.justificación,
      peso: PESOS_SCORECARD.equipo,
      contribución: (multiplicadores.equipo / totalMultiplicador) * 100,
    },
    {
      factor: 'Mercado',
      puntuación: puntuaciones.mercado,
      justificación: evaluación.mercado.justificación,
      peso: PESOS_SCORECARD.mercado,
      contribución: (multiplicadores.mercado / totalMultiplicador) * 100,
    },
    {
      factor: 'Tecnología',
      puntuación: puntuaciones.tecnología,
      justificación: evaluación.tecnología.justificación,
      peso: PESOS_SCORECARD.tecnología,
      contribución: (multiplicadores.tecnología / totalMultiplicador) * 100,
    },
    {
      factor: 'Producto',
      puntuación: puntuaciones.producto,
      justificación: evaluación.producto.justificación,
      peso: PESOS_SCORECARD.producto,
      contribución: (multiplicadores.producto / totalMultiplicador) * 100,
    },
    {
      factor: 'Necesidad del Mercado',
      puntuación: puntuaciones.necesidadDelMercado,
      justificación: evaluación.necesidadDelMercado.justificación,
      peso: PESOS_SCORECARD.necesidadDelMercado,
      contribución: (multiplicadores.necesidadDelMercado / totalMultiplicador) * 100,
    },
    {
      factor: 'Canales de Ventas',
      puntuación: puntuaciones.canalesDeVentas,
      justificación: evaluación.canalesDeVentas.justificación,
      peso: PESOS_SCORECARD.canalesDeVentas,
      contribución: (multiplicadores.canalesDeVentas / totalMultiplicador) * 100,
    },
    {
      factor: 'Otros',
      puntuación: puntuaciones.otros,
      justificación: evaluación.otros.justificación,
      peso: PESOS_SCORECARD.otros,
      contribución: (multiplicadores.otros / totalMultiplicador) * 100,
    },
  ];

  return {
    ...scorecardBase,
    justificaciones,
  };
}

export { PESOS_SCORECARD, LINEAS_BASE_REGIONALES };
