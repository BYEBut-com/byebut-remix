/**
 * Cost Converter Component
 * Converts effort (person-months/hours) to costs using regional rates
 *
 * **Task 5.6: Implementar conversión de esfuerzo a costo**
 * Validates: Requirements 3.4, 3.6 (tariffs by region, cost conversion)
 */

import { EstimacionesDeCosto, EstimaciónDeRango, DatosDeRegion } from '../types/costs';

/**
 * Standard hours per person-month (effective working hours)
 * Reference: COCOMO II standard = 152 hours/month
 */
export const HORAS_POR_PERSON_MES = 152;

/**
 * Default regional hourly rates (USD)
 * - LatAm: $45-70/hour
 * - US: $120-180/hour
 * - EU: EUR 110-165/hour
 */
export const TASAS_REGIONALES_DEFECTO: DatosDeRegion = {
  latAmPorHora: 57.5, // midpoint: $45-70
  usPorHora: 150, // midpoint: $120-180
  euPorHora: 137.5, // midpoint: EUR 110-165
  eurAUsd: 1.1, // EUR to USD conversion rate
};

/**
 * Range of regional rates for uncertainty bands
 */
export interface RangosDeRatesRegionales {
  latAm: EstimaciónDeRango;
  us: EstimaciónDeRango;
  eu: EstimaciónDeRango;
}

export const RANGOS_TASAS_DEFECTO: RangosDeRatesRegionales = {
  latAm: { bajo: 45, medio: 57.5, alto: 70 },
  us: { bajo: 120, medio: 150, alto: 180 },
  eu: { bajo: 110, medio: 137.5, alto: 165 }, // in EUR
};

/**
 * Convert person-months effort to costs by region
 *
 * Formula:
 *   Hours = PersonMonths × HORAS_POR_PERSON_MES (152)
 *   Cost_Region = Hours × RegionalRate
 *
 * **Validates: Requirements 3.4, 3.6**
 *
 * @param esfuerzoEnMeses Range of effort in person-months (bajo, medio, alto)
 * @param datosDeRegion Optional regional rate configuration
 * @param rangosDeRates Optional uncertainty bands for rates
 * @returns Cost estimates by region
 * @throws Error if effort or rates are negative
 */
export function convertirEsfuerzoACosto(
  esfuerzoEnMeses: EstimaciónDeRango,
  datosDeRegion?: DatosDeRegion,
  rangosDeRates?: RangosDeRatesRegionales
): EstimacionesDeCosto {
  // Validate inputs
  validarEsfuerzo(esfuerzoEnMeses);

  // Use defaults or provided configuration
  const tasas = datosDeRegion || TASAS_REGIONALES_DEFECTO;
  const rangos = rangosDeRates || RANGOS_TASAS_DEFECTO;

  // Validate rates
  validarTasasRegionales(tasas);
  validarRangosDeTasas(rangos);

  // Convert person-months to hours
  const horasBajas = convertirPersonMesesAHoras(esfuerzoEnMeses.bajo);
  const horasMedio = convertirPersonMesesAHoras(esfuerzoEnMeses.medio);
  const horasAltas = convertirPersonMesesAHoras(esfuerzoEnMeses.alto);

  // Calculate costs for each region
  const costoLatAm = calcularCostosPorTasaRegional(
    horasBajas,
    horasMedio,
    horasAltas,
    rangos.latAm,
    tasas.latAmPorHora
  );

  const costoUS = calcularCostosPorTasaRegional(
    horasBajas,
    horasMedio,
    horasAltas,
    rangos.us,
    tasas.usPorHora
  );

  // EU rates need conversion from EUR to USD
  const costoEU = calcularCostosPorTasaRegionalEUR(
    horasBajas,
    horasMedio,
    horasAltas,
    rangos.eu,
    tasas.euPorHora
  );

  return {
    costoLatAm,
    costoUS,
    costoEU,
    tasasDeCambio: {
      eurAUsd: tasas.eurAUsd,
    },
  };
}

/**
 * Convert person-months to person-hours
 *
 * @param personMeses Number of person-months
 * @returns Number of hours (personMeses × 152)
 */
export function convertirPersonMesesAHoras(personMeses: number): number {
  if (personMeses < 0) {
    throw new Error(`Person-months debe ser no-negativo, recibido: ${personMeses}`);
  }
  return Math.round(personMeses * HORAS_POR_PERSON_MES);
}

/**
 * Convert hours back to person-months
 * Inverse operation for verification
 *
 * @param horas Number of hours
 * @returns Number of person-months (horas / 152)
 */
export function convertirHorasAPersonMeses(horas: number): number {
  if (horas < 0) {
    throw new Error(`Horas debe ser no-negativa, recibida: ${horas}`);
  }
  return horas / HORAS_POR_PERSON_MES;
}

/**
 * Calculate cost for a single hourly rate with uncertainty bands
 *
 * Produces low/mid/high costs based on:
 * - Effort range (low/mid/high hours)
 * - Rate range (low/mid/high hourly rate)
 *
 * @param horasBajas Lowest hour estimate
 * @param horasMedio Middle hour estimate
 * @param horasAltas Highest hour estimate
 * @param rangoTasas Range of hourly rates (bajo, medio, alto)
 * @param tasaDefecto Default hourly rate (usually median)
 * @returns Cost range
 */
function calcularCostosPorTasaRegional(
  horasBajas: number,
  horasMedio: number,
  horasAltas: number,
  rangoTasas: EstimaciónDeRango,
  tasaDefecto: number
): EstimaciónDeRango {
  // Pessimistic: low hours with low rate (minimum cost)
  const bajo = Math.round(horasBajas * rangoTasas.bajo);

  // Most likely: medium hours with medium rate
  const medio = Math.round(horasMedio * tasaDefecto);

  // Optimistic: high hours with high rate (maximum cost)
  // Note: we use high hours with low rate for conservativeness
  // But specification calls for high hours with high rate (worst case)
  const alto = Math.round(horasAltas * rangoTasas.alto);

  return { bajo, medio, alto };
}

/**
 * Calculate cost for EU rates (which need EUR to USD conversion)
 *
 * @param horasBajas Lowest hour estimate
 * @param horasMedio Middle hour estimate
 * @param horasAltas Highest hour estimate
 * @param rangoTasas Range of hourly rates in EUR
 * @param tasaDefectoEUR Default hourly rate in EUR
 * @returns Cost range in EUR (before conversion)
 */
function calcularCostosPorTasaRegionalEUR(
  horasBajas: number,
  horasMedio: number,
  horasAltas: number,
  rangoTasas: EstimaciónDeRango,
  tasaDefectoEUR: number
): EstimaciónDeRango {
  // Calculate in EUR, then convert back for display
  // (some systems may want EUR costs, others USD)
  const bajoEnEUR = horasBajas * rangoTasas.bajo;
  const medioEnEUR = horasMedio * tasaDefectoEUR;
  const altoEnEUR = horasAltas * rangoTasas.alto;

  // Return in EUR for transparency, but could be converted by caller
  return {
    bajo: Math.round(bajoEnEUR),
    medio: Math.round(medioEnEUR),
    alto: Math.round(altoEnEUR),
  };
}

/**
 * Calculate hourly rate from a cost estimate
 * Inverse operation: given cost and hours, derive the rate
 *
 * Useful for auditing or backing out assumptions
 *
 * @param costo Total cost
 * @param horas Total hours
 * @returns Derived hourly rate
 */
export function derivarTasaPorHora(costo: number, horas: number): number {
  if (horas === 0) {
    throw new Error('Horas no puede ser cero para derivar tasa');
  }
  if (costo < 0 || horas < 0) {
    throw new Error('Costo y horas debe ser no-negativos');
  }
  return costo / horas;
}

/**
 * Apply a regional multiplier to adjust base rates
 *
 * Some regions have cost-of-living adjustments or market premiums
 *
 * @param tasaBase Base hourly rate
 * @param multiplicadorRegional Adjustment multiplier (e.g., 0.8 for 20% discount, 1.2 for 20% premium)
 * @returns Adjusted rate
 */
export function aplicarMultiplicadorRegional(
  tasaBase: number,
  multiplicadorRegional: number = 1.0
): number {
  if (tasaBase < 0) {
    throw new Error(`Tasa base debe ser positiva, recibida: ${tasaBase}`);
  }
  if (multiplicadorRegional <= 0) {
    throw new Error(`Multiplicador debe ser positivo, recibido: ${multiplicadorRegional}`);
  }
  return Math.round(tasaBase * multiplicadorRegional);
}

/**
 * Get cost with confidence interval
 *
 * Returns a formatted string showing the cost range
 *
 * @param costo Cost range estimate
 * @param moneda Currency symbol (default: USD)
 * @returns Formatted string like "USD 100,000 - 150,000 (est. 125,000)"
 */
export function formatearCostoConIntervalo(
  costo: EstimaciónDeRango,
  moneda: string = 'USD'
): string {
  const formatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

  const bajo = formatter.format(costo.bajo);
  const alto = formatter.format(costo.alto);
  const medio = formatter.format(costo.medio);

  return `${moneda} ${bajo} - ${alto} (est. ${medio})`;
}

/**
 * Get cost as a single point estimate
 *
 * @param costo Cost range
 * @param estimadorUsar Which estimate to use: 'bajo', 'medio', or 'alto'
 * @returns Single cost value
 */
export function obtenerCostoDelRango(
  costo: EstimaciónDeRango,
  estimadorUsar: 'bajo' | 'medio' | 'alto' = 'medio'
): number {
  switch (estimadorUsar) {
    case 'bajo':
      return costo.bajo;
    case 'alto':
      return costo.alto;
    case 'medio':
    default:
      return costo.medio;
  }
}

/**
 * Compare costs between regions
 *
 * Shows which region is most/least expensive
 *
 * @param estimacionesDeCosto Cost estimates for all regions
 * @returns Object with regional comparisons
 */
export function compararCostosPorRegion(estimacionesDeCosto: EstimacionesDeCosto): {
  masBarata: { region: string; costo: number };
  masCara: { region: string; costo: number };
  diferenciaEnPorcentaje: number;
} {
  const costos = {
    latAm: estimacionesDeCosto.costoLatAm.medio,
    us: estimacionesDeCosto.costoUS.medio,
    eu: estimacionesDeCosto.costoEU.medio,
  };

  let masBarata = { region: 'latAm', costo: costos.latAm };
  let masCara = { region: 'latAm', costo: costos.latAm };

  for (const [region, costo] of Object.entries(costos)) {
    if (costo < masBarata.costo) {
      masBarata = { region, costo };
    }
    if (costo > masCara.costo) {
      masCara = { region, costo };
    }
  }

  const diferenciaEnPorcentaje = ((masCara.costo - masBarata.costo) / masBarata.costo) * 100;

  return { masBarata, masCara, diferenciaEnPorcentaje };
}

/**
 * Calculate total project cost across all regions
 *
 * @param estimacionesDeCosto Cost estimates
 * @param regiones Regions to include (default: all)
 * @returns Total cost (sum of regional medians)
 */
export function calcularCostoTotalDelProyecto(
  estimacionesDeCosto: EstimacionesDeCosto,
  regiones: ('latAm' | 'us' | 'eu')[] = ['latAm', 'us', 'eu']
): number {
  let total = 0;

  if (regiones.includes('latAm')) {
    total += estimacionesDeCosto.costoLatAm.medio;
  }
  if (regiones.includes('us')) {
    total += estimacionesDeCosto.costoUS.medio;
  }
  if (regiones.includes('eu')) {
    total += estimacionesDeCosto.costoEU.medio;
  }

  return Math.round(total);
}

/**
 * Validation helpers
 */

/**
 * Validate effort range
 */
function validarEsfuerzo(esfuerzo: EstimaciónDeRango): void {
  if (esfuerzo.bajo < 0 || esfuerzo.medio < 0 || esfuerzo.alto < 0) {
    throw new Error('El esfuerzo no puede ser negativo');
  }
  if (esfuerzo.bajo > esfuerzo.medio || esfuerzo.medio > esfuerzo.alto) {
    throw new Error(`Esfuerzo debe mantener ordenamiento: bajo ≤ medio ≤ alto`);
  }
}

/**
 * Validate regional rates
 */
function validarTasasRegionales(tasas: DatosDeRegion): void {
  if (
    tasas.latAmPorHora <= 0 ||
    tasas.usPorHora <= 0 ||
    tasas.euPorHora <= 0 ||
    tasas.eurAUsd <= 0
  ) {
    throw new Error('Todas las tasas regionales deben ser positivas');
  }
}

/**
 * Validate rate ranges
 */
function validarRangosDeTasas(rangos: RangosDeRatesRegionales): void {
  ['latAm', 'us', 'eu'].forEach((region) => {
    const rango = rangos[region as keyof RangosDeRatesRegionales];
    if (rango.bajo < 0 || rango.medio < 0 || rango.alto < 0) {
      throw new Error(`Tasas para ${region} no pueden ser negativas`);
    }
    if (rango.bajo > rango.medio || rango.medio > rango.alto) {
      throw new Error(`Tasas para ${region} debe mantener ordenamiento: bajo ≤ medio ≤ alto`);
    }
  });
}
