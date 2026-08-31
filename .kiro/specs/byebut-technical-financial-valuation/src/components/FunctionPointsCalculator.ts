/**
 * Function Points Calculator - IFPUG Method Implementation
 *
 * Implements IFPUG Function Points analysis for ByeBut valuation system.
 * Estimates effort and cost by analyzing:
 * - External Inputs/Outputs (API endpoints)
 * - External Queries (read-only endpoints)
 * - Internal Logical Files (database tables)
 * - External Interface Files (third-party APIs)
 *
 * **Validates: Requirements 3.3, 3.5 (Function Points methodology)**
 */

import {
  EstimacionesDeFunctionPoints,
  AnálisisDeFunctionPoints,
  EstimaciónDeRango,
} from '../types/costs';

/**
 * Function Points weights by complexity level (IFPUG standard)
 */
const PESOS_IFPUG = {
  entradasExternas: { simple: 3, promedio: 4, compleja: 6 },
  salidasExternas: { simple: 4, promedio: 5, compleja: 7 },
  consultasExternas: { simple: 3, promedio: 4, compleja: 6 },
  archivosLógicosInternos: { simple: 7, promedio: 10, compleja: 15 },
  archivosDeInterfazExterna: { simple: 5, promedio: 7, compleja: 10 },
};

/**
 * Default hours per Function Point (industry standard: 6-12 hours/FP)
 * Used for estimating implementation effort
 */
const HORAS_POR_FP = {
  bajo: 6,    // Optimistic: 6 hours/FP (experienced team, optimized process)
  medio: 9,   // Most likely: 9 hours/FP (typical productivity)
  alto: 12,   // Pessimistic: 12 hours/FP (complex tech, less experienced)
};

/**
 * Standard effort hours per month for person-month conversions
 */
const HORAS_POR_MES = 152;

/**
 * Calculate Function Points for ByeBut valuation
 *
 * This implementation estimates components based on the ByeBut architecture:
 * - Endpoints: REST API, device registration, heartbeat, auth, payments
 * - Database: devices_unified, users, sessions, transactions, logs
 * - External APIs: Supabase Auth, Mercado Pago, device agents
 *
 * Formula: UFP = Σ(Conteo_i × Peso_i)
 * where Conteo_i is count of component i and Peso_i is IFPUG weight
 *
 * **Validates: Requirements 3.3 (Function Points estimation)**
 *
 * @param análisis Component breakdown for the system
 * @returns Function Points estimates with effort ranges
 */
export function calcularFunctionPoints(
  análisis: AnálisisDeFunctionPoints
): EstimacionesDeFunctionPoints {
  // Validate input
  if (!análisis) {
    throw new Error('Análisis de Function Points no puede ser nulo');
  }

  // Calculate Unadjusted Function Points by component
  const aportePorComponente = {
    entradasExternas: calcularComponente(
      análisis.entradasExternas,
      PESOS_IFPUG.entradasExternas
    ),
    salidasExternas: calcularComponente(
      análisis.salidasExternas,
      PESOS_IFPUG.salidasExternas
    ),
    consultasExternas: calcularComponente(
      análisis.consultasExternas,
      PESOS_IFPUG.consultasExternas
    ),
    archivosLógicosInternos: calcularComponente(
      análisis.archivosLógicosInternos,
      PESOS_IFPUG.archivosLógicosInternos
    ),
    archivosDeInterfazExterna: calcularComponente(
      análisis.archivosDeInterfazExterna,
      PESOS_IFPUG.archivosDeInterfazExterna
    ),
  };

  // Total unadjusted function points
  const fpSinAjustar =
    aportePorComponente.entradasExternas +
    aportePorComponente.salidasExternas +
    aportePorComponente.consultasExternas +
    aportePorComponente.archivosLógicosInternos +
    aportePorComponente.archivosDeInterfazExterna;

  // Convert FP to hours using industry rates
  const horasImplementación: EstimaciónDeRango = {
    bajo: fpSinAjustar * HORAS_POR_FP.bajo,
    medio: fpSinAjustar * HORAS_POR_FP.medio,
    alto: fpSinAjustar * HORAS_POR_FP.alto,
  };

  // Convert hours to person-months
  const personMesesImplementación: EstimaciónDeRango = {
    bajo: horasImplementación.bajo / HORAS_POR_MES,
    medio: horasImplementación.medio / HORAS_POR_MES,
    alto: horasImplementación.alto / HORAS_POR_MES,
  };

  // Build justification
  const justificación = generarJustificación(análisis, fpSinAjustar, aportePorComponente);

  return {
    fpSinAjustar,
    análisisDetallado: análisis,
    pesosPorComponente: PESOS_IFPUG,
    horasImplementación,
    personMesesImplementación,
    aportePorComponente,
    justificación,
  };
}

/**
 * Calculate Function Points from ByeBut codebase analysis
 *
 * Estimates components by analyzing:
 * - Backend: count API endpoints, database tables, external services
 * - Frontend: estimate input screens, reports, queries
 *
 * This is a convenience function for automatic FP estimation.
 *
 * **Validates: Requirements 3.3 (automatic FP estimation)**
 *
 * @param datosDelParse Pre-computed counts from codebase analysis
 * @returns Function Points estimates
 */
export function estimarFunctionPointsDesdeAnalisis(datosDelParse: {
  endpointsPost: number;
  endpointsPut: number;
  endpointsDelete: number;
  endpointsGet: number;
  tablasBaseDatos: number;
  serviciosExternos: number;
  pantallasInputComplejas: number;
  reportesExportacion: number;
}): EstimacionesDeFunctionPoints {
  // Map parsed data to Function Points components
  const análisis: AnálisisDeFunctionPoints = {
    entradasExternas: {
      simple: Math.floor(datosDelParse.endpointsPost * 0.4),  // 40% simple
      promedio: Math.floor(datosDelParse.endpointsPost * 0.4), // 40% average
      compleja: Math.floor(datosDelParse.endpointsPost * 0.2), // 20% complex
    },
    salidasExternas: {
      simple: Math.floor(datosDelParse.reportesExportacion * 0.3),
      promedio: Math.floor(datosDelParse.reportesExportacion * 0.5),
      compleja: Math.floor(datosDelParse.reportesExportacion * 0.2),
    },
    consultasExternas: {
      simple: Math.floor(datosDelParse.endpointsGet * 0.5),
      promedio: Math.floor(datosDelParse.endpointsGet * 0.3),
      compleja: Math.floor(datosDelParse.endpointsGet * 0.2),
    },
    archivosLógicosInternos: {
      simple: Math.floor(datosDelParse.tablasBaseDatos * 0.3),
      promedio: Math.floor(datosDelParse.tablasBaseDatos * 0.5),
      compleja: Math.floor(datosDelParse.tablasBaseDatos * 0.2),
    },
    archivosDeInterfazExterna: {
      simple: Math.floor(datosDelParse.serviciosExternos * 0.5),
      promedio: Math.floor(datosDelParse.serviciosExternos * 0.3),
      compleja: Math.floor(datosDelParse.serviciosExternos * 0.2),
    },
  };

  return calcularFunctionPoints(análisis);
}

/**
 * Convert Function Points to cost estimates by region
 *
 * Uses standard productivity rates and regional developer rates
 *
 * @param fpEstimates Function Points calculation result
 * @param tasasRegionales Regional hourly rates (USD/EUR)
 * @returns Cost estimates for LatAm, US, EU regions
 */
export function fpACosto(
  fpEstimates: EstimacionesDeFunctionPoints,
  tasasRegionales: {
    latAmPorHora: number;
    usPorHora: number;
    euPorHora: number;
  }
) {
  return {
    costoLatAm: {
      bajo: fpEstimates.horasImplementación.bajo * tasasRegionales.latAmPorHora,
      medio: fpEstimates.horasImplementación.medio * tasasRegionales.latAmPorHora,
      alto: fpEstimates.horasImplementación.alto * tasasRegionales.latAmPorHora,
    },
    costoUS: {
      bajo: fpEstimates.horasImplementación.bajo * tasasRegionales.usPorHora,
      medio: fpEstimates.horasImplementación.medio * tasasRegionales.usPorHora,
      alto: fpEstimates.horasImplementación.alto * tasasRegionales.usPorHora,
    },
    costoEU: {
      bajo: fpEstimates.horasImplementación.bajo * tasasRegionales.euPorHora,
      medio: fpEstimates.horasImplementación.medio * tasasRegionales.euPorHora,
      alto: fpEstimates.horasImplementación.alto * tasasRegionales.euPorHora,
    },
  };
}

/**
 * ByeBut default estimates for Function Points
 *
 * Based on architecture analysis:
 * - Express backend: 25 API endpoints
 * - Supabase: devices_unified + 5 supporting tables
 * - External APIs: Supabase Auth, Mercado Pago, device agents
 * - Reports: user dashboards, device reports, billing
 *
 * **Validates: Requirements 3.3 (ByeBut-specific estimates)**
 *
 * @returns Estimated Function Points for ByeBut system
 */
export function estimarFunctionPointsParaByeBut(): EstimacionesDeFunctionPoints {
  // ByeBut component estimates based on architecture
  const análisis: AnálisisDeFunctionPoints = {
    // API endpoints: POST/PUT/DELETE operations
    // /devices/register, /devices/heartbeat, /auth/device-token, /payments/*
    entradasExternas: {
      simple: 8,    // Simple endpoints: heartbeat, simple registration
      promedio: 12, // Average complexity: device registration with validation
      compleja: 5,  // Complex: payment webhook, authentication flows
    },

    // Output endpoints: dashboards, reports, exports
    salidasExternas: {
      simple: 3,    // Simple list views
      promedio: 8,  // Reports: usage, billing summaries
      compleja: 4,  // Complex: aggregated analytics, custom exports
    },

    // Read-only endpoints: GET operations for queries
    consultasExternas: {
      simple: 15,   // Simple queries: device status, user list
      promedio: 10, // Filtered queries: devices by user, reports by date
      compleja: 5,  // Complex: cross-module queries, real-time aggregations
    },

    // Database tables: devices_unified, users, sessions, transactions, logs
    archivosLógicosInternos: {
      simple: 2,    // Simple tables: devices_unified core
      promedio: 3,  // Average: users, sessions, transactions
      compleja: 2,  // Complex: logs with JSONB, audit trail
    },

    // External integrations: Supabase, Mercado Pago, device agents
    archivosDeInterfazExterna: {
      simple: 2,    // Simple: Supabase Auth read-only
      promedio: 4,  // Average: Supabase DB, device agent communication
      compleja: 2,  // Complex: Mercado Pago webhook with state management
    },
  };

  return calcularFunctionPoints(análisis);
}

/**
 * Calculate component contribution using IFPUG weights
 */
function calcularComponente(
  conteos: { simple: number; promedio: number; compleja: number },
  pesos: { simple: number; promedio: number; compleja: number }
): number {
  return (
    conteos.simple * pesos.simple +
    conteos.promedio * pesos.promedio +
    conteos.compleja * pesos.compleja
  );
}

/**
 * Generate explanation for Function Points calculation
 */
function generarJustificación(
  análisis: AnálisisDeFunctionPoints,
  fpTotal: number,
  aportePorComponente: {
    entradasExternas: number;
    salidasExternas: number;
    consultasExternas: number;
    archivosLógicosInternos: number;
    archivosDeInterfazExterna: number;
  }
): string {
  const porcentajes = {
    ei: ((aportePorComponente.entradasExternas / fpTotal) * 100).toFixed(1),
    eo: ((aportePorComponente.salidasExternas / fpTotal) * 100).toFixed(1),
    eq: ((aportePorComponente.consultasExternas / fpTotal) * 100).toFixed(1),
    ilf: ((aportePorComponente.archivosLógicosInternos / fpTotal) * 100).toFixed(1),
    eif: ((aportePorComponente.archivosDeInterfazExterna / fpTotal) * 100).toFixed(1),
  };

  return `
Estimación de Function Points (IFPUG):
- Entradas Externas (EI): ${aportePorComponente.entradasExternas} FP (${porcentajes.ei}%)
  • Simple: ${análisis.entradasExternas.simple}, Promedio: ${análisis.entradasExternas.promedio}, Compleja: ${análisis.entradasExternas.compleja}
- Salidas Externas (EO): ${aportePorComponente.salidasExternas} FP (${porcentajes.eo}%)
  • Simple: ${análisis.salidasExternas.simple}, Promedio: ${análisis.salidasExternas.promedio}, Compleja: ${análisis.salidasExternas.compleja}
- Consultas Externas (EQ): ${aportePorComponente.consultasExternas} FP (${porcentajes.eq}%)
  • Simple: ${análisis.consultasExternas.simple}, Promedio: ${análisis.consultasExternas.promedio}, Compleja: ${análisis.consultasExternas.compleja}
- Archivos Lógicos Internos (ILF): ${aportePorComponente.archivosLógicosInternos} FP (${porcentajes.ilf}%)
  • Simple: ${análisis.archivosLógicosInternos.simple}, Promedio: ${análisis.archivosLógicosInternos.promedio}, Compleja: ${análisis.archivosLógicosInternos.compleja}
- Archivos de Interfaz Externa (EIF): ${aportePorComponente.archivosDeInterfazExterna} FP (${porcentajes.eif}%)
  • Simple: ${análisis.archivosDeInterfazExterna.simple}, Promedio: ${análisis.archivosDeInterfazExterna.promedio}, Compleja: ${análisis.archivosDeInterfazExterna.compleja}

Total Unadjusted FP: ${fpTotal}
Rango de esfuerzo: ${HORAS_POR_FP.bajo}-${HORAS_POR_FP.alto} horas/FP
  `;
}

/**
 * Convert Function Points directly to effort estimate (person-hours)
 *
 * This function implements the core conversion from Function Points
 * to person-hours using industry-standard productivity rates.
 *
 * Formula:
 * Hours = FP × Rate (hours per FP)
 * Person-months = Hours / 152 (standard work hours per month)
 *
 * **Validates: Requirements 3.3, 3.5 (FP to person-horas conversion)**
 *
 * @param funcionesPuntos Total Function Points to convert
 * @param tasasPersonalizadas Optional custom conversion rates (defaults to HORAS_POR_FP)
 * @returns Effort estimates in both hours and person-months for low/medium/high scenarios
 * @throws Error if Function Points is negative or invalid
 */
export function convertirFunctionPointsAPersonHoras(
  funcionesPuntos: number,
  tasasPersonalizadas?: {
    bajo: number;
    medio: number;
    alto: number;
  }
): {
  funcionesPuntos: number;
  horasEstimadas: EstimaciónDeRango;
  personMesesEstimados: EstimaciónDeRango;
  tasasAplicadas: {
    horasPorFPBajo: number;
    horasPorFPMedio: number;
    horasPorFPAlto: number;
  };
  detalles: {
    horasDeLaborPorMes: number;
    justificación: string;
  };
} {
  // Validate input
  if (funcionesPuntos < 0) {
    throw new Error('Function Points no puede ser negativo');
  }

  // Use custom rates if provided, otherwise use defaults
  const tasas = tasasPersonalizadas || HORAS_POR_FP;

  // Validate that tasas are in correct order
  if (tasas.bajo > tasas.alto || tasas.medio > tasas.alto || tasas.bajo > tasas.medio) {
    throw new Error('Las tasas de horasPorFP deben estar en orden: bajo <= medio <= alto');
  }

  // Calculate hours for each scenario (low, medium, high)
  const horasBajas = funcionesPuntos * tasas.bajo;
  const horasMedias = funcionesPuntos * tasas.medio;
  const horasAltas = funcionesPuntos * tasas.alto;

  // Convert hours to person-months using standard 152 hours/month
  const personMesesBajos = horasBajas / HORAS_POR_MES;
  const personMesesMedios = horasMedias / HORAS_POR_MES;
  const personMesesAltos = horasAltas / HORAS_POR_MES;

  // Build justification
  const justificación =
    `Conversión de ${funcionesPuntos} FP a esfuerzo usando tasas IFPUG: ` +
    `${tasas.bajo}-${tasas.alto} horas/FP, estándar de ${HORAS_POR_MES} horas/mes (152 horas laborales efectivas).`;

  return {
    funcionesPuntos,
    horasEstimadas: {
      bajo: horasBajas,
      medio: horasMedias,
      alto: horasAltas,
    },
    personMesesEstimados: {
      bajo: personMesesBajos,
      medio: personMesesMedios,
      alto: personMesesAltos,
    },
    tasasAplicadas: {
      horasPorFPBajo: tasas.bajo,
      horasPorFPMedio: tasas.medio,
      horasPorFPAlto: tasas.alto,
    },
    detalles: {
      horasDeLaborPorMes: HORAS_POR_MES,
      justificación,
    },
  };
}

export interface ConfigDeFunctionPoints {
  horasPorFP: {
    bajo: number;
    medio: number;
    alto: number;
  };
}

/**
 * Convierte Function Points a horas y person-meses usando una configuración de tasas
 */
export function convertirFunctionPointsAHoras(
  funcionesPuntos: number,
  config?: ConfigDeFunctionPoints
) {
  if (funcionesPuntos < 0) {
    throw new Error('Function Points no puede ser negativo');
  }
  if (!config || !config.horasPorFP) {
    throw new Error('Configuración de horasPorFP inválida');
  }
  const tasas = config.horasPorFP;
  if (tasas.bajo <= 0 || tasas.medio <= 0 || tasas.alto <= 0) {
    throw new Error('Las tasas de horasPorFP deben ser positivas');
  }
  if (tasas.bajo > tasas.alto || tasas.medio > tasas.alto || tasas.bajo > tasas.medio) {
    throw new Error('Las tasas de horasPorFP deben estar en orden: bajo <= medio <= alto');
  }
  return convertirFunctionPointsAPersonHoras(funcionesPuntos, tasas);
}

/**
 * Inversa: convierte person-meses a Function Points
 */
export function convertirPersonMesesAFunctionPoints(
  personMeses: number,
  tasaHorasPorFP: number
): number {
  if (personMeses <= 0 || tasaHorasPorFP <= 0) {
    return 0;
  }
  return (personMeses * HORAS_POR_MES) / tasaHorasPorFP;
}

/**
 * Estima Function Points desde características básicas (SLOC, endpoints, tablas)
 */
export function estimarFunctionPointsDesdeCaracteristicas(
  sloc: number,
  endpoints: number,
  tablas: number
): number {
  if (sloc <= 0) {
    return 0;
  }
  const fpFromSloc = Math.round(sloc / 50);
  const fpFromEndpoints = (endpoints || 0) * 1;
  const fpFromTables = (tablas || 0) * 2;
  return fpFromSloc + fpFromEndpoints + fpFromTables;
}

/**
 * Valida la conversión de Function Points dentro de un rango de tolerancia
 */
export function validarConversionDEFunctionPoints(
  fp: number,
  horas: number,
  tasa: number,
  tolerancia: number = 0.1
): boolean {
  if (fp === 0 && horas === 0) return true;
  if (fp > 0 && horas <= 0) return false;
  const horasEsperadas = fp * tasa;
  if (horasEsperadas === 0) return horas === 0;
  const diff = Math.abs(horas - horasEsperadas) / horasEsperadas;
  return diff <= tolerancia;
}

/**
 * Validate Function Points estimate consistency
 *
 * Checks that Function Points estimate is reasonable relative to other metrics
 *
 * @param fp Function Points estimate
 * @param sloc Source Lines of Code
 * @returns Validation result with warnings if inconsistent
 */
export function validarConsistenciaFunctionPoints(
  fp: number,
  sloc: number
): { válido: boolean; advertencias: string[] } {
  const advertencias: string[] = [];

  if (fp <= 0) {
    advertencias.push('Function Points debe ser > 0');
  }

  // Typical ratio: 50-100 SLOC per FP for web applications
  const ratioSlocPorFp = sloc / fp;
  if (ratioSlocPorFp < 40) {
    advertencias.push(
      `Ratio SLOC/FP muy bajo (${ratioSlocPorFp.toFixed(1)}): puede indicar estimación de FP conservadora`
    );
  }
  if (ratioSlocPorFp > 150) {
    advertencias.push(
      `Ratio SLOC/FP muy alto (${ratioSlocPorFp.toFixed(1)}): puede indicar código altamente reutilizado o FP subestimado`
    );
  }

  return {
    válido: advertencias.length === 0,
    advertencias,
  };
}
