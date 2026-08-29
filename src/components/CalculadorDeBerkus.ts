/**
 * T6.6: Calculador de Valoración Berkus (Venture Capital)
 */

import { ValoraciónDEBerkus } from '../types/valuation';

const FACTORES_BERKUS = {
  ideaSólida: {
    nombre: 'Idea Sólida',
    descripción: 'Validación que la idea de negocio es viable, tiene mercado real',
    pesoBase: 500000,
  },
  prototipo: {
    nombre: 'Prototipo/MVP',
    descripción: 'Existencia de prototipo funcional o MVP que demuestra concepto',
    pesoBase: 500000,
  },
  equipo: {
    nombre: 'Equipo de Calidad',
    descripción: 'Equipo fundador con experiencia relevante y track record',
    pesoBase: 500000,
  },
  relaciones: {
    nombre: 'Relaciones Estratégicas',
    descripción: 'Partnerships, clientes piloto, canales de distribución validados',
    pesoBase: 500000,
  },
  lanzamiento: {
    nombre: 'Lanzamiento de Producto',
    descripción: 'Producto lanzado al mercado, primeros users/revenue',
    pesoBase: 500000,
  },
};

function validarPuntuación(puntuación: number): boolean {
  return puntuación >= 0 && puntuación <= 100;
}

function calcularValorDelFactor(
  puntuación: number,
  pesoBase: number
): number {
  if (!validarPuntuación(puntuación)) {
    throw new Error(
      `Puntuación inválida: ${puntuación}. Debe estar entre 0 y 100.`
    );
  }
  return pesoBase * (puntuación / 100);
}

export function calcularBerkus(evaluación: {
  ideaSólida: number;
  prototipo: number;
  equipo: number;
  relaciones: number;
  lanzamiento: number;
}): ValoraciónDEBerkus {
  if (!evaluación) {
    throw new Error('Evaluación es requerida');
  }

  const factorIdeaSólida = calcularValorDelFactor(
    evaluación.ideaSólida,
    FACTORES_BERKUS.ideaSólida.pesoBase
  );

  const factorPrototipo = calcularValorDelFactor(
    evaluación.prototipo,
    FACTORES_BERKUS.prototipo.pesoBase
  );

  const factorEquipo = calcularValorDelFactor(
    evaluación.equipo,
    FACTORES_BERKUS.equipo.pesoBase
  );

  const factorRelaciones = calcularValorDelFactor(
    evaluación.relaciones,
    FACTORES_BERKUS.relaciones.pesoBase
  );

  const factorLanzamiento = calcularValorDelFactor(
    evaluación.lanzamiento,
    FACTORES_BERKUS.lanzamiento.pesoBase
  );

  const total =
    factorIdeaSólida +
    factorPrototipo +
    factorEquipo +
    factorRelaciones +
    factorLanzamiento;

  const factores: Array<{
    nombre: string;
    puntuación: number;
    peso: number;
  }> = [
    {
      nombre: FACTORES_BERKUS.ideaSólida.nombre,
      puntuación: evaluación.ideaSólida,
      peso: factorIdeaSólida,
    },
    {
      nombre: FACTORES_BERKUS.prototipo.nombre,
      puntuación: evaluación.prototipo,
      peso: factorPrototipo,
    },
    {
      nombre: FACTORES_BERKUS.equipo.nombre,
      puntuación: evaluación.equipo,
      peso: factorEquipo,
    },
    {
      nombre: FACTORES_BERKUS.relaciones.nombre,
      puntuación: evaluación.relaciones,
      peso: factorRelaciones,
    },
    {
      nombre: FACTORES_BERKUS.lanzamiento.nombre,
      puntuación: evaluación.lanzamiento,
      peso: factorLanzamiento,
    },
  ];

  return {
    factores,
    puntaje: (evaluación.ideaSólida + evaluación.prototipo + evaluación.equipo + evaluación.relaciones + evaluación.lanzamiento) / 5,
    total,
  };
}

export function calcularBerkusConJustificaciones(evaluación: {
  ideaSólida: { puntuación: number; justificación: string };
  prototipo: { puntuación: number; justificación: string };
  equipo: { puntuación: number; justificación: string };
  relaciones: { puntuación: number; justificación: string };
  lanzamiento: { puntuación: number; justificación: string };
}): ValoraciónDEBerkus & {
  justificaciones: Array<{
    factor: string;
    puntuación: number;
    justificación: string;
    valorEnDólares: number;
  }>;
} {
  const puntuaciones = {
    ideaSólida: evaluación.ideaSólida.puntuación,
    prototipo: evaluación.prototipo.puntuación,
    equipo: evaluación.equipo.puntuación,
    relaciones: evaluación.relaciones.puntuación,
    lanzamiento: evaluación.lanzamiento.puntuación,
  };

  const berkusBase = calcularBerkus(puntuaciones);

  const justificaciones = [
    {
      factor: 'Idea Sólida',
      puntuación: evaluación.ideaSólida.puntuación,
      justificación: evaluación.ideaSólida.justificación,
      valorEnDólares: calcularValorDelFactor(
        evaluación.ideaSólida.puntuación,
        FACTORES_BERKUS.ideaSólida.pesoBase
      ),
    },
    {
      factor: 'Prototipo/MVP',
      puntuación: evaluación.prototipo.puntuación,
      justificación: evaluación.prototipo.justificación,
      valorEnDólares: calcularValorDelFactor(
        evaluación.prototipo.puntuación,
        FACTORES_BERKUS.prototipo.pesoBase
      ),
    },
    {
      factor: 'Equipo de Calidad',
      puntuación: evaluación.equipo.puntuación,
      justificación: evaluación.equipo.justificación,
      valorEnDólares: calcularValorDelFactor(
        evaluación.equipo.puntuación,
        FACTORES_BERKUS.equipo.pesoBase
      ),
    },
    {
      factor: 'Relaciones Estratégicas',
      puntuación: evaluación.relaciones.puntuación,
      justificación: evaluación.relaciones.justificación,
      valorEnDólares: calcularValorDelFactor(
        evaluación.relaciones.puntuación,
        FACTORES_BERKUS.relaciones.pesoBase
      ),
    },
    {
      factor: 'Lanzamiento de Producto',
      puntuación: evaluación.lanzamiento.puntuación,
      justificación: evaluación.lanzamiento.justificación,
      valorEnDólares: calcularValorDelFactor(
        evaluación.lanzamiento.puntuación,
        FACTORES_BERKUS.lanzamiento.pesoBase
      ),
    },
  ];

  return {
    ...berkusBase,
    justificaciones,
  };
}

export { FACTORES_BERKUS };
