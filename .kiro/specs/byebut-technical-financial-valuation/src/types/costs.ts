/**
 * Type definitions for cost estimation and COCOMO analysis
 */

/**
 * COCOMO II effort estimation results
 */
export interface EstimacionesDeCOCOMO {
  /** Central estimate in person-months */
  personMesesCentral: number;

  /** Low estimate in person-months (PM * 0.75) */
  personMesesBajo: number;

  /** High estimate in person-months (PM * 1.33) */
  personMesesAlto: number;

  /** Central effort in hours (PM * 152) */
  horasCentrales: number;

  /** Low effort in hours */
  horasBajas: number;

  /** High effort in hours */
  horasAltas: number;

  /** Probable delivery date based on person-months */
  fechaEntregaProbable: Date;

  /** A coefficient used (2.94) */
  coeficienteA: number;

  /** B exponent used (0.91) */
  exponenteB: number;

  /** Product of effort multipliers */
  productoDEMultiplicadores: number;

  /** Detailed effort multiplier values */
  multiplicadores: EsfuerzoMultiplicadores;
}

/**
 * COCOMO II Effort Multipliers (EM)
 */
export interface EsfuerzoMultiplicadores {
  /** Reliability requirements (RELY): 0.82 to 1.40 */
  rely: number;

  /** Database size (DATA): 0.90 to 1.28 */
  data: number;

  /** Product complexity (CPLX): 0.73 to 1.74 */
  cplx: number;

  /** Required reusability (RUSE): 0.95 to 1.24 */
  ruse: number;

  /** Documentation needed (DOCU): 0.81 to 1.23 */
  docu: number;

  /** Time pressure (TIME): 1.00 to 1.63 */
  time: number;

  /** Storage constraints (STOR): 1.00 to 1.05 */
  stor: number;

  /** Platform volatility (PVOL): 0.87 to 1.30 */
  pvol: number;
}

/**
 * COCOMO II adjusted for IA acceleration
 */
export interface EstimacionesAjustadosPorIA {
  /** Adjusted COCOMO estimates */
  personMesesAjustados: EstimacionesDeCOCOMO;

  /** Acceleration factor applied (0 = no acceleration, 1.0 = no reduction) */
  factorDeAceleración: number;

  /** Savings in person-months */
  ahorroEnPersonMeses: number;

  /** Savings in hours */
  ahorroEnHoras: number;

  /** Percentage of code assisted by IA */
  porcentajeCodigoAsistidoPorIA: number;

  /** Explanation for report */
  justificación: string;
}

/**
 * Cost estimation by region
 */
export interface EstimacionesDeCosto {
  /** Cost in USD for LatAm rates */
  costoLatAm: EstimaciónDeRango;

  /** Cost in USD for US rates */
  costoUS: EstimaciónDeRango;

  /** Cost in EUR for EU rates */
  costoEU: EstimaciónDeRango;

  /** Currency conversion rates applied */
  tasasDeCambio?: {
    eurAUsd: number;
  };
}

/**
 * Range estimate (low, medium, high)
 */
export interface EstimaciónDeRango {
  /** Low estimate */
  bajo: number;

  /** Medium estimate (central) */
  medio: number;

  /** High estimate */
  alto: number;
}

/**
 * Replacement Cost New methodology
 */
export interface CostoDeReposiciónNuevo {
  /** Total SLOC in project */
  slocTotal: number;

  /** Total effort required in person-months */
  esfuerzoTotalMeses: EstimaciónDeRango;

  /** Cost in LatAm (USD) */
  costoLatAm: EstimaciónDeRango;

  /** Cost in US (USD) */
  costoUS: EstimaciónDeRango;

  /** Cost in EU (EUR) */
  costoEU: EstimaciónDeRango;

  /** Breakdown by module */
  porMódulo: Map<string, EstimacionesDeCosto>;

  /** Regional hourly rates used */
  tasasUtilizadas: {
    latAm: number; // USD/hour
    us: number; // USD/hour
    eu: number; // EUR/hour
  };
}

/**
 * Configuration data for cost calculations
 */
export interface DatosDeProyecto {
  /** Total SLOC */
  sloc: number;

  /** Module name */
  módulo: string;

  /** Effort multipliers configuration */
  multiplicadores?: EsfuerzoMultiplicadores;
}

/**
 * Regional cost data
 */
export interface DatosDeRegion {
  /** LatAm hourly rate in USD */
  latAmPorHora: number;

  /** US hourly rate in USD */
  usPorHora: number;

  /** EU hourly rate (to be converted to USD) */
  euPorHora: number;

  /** EUR to USD exchange rate */
  eurAUsd: number;
}

/**
 * Function Points Analysis (IFPUG method)
 * Unadjusted Function Points decomposed by component type
 */
export interface AnálisisDeFunctionPoints {
  /** External Inputs (EI): API endpoints accepting data - Simple: 3 FP, Average: 4 FP, Complex: 6 FP */
  entradasExternas: {
    simple: number;
    promedio: number;
    compleja: number;
  };

  /** External Outputs (EO): Reports and derived-data responses - Simple: 4 FP, Average: 5 FP, Complex: 7 FP */
  salidasExternas: {
    simple: number;
    promedio: number;
    compleja: number;
  };

  /** External Queries (EQ): Read-only API endpoints - Simple: 3 FP, Average: 4 FP, Complex: 6 FP */
  consultasExternas: {
    simple: number;
    promedio: number;
    compleja: number;
  };

  /** Internal Logical Files (ILF): Database tables - Simple: 7 FP, Average: 10 FP, Complex: 15 FP */
  archivosLógicosInternos: {
    simple: number;
    promedio: number;
    compleja: number;
  };

  /** External Interface Files (EIF): Third-party APIs - Simple: 5 FP, Average: 7 FP, Complex: 10 FP */
  archivosDeInterfazExterna: {
    simple: number;
    promedio: number;
    compleja: number;
  };
}

/**
 * Function Points calculation results (IFPUG)
 */
export interface EstimacionesDeFunctionPoints {
  /** Unadjusted Function Points (UFP) */
  fpSinAjustar: number;

  /** Detailed component breakdown (sum of all weighted components) */
  análisisDetallado: AnálisisDeFunctionPoints;

  /** Component weights used for calculation */
  pesosPorComponente: {
    entradasExternas: { simple: number; promedio: number; compleja: number };
    salidasExternas: { simple: number; promedio: number; compleja: number };
    consultasExternas: { simple: number; promedio: number; compleja: number };
    archivosLógicosInternos: { simple: number; promedio: number; compleja: number };
    archivosDeInterfazExterna: { simple: number; promedio: number; compleja: number };
  };

  /** Hours needed to implement (low, medium, high estimate) */
  horasImplementación: EstimaciónDeRango;

  /** Expected effort in person-months at 152 hours/month */
  personMesesImplementación: EstimaciónDeRango;

  /** Breakdown of FP contribution by component type */
  aportePorComponente: {
    entradasExternas: number;
    salidasExternas: number;
    consultasExternas: number;
    archivosLógicosInternos: number;
    archivosDeInterfazExterna: number;
  };

  /** Justification and assumptions for the analysis */
  justificación: string;
}

/**
 * Problema de deuda técnica individual detectado
 */
export interface ProblemaDeDeudaTécnica {
  archivo: string;
  línea: number;
  severidad: 'crítica' | 'alta' | 'media' | 'baja';
  tipo: 'deprecated' | 'seguridad' | 'calidad' | 'documentación' | string;
  descripción: string;
  herramienta: 'eslint' | 'pylint' | 'custom' | string;
}

/**
 * Resumen de análisis de deuda técnica
 */
export interface AnálisisDeDeudaTécnica {
  problemas: ProblemaDeDeudaTécnica[];
  costo: number;
  días: number;
}
