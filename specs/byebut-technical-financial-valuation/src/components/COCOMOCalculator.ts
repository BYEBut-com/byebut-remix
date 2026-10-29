/**
 * COCOMO II Calculator - Implements effort estimation methodology
 *
 * UPDATED 2026-09-02: Eliminados hardcodes, ahora usa ConfigDEValoración
 */

import { EstimacionesDeCOCOMO, EsfuerzoMultiplicadores, DatosDeProyecto } from '../types/costs';
import { ConfigDEValoración } from '../config/schema';

/**
 * COCOMO II Constants
 */
const HORAS_POR_MES = 152; // Standard effort hours per month

/**
 * Default effort multipliers (moderate project)
 * Used as fallback when config doesn't provide multipliers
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
 * Where B = 0.91 + 0.01 × Σ(SF)
 *
 * **Validates: Requirements 3.1, 3.2**
 * **UPDATED 2026-09-02**: Now uses config instead of hardcoded values
 *
 * @param sloc Source Lines of Code
 * @param datosDeProyecto Project configuration data
 * @param config Complete configuration (includes COCOMO parameters)
 * @returns COCOMO effort estimates with ranges
 */
export function calcularCOCOMOII(
  sloc: number,
  datosDeProyecto: DatosDeProyecto,
  config: ConfigDEValoración
): EstimacionesDeCOCOMO {
  // Handle edge case: no code
  if (sloc <= 0) {
    return crearEstimacionesVacías(config);
  }

  // Use provided multipliers or defaults from config
  const multiplicadores =
    datosDeProyecto.multiplicadores || convertirDriversAMultiplicadores(config.cocomoDrivers!);

  // Calculate B exponent from Scale Factors (SF)
  // Formula: B = 0.91 + 0.01 × (PREC + FLEX + RESL + TEAM + PMAT)
  const scaleFactors = config.cocomoScaleFactors!;
  const sumaSF =
    scaleFactors.PREC +
    scaleFactors.FLEX +
    scaleFactors.RESL +
    scaleFactors.TEAM +
    scaleFactors.PMAT;
  const B = 0.91 + 0.01 * sumaSF;

  // Get A coefficient from config
  const A = config.parámetrosDECOCOMO!.a;

  // Calculate product of effort multipliers
  const productoDEMultiplicadores = calcularProductoDeMultiplicadores(multiplicadores);

  // Apply COCOMO formula: PM = A × (SLOC/1000)^B × ∏(EMi)
  const slocEnMiles = sloc / 1000;
  const exponencialTerm = Math.pow(slocEnMiles, B);
  const personMesesCentral = A * exponencialTerm * productoDEMultiplicadores;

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
    coeficienteA: A,
    exponenteB: B,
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
 * @param porcentajeAsistidoPorIA Percentage of code assisted by IA (0-100)
 * @returns Adjusted COCOMO estimates with IA factor applied
 */
export function ajustarCOCOMOPorIA(
  estimacionesBase: EstimacionesDeCOCOMO,
  porcentajeAsistidoPorIA: number
): {
  personMesesAjustados: EstimacionesDeCOCOMO;
  factorDeAceleración: number;
  ahorroEnPersonMeses: number;
  ahorroEnHoras: number;
  justificación: string;
} {
  // Validate input
  if (porcentajeAsistidoPorIA < 0 || porcentajeAsistidoPorIA > 100) {
    throw new Error('Porcentaje de código asistido por IA debe estar entre 0 y 100');
  }

  // No IA assistance case
  if (porcentajeAsistidoPorIA === 0) {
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
  const factorDeAceleración = 1 - (porcentajeAsistidoPorIA / 100) * 0.65;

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

  const ahorroEnPersonMeses =
    estimacionesBase.personMesesCentral - personMesesAjustados.personMesesCentral;
  const ahorroEnHoras = estimacionesBase.horasCentrales - personMesesAjustados.horasCentrales;

  const porcentajeAhorro = (
    (ahorroEnPersonMeses / estimacionesBase.personMesesCentral) *
    100
  ).toFixed(1);

  return {
    personMesesAjustados,
    factorDeAceleración,
    ahorroEnPersonMeses,
    ahorroEnHoras,
    justificación: `Con ${porcentajeAsistidoPorIA}% de código asistido por IA, se aplica factor ${factorDeAceleración.toFixed(2)}x, ahorrando ${porcentajeAhorro}% del esfuerzo estimado`,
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
 * Convert COCOMO drivers from config to EsfuerzoMultiplicadores type
 * (config has more fields, we map only the ones used in the formula)
 */
function convertirDriversAMultiplicadores(
  drivers: ConfigDEValoración['cocomoDrivers']
): EsfuerzoMultiplicadores {
  if (!drivers) {
    return MULTIPLICADORES_DEFECTO;
  }
  return {
    rely: drivers.RELY,
    data: drivers.DATA,
    cplx: drivers.CPLX,
    ruse: drivers.RUSE,
    docu: drivers.DOCU,
    time: drivers.TIME,
    stor: drivers.STOR,
    pvol: drivers.PVOL,
  };
}

/**
 * Create empty estimates for zero SLOC
 */
function crearEstimacionesVacías(config: ConfigDEValoración): EstimacionesDeCOCOMO {
  const A = config.parámetrosDECOCOMO!.a;
  const B = config.parámetrosDECOCOMO!.b;

  return {
    personMesesCentral: 0,
    personMesesBajo: 0,
    personMesesAlto: 0,
    horasCentrales: 0,
    horasBajas: 0,
    horasAltas: 0,
    fechaEntregaProbable: new Date(),
    coeficienteA: A,
    exponenteB: B,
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
export function crearMultiplicadores(
  override?: Partial<EsfuerzoMultiplicadores>
): EsfuerzoMultiplicadores {
  return {
    ...MULTIPLICADORES_DEFECTO,
    ...override,
  };
}

/**
 * Validate COCOMO effort multiplier is within acceptable range
 */
export function validarMultiplicador(
  nombre: keyof EsfuerzoMultiplicadores,
  valor: number
): boolean {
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
