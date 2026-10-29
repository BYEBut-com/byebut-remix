/**
 * RCN (Replacement Cost New) Calculator
 * Calculates the cost to rebuild the codebase from scratch
 */

import {
  EstimacionesDeCOCOMO,
  CostoDeReposiciónNuevo,
  EstimacionesDeCosto,
  EstimaciónDeRango,
  DatosDeRegion,
} from '../types/costs';

/**
 * Default regional rates (USD per hour)
 */
const TASAS_DEFECTO: DatosDeRegion = {
  latAmPorHora: 40,
  usPorHora: 120,
  euPorHora: 100,
  eurAUsd: 1.1,
};

/**
 * Calculate Replacement Cost New (RCN) methodology
 *
 * Converts person-months to hourly costs using regional rates
 *
 * **Validates: Requirements 3.2, 3.4, 3.6 (RCN bottom-up)**
 *
 * @param estimacionesCOCOMO COCOMO II effort estimates
 * @param datosDeRegion Regional rate configuration (optional, uses defaults)
 * @param slocTotal Total SLOC for the entire project
 * @param desglosePorMódulo Optional breakdown by module
 * @returns RCN with regional cost breakdowns
 */
export function calcularRCN(
  estimacionesCOCOMO: EstimacionesDeCOCOMO,
  datosDeRegion?: DatosDeRegion,
  slocTotal: number = 0,
  desglosePorMódulo?: Map<string, EstimacionesDeCOCOMO>
): CostoDeReposiciónNuevo {
  const tasas = datosDeRegion || TASAS_DEFECTO;

  // Convert effort to hours
  const horasCentrales = estimacionesCOCOMO.horasCentrales;
  const horasBajas = estimacionesCOCOMO.horasBajas;
  const horasAltas = estimacionesCOCOMO.horasAltas;

  // Calculate costs by region
  const costoLatAm = calcularCostosDeRango(
    horasBajas,
    horasCentrales,
    horasAltas,
    tasas.latAmPorHora
  );
  const costoUS = calcularCostosDeRango(horasBajas, horasCentrales, horasAltas, tasas.usPorHora);

  // Convert EUR to USD
  const costoEUEnUSD = calcularCostosDeRango(
    horasBajas,
    horasCentrales,
    horasAltas,
    tasas.euPorHora * tasas.eurAUsd
  );
  const costoEU: EstimaciónDeRango = {
    bajo: costoEUEnUSD.bajo / tasas.eurAUsd,
    medio: costoEUEnUSD.medio / tasas.eurAUsd,
    alto: costoEUEnUSD.alto / tasas.eurAUsd,
  };

  // Calculate module breakdown if provided
  const porMódulo = new Map<string, EstimacionesDeCosto>();
  if (desglosePorMódulo) {
    for (const [nombre, estim] of desglosePorMódulo) {
      const horasCentralesMod = estim.horasCentrales;
      const horasBajasMod = estim.horasBajas;
      const horasAltasMod = estim.horasAltas;

      porMódulo.set(nombre, {
        costoLatAm: calcularCostosDeRango(
          horasBajasMod,
          horasCentralesMod,
          horasAltasMod,
          tasas.latAmPorHora
        ),
        costoUS: calcularCostosDeRango(
          horasBajasMod,
          horasCentralesMod,
          horasAltasMod,
          tasas.usPorHora
        ),
        costoEU: {
          bajo: calcularCostoDeRango(horasBajasMod, tasas.euPorHora) / tasas.eurAUsd,
          medio: calcularCostoDeRango(horasCentralesMod, tasas.euPorHora) / tasas.eurAUsd,
          alto: calcularCostoDeRango(horasAltasMod, tasas.euPorHora) / tasas.eurAUsd,
        },
      });
    }
  }

  return {
    slocTotal,
    esfuerzoTotalMeses: {
      bajo: estimacionesCOCOMO.personMesesBajo,
      medio: estimacionesCOCOMO.personMesesCentral,
      alto: estimacionesCOCOMO.personMesesAlto,
    },
    costoLatAm,
    costoUS,
    costoEU,
    porMódulo,
    tasasUtilizadas: {
      latAm: tasas.latAmPorHora,
      us: tasas.usPorHora,
      eu: tasas.euPorHora,
    },
  };
}

/**
 * Calculate cost range for a given hourly rate
 */
function calcularCostosDeRango(
  horasBajas: number,
  horasCentrales: number,
  horasAltas: number,
  tarifaPorHora: number
): EstimaciónDeRango {
  return {
    bajo: Math.round(horasBajas * tarifaPorHora),
    medio: Math.round(horasCentrales * tarifaPorHora),
    alto: Math.round(horasAltas * tarifaPorHora),
  };
}

/**
 * Calculate single cost point
 */
function calcularCostoDeRango(horas: number, tarifaPorHora: number): number {
  return Math.round(horas * tarifaPorHora);
}

/**
 * Convert person-months to hours
 *
 * Standard: 152 hours per month of effort
 */
export function personMesesAHoras(personMeses: number): number {
  return personMeses * 152;
}

/**
 * Convert hours to person-months
 */
export function horasAPersonMeses(horas: number): number {
  return horas / 152;
}

/**
 * Calculate cost with regional multiplier
 * Some regions have standard multipliers applied to base rate
 */
export function calcularCostoConMultiplicador(
  horasBase: number,
  tarifaBase: number,
  multiplicadorRegional: number = 1.0
): number {
  return Math.round(horasBase * tarifaBase * multiplicadorRegional);
}

/**
 * Get regional rates with validation
 */
export function obtenerTasasRegionales(override?: Partial<DatosDeRegion>): DatosDeRegion {
  const tasas = { ...TASAS_DEFECTO, ...override };

  // Validate rates are positive
  if (
    tasas.latAmPorHora <= 0 ||
    tasas.usPorHora <= 0 ||
    tasas.euPorHora <= 0 ||
    tasas.eurAUsd <= 0
  ) {
    throw new Error('Todas las tasas deben ser positivas');
  }

  return tasas;
}

/**
 * Format cost as currency string
 */
export function formatearCosto(cantidad: number, moneda: string = 'USD'): string {
  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: moneda,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return formatter.format(cantidad);
}

/**
 * Calculate estimated project duration from RCN effort
 */
export function calcularDuraciónDelProyecto(personMeses: number, teamSize: number = 1): string {
  if (teamSize <= 0) throw new Error('Team size debe ser mayor que cero');

  const meses = personMeses / teamSize;
  const años = Math.floor(meses / 12);
  const mesesResto = Math.round(meses % 12);

  let duration = '';
  if (años > 0) {
    duration += `${años} year${años > 1 ? 's' : ''}`;
  }
  if (mesesResto > 0) {
    if (duration) duration += ' ';
    duration += `${mesesResto} month${mesesResto > 1 ? 's' : ''}`;
  }

  return duration || '< 1 month';
}
