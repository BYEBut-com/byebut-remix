/**
 * COCOMO II Calculator - Implements effort estimation methodology
 */

import {
  EstimacionesDeCOCOMO,
  EsfuerzoMultiplicadores,
  DatosDeProyecto,
} from '../types/costs';

/**
 * COCOMO II Constants
 */
const COCOMO_A = 2.94;
const COCOMO_B = 0.91;
const HORAS_POR_MES = 152; // Standard effort hours per month

/**
 * Default effort multipliers (moderate project)
 */
const MULTIPLICADORES_DEFECTO: EsfuerzoMultiplicadores = {
  rely: 1.0,
  data: 1.0,
  cplx: 1.0,
  ruse: 1.0,
  docu: 1.0,
  time: 1.0,
  stor: 1.0,
  pvol: 1.0,
};

/**
 * Calculate COCOMO II effort estimation
 *
 * Formula: PM = A × (SLOC/1000)^B × ∏(EMi)
 *
 * **Validates: Requirements 3.1, 3.2**
 *
 * @param sloc Source Lines of Code
 * @param datosDeProyecto Project configuration data
 * @returns COCOMO effort estimates with ranges
 */
export function calcularCOCOMOII(
  sloc: number,
  datosDeProyecto: DatosDeProyecto
): EstimacionesDeCOCOMO {
  // Handle edge case: no code
  if (sloc <= 0) {
    return crearEstimacionesVacías();
  }

  // Use provided multipliers or defaults
  const multiplicadores = datosDeProyecto.multiplicadores || MULTIPLICADORES_DEFECTO;

  // Calculate product of effort multipliers
  const productoDEMultiplicadores = calcularProductoDeMultiplicadores(multiplicadores);

  // Apply COCOMO formula: PM = A × (SLOC/1000)^B × ∏(EMi)
  const slocEnMiles = sloc / 1000;
  const exponencialTerm = Math.pow(slocEnMiles, COCOMO_B);
  const personMesesCentral = COCOMO_A * exponencialTerm * productoDEMultiplicadores;

  // Calculate ranges (low ±25%, high ±33%)
  const personMesesBajo = personMesesCentral * 0.75;
  const personMesesAlto = personMesesCentral * 1.33;

  // Convert to hours (152 hours per month)
  const horasCentrales = personMesesCentral * HORAS_POR_MES;
  const horasBajas = personMesesBajo * HORAS_POR_MES;
  const horasAltas = personMesesAlto * HORAS_POR_MES;

  // Calculate probable delivery date
  const semanasPorMes = 4.3;
  const semanas = personMesesCentral * semanasPorMes;
  const fechaEntregaProbable = new Date();
  fechaEntregaProbable.setDate(fechaEntregaProbable.getDate() + semanas * 7);

  return {
    personMesesCentral,
    personMesesBajo,
    personMesesAlto,
    horasCentrales,
    horasBajas,
    horasAltas,
    fechaEntregaProbable,
    coeficienteA: COCOMO_A,
    exponenteB: COCOMO_B,
    productoDEMultiplicadores,
    multiplicadores,
  };
}

/**
 * Adjust COCOMO estimates based on IA acceleration factor
 *
 * Factor formula: 1 - (%IA / 100) × 0.65
 * This gives maximum 65% effort reduction for 100% IA-assisted code
 *
 * **Validates: Requirements 3.2 (IA acceleration), 2.2 (attribution consistency)**
 *
 * @param estimacionesBase Base COCOMO estimates
 * @param porcentajeCodigoAsistidoPorIA Percentage of code assisted by IA (0-100)
 * @returns Adjusted COCOMO estimates with IA factor applied
 */
export function ajustarCOCOMOPorIA(
  estimacionesBase: EstimacionesDeCOCOMO,
  porcentajeCodigoAsistidoPorIA: number
): { personMesesAjustados: EstimacionesDeCOCOMO; factorDeAceleración: number; ahorroEnPersonMeses: number; ahorroEnHoras: number; justificación: string } {
  // Validate input
  if (porcentajeCodigoAsistidoPorIA < 0 || porcentajeCodigoAsistidoPorIA > 100) {
    throw new Error('Porcentaje de código asistido por IA debe estar entre 0 y 100');
  }

  // No IA assistance case
  if (porcentajeCodigoAsistidoPorIA === 0) {
    return {
      personMesesAjustados: estimacionesBase,
      factorDeAceleración: 1.0,
      ahorroEnPersonMeses: 0,
      ahorroEnHoras: 0,
      justificación: 'Sin código asistido por IA',
    };
  }

  // Calculate acceleration factor
  // Maximum 65% reduction for 100% IA code
  const factorDeAceleración = 1 - (porcentajeCodigoAsistidoPorIA / 100) * 0.65;

  // Apply factor to estimates
  const personMesesAjustados: EstimacionesDeCOCOMO = {
    personMesesCentral: estimacionesBase.personMesesCentral * factorDeAceleración,
    personMesesBajo: estimacionesBase.personMesesBajo * factorDeAceleración,
    personMesesAlto: estimacionesBase.personMesesAlto * factorDeAceleración,
    horasCentrales: estimacionesBase.horasCentrales * factorDeAceleración,
    horasBajas: estimacionesBase.horasBajas * factorDeAceleración,
    horasAltas: estimacionesBase.horasAltas * factorDeAceleración,
    fechaEntregaProbable: calcularNuevaFecha(
      estimacionesBase.fechaEntregaProbable,
      estimacionesBase.personMesesCentral * (1 - factorDeAceleración)
    ),
    coeficienteA: estimacionesBase.coeficienteA,
    exponenteB: estimacionesBase.exponenteB,
    productoDEMultiplicadores: estimacionesBase.productoDEMultiplicadores,
    multiplicadores: estimacionesBase.multiplicadores,
  };

  const ahorroEnPersonMeses = estimacionesBase.personMesesCentral - personMesesAjustados.personMesesCentral;
  const ahorroEnHoras = estimacionesBase.horasCentrales - personMesesAjustados.horasCentrales;

  const porcentajeAhorro = ((ahorroEnPersonMeses / estimacionesBase.personMesesCentral) * 100).toFixed(1);

  return {
    personMesesAjustados,
    factorDeAceleración,
    ahorroEnPersonMeses,
    ahorroEnHoras,
    justificación: `Con ${porcentajeCodigoAsistidoPorIA}% de código asistido por IA, se aplica factor ${factorDeAceleración.toFixed(2)}x, ahorrando ${porcentajeAhorro}% del esfuerzo estimado`,
  };
}

/**
 * Calculate product of effort multipliers
 */
function calcularProductoDeMultiplicadores(multiplicadores: EsfuerzoMultiplicadores): number {
  return (
    multiplicadores.rely *
    multiplicadores.data *
    multiplicadores.cplx *
    multiplicadores.ruse *
    multiplicadores.docu *
    multiplicadores.time *
    multiplicadores.stor *
    multiplicadores.pvol
  );
}

/**
 * Create empty estimates for zero SLOC
 */
function crearEstimacionesVacías(): EstimacionesDeCOCOMO {
  return {
    personMesesCentral: 0,
    personMesesBajo: 0,
    personMesesAlto: 0,
    horasCentrales: 0,
    horasBajas: 0,
    horasAltas: 0,
    fechaEntregaProbable: new Date(),
    coeficienteA: COCOMO_A,
    exponenteB: COCOMO_B,
    productoDEMultiplicadores: 1.0,
    multiplicadores: MULTIPLICADORES_DEFECTO,
  };
}

/**
 * Calculate new delivery date after applying time savings
 */
function calcularNuevaFecha(fechaOriginal: Date, mesasAhorrados: number): Date {
  const nuevaFecha = new Date(fechaOriginal);
  const semanasPorMes = 4.3;
  const díasAhorrados = mesasAhorrados * semanasPorMes * 7;
  nuevaFecha.setDate(nuevaFecha.getDate() - díasAhorrados);
  return nuevaFecha;
}

/**
 * Create COCOMO multipliers with custom values
 * All values are optional and default to 1.0 (moderate level)
 */
export function crearMultiplicadores(override?: Partial<EsfuerzoMultiplicadores>): EsfuerzoMultiplicadores {
  return {
    ...MULTIPLICADORES_DEFECTO,
    ...override,
  };
}

/**
 * Validate COCOMO effort multiplier is within acceptable range
 */
export function validarMultiplicador(nombre: keyof EsfuerzoMultiplicadores, valor: number): boolean {
  const rangos: Record<keyof EsfuerzoMultiplicadores, [number, number]> = {
    rely: [0.82, 1.4],
    data: [0.9, 1.28],
    cplx: [0.73, 1.74],
    ruse: [0.95, 1.24],
    docu: [0.81, 1.23],
    time: [1.0, 1.63],
    stor: [1.0, 1.05],
    pvol: [0.87, 1.3],
  };

  const [min, max] = rangos[nombre];
  return valor >= min && valor <= max;
}
