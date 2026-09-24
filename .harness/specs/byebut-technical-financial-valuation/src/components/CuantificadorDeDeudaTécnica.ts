/**
 * TASK 5.8: Cuantificador de Deuda Técnica (Costo de Remediación)
 *
 * Módulo responsable de cuantificar el costo de remediar problemas de deuda técnica
 * utilizando la metodología CAST (tasa de 1.6-2.1 días/KLOC) y tarifas regionales.
 *
 * UPDATED 2026-09-02: Ahora usa ConfigDEValoración en lugar de ConfigDEDeudaTécnica
 *
 * Implementa:
 * - 5.8.1: Función principal cuantificarDeudaTécnica()
 * - 5.8.2: Cálculo de días de remediación (calcularDíasDeRemediación)
 * - 5.8.3: Conversión de días a costo (convertirDíasACosto)
 * - 5.8.4: Estadísticas de problemas (calcularEstadísticasDeProblemas)
 * - 5.8.5: Estimación de LOC afectadas (estimarLOCAfectadas)
 * - 5.8.6: Integración con configuración (ConfigDEValoración)
 *
 * Requisitos: 4.3, 4.4 (estimación realista de remediación, límite realista)
 */

import {
  ProblemaDeDeudaTécnica,
  AnálisisDeDeudaTécnica,
} from '../types/costs';
import { ConfigDEValoración } from '../config/schema';

/**
 * Resultado detallado de la cuantificación de deuda técnica
 * Extiende el tipo base con información adicional
 */
export interface AnálisisDeDeudaTécnicaDetallado extends AnálisisDeDeudaTécnica {
  /** Estadísticas de problemas por severidad */
  estadísticas: {
    crítica: number;
    alta: number;
    media: number;
    baja: number;
    total: number;
  };

  /** LOC estimadas afectadas */
  locAfectadas: number;

  /** Días estimados de remediación por severidad */
  díasPorSeveridad: {
    crítica: number;
    alta: number;
    media: number;
    baja: number;
  };

  /** Costo por severidad */
  costoPorSeveridad: {
    crítica: number;
    alta: number;
    media: number;
    baja: number;
  };

  /** Tasa CAST aplicada (horas/KLOC) */
  tasaCAST: number;

  /** Tarifa aplicada (USD o EUR/hora) */
  tarifaAplicada: number;

  /** Justificación del análisis */
  justificación: string;
}

/**
 * T5.8.1: Función principal que cuantifica la deuda técnica
 *
 * Calcula el costo total de remediación de problemas de deuda técnica
 * usando tasas CAST y tarifas regionales configuradas.
 *
 * UPDATED 2026-09-02: Usa config.technicalDebtRates y config.tasasDEDesarrollador
 *
 * @param problemas Lista de problemas de deuda técnica detectados
 * @param sloc Total de SLOC del proyecto
 * @param config Configuración completa del sistema
 * @param región Región para aplicar tarifas ('latAm' | 'us' | 'eu')
 * @returns Análisis detallado de deuda técnica con costo y días
 *
 * Fórmula:
 * - LOC afectadas = estimarLOCAfectadas(problemas, sloc)
 * - Días = calcularDíasDeRemediación(problemas, sloc) usando CAST
 * - Costo = convertirDíasACosto(días, tarifaHoraria)
 */
export function cuantificarDeudaTécnica(
  problemas: ProblemaDeDeudaTécnica[],
  sloc: number,
  config: ConfigDEValoración,
  región: 'latAm' | 'us' | 'eu' = 'latAm'
): AnálisisDeDeudaTécnicaDetallado {
  // Calcular estadísticas
  const estadísticas = calcularEstadísticasDeProblemas(problemas);

  // Estimar LOC afectadas
  const locAfectadas = estimarLOCAfectadas(problemas, sloc);

  // Calcular días de remediación
  const días = calcularDíasDeRemediación(problemas, sloc, config);

  // Obtener tarifa aplicada
  const tarifaAplicada = config.tasasDEDesarrollador![región].medio;

  // Convertir días a costo
  const costo = convertirDíasACosto(días, tarifaAplicada);

  // Calcular costo por severidad
  const costoPorSeveridad = calcularCostoPorSeveridad(
    problemas,
    sloc,
    config,
    tarifaAplicada
  );

  // Calcular días por severidad
  const díasPorSeveridad = calcularDíasPorSeveridad(problemas, sloc, config);

  // Construir justificación
  const justificación = construirJustificación(
    estadísticas,
    locAfectadas,
    días,
    config,
    región,
    tarifaAplicada
  );

  return {
    problemas,
    costo,
    días,
    estadísticas,
    locAfectadas,
    díasPorSeveridad,
    costoPorSeveridad,
    tasaCAST: config.technicalDebtRates!.horasPorKLOC.medio,
    tarifaAplicada,
    justificación,
  };
}

/**
 * T5.8.2: Calcula los días totales de remediación
 *
 * Agrupa problemas por severidad, calcula LOC afectadas,
 * aplica tasa CAST base y multiplicadores de severidad.
 *
 * UPDATED 2026-09-02: Usa config.technicalDebtRates
 *
 * Fórmula:
 * Días_Total = Σ(LOC_i / 1000) × Tasa_CAST × Multiplicador_Severidad_i
 *
 * Donde:
 * - Tasa CAST: 1.6-2.1 horas/KLOC (default 1.85)
 * - Multiplicadores: crítica 1.5×, alta 1.0×, media 0.5×, baja 0.2×
 *
 * @param problemas Lista de problemas
 * @param sloc Total de SLOC
 * @param config Configuración completa
 * @returns Total de días de remediación
 */
export function calcularDíasDeRemediación(
  problemas: ProblemaDeDeudaTécnica[],
  sloc: number,
  config: ConfigDEValoración
): number {
  if (problemas.length === 0) {
    return 0;
  }

  // Usar tasa CAST media por defecto (en horas por KLOC)
  const horasPorKLOC = config.technicalDebtRates!.horasPorKLOC.medio;
  
  // Obtener multiplicadores de severidad
  const severityWeights = config.technicalDebtRates!.severityWeights;

  // Convertir SLOC a KLOC
  const kloc = sloc / 1000;

  let horasTotal = 0;

  // Agrupar por severidad y calcular horas
  const severidades: Array<'crítica' | 'alta' | 'media' | 'baja'> = [
    'crítica',
    'alta',
    'media',
    'baja',
  ];

  for (const severidad of severidades) {
    const problemasConSeveridad = problemas.filter((p) => p.severidad === severidad);

    if (problemasConSeveridad.length > 0) {
      // Multiplicador de severidad (map 'crítica' to 'critica' for schema)
      const severidadKey = severidad === 'crítica' ? 'critica' : severidad;
      const multiplicador = severityWeights[severidadKey as 'critica' | 'alta' | 'media' | 'baja'] || (severidad === 'baja' ? 0.2 : 1.0);

      // Aproximar LOC afectadas para esta severidad
      // Distribuir proporcionalmente entre problemas de la misma severidad
      const locAFectadasPorSeveridad =
        (kloc * 1000 * problemasConSeveridad.length) / (problemas.length * 10);

      // Calcular horas para esta severidad
      const kloc_severity = Math.max(locAFectadasPorSeveridad / 1000, 0.1);
      const horas = kloc_severity * horasPorKLOC * multiplicador;

      horasTotal += horas;
    }
  }

  // Convertir horas a días (8 horas por día)
  return horasTotal / 8;
}

/**
 * T5.8.3: Convierte días de remediación a costo monetario
 *
 * Fórmula:
 * Costo = Días × 8 horas/día × Tarifa_Horaria
 *
 * @param días Número de días de remediación
 * @param tarifaHoraria Tarifa horaria (USD o EUR/hora)
 * @returns Costo total en moneda base
 */
export function convertirDíasACosto(días: number, tarifaHoraria: number): number {
  const HORAS_POR_DÍA = 8;
  return días * HORAS_POR_DÍA * tarifaHoraria;
}

/**
 * T5.8.4: Calcula estadísticas de problemas por severidad
 *
 * Agrupa todos los problemas por severidad y devuelve conteos.
 *
 * @param problemas Lista de problemas de deuda técnica
 * @returns Objeto con conteos por severidad y total
 */
export function calcularEstadísticasDeProblemas(
  problemas: ProblemaDeDeudaTécnica[]
): {
  crítica: number;
  alta: number;
  media: number;
  baja: number;
  total: number;
} {
  return {
    crítica: problemas.filter((p) => p.severidad === 'crítica').length,
    alta: problemas.filter((p) => p.severidad === 'alta').length,
    media: problemas.filter((p) => p.severidad === 'media').length,
    baja: problemas.filter((p) => p.severidad === 'baja').length,
    total: problemas.length,
  };
}

/**
 * T5.8.5: Estima líneas de código afectadas por deuda técnica
 *
 * Asume que cada problema afecta aproximadamente sloc / (num_problemas * 10) líneas.
 * Piso: mínimo 1 LOC por problema
 * Techo: máximo 30% del total SLOC
 *
 * Fórmula:
 * LOC_afectadas = min(max(sloc / (num_problemas * 10), 1) * num_problemas, sloc * 0.30)
 *
 * @param problemas Lista de problemas
 * @param sloc Total de SLOC del proyecto
 * @returns Estimación de LOC afectadas
 */
export function estimarLOCAfectadas(
  problemas: ProblemaDeDeudaTécnica[],
  sloc: number
): number {
  if (problemas.length === 0) {
    return 0;
  }

  // LOC por problema (mínimo 1)
  const locPorProblema = Math.max(sloc / (problemas.length * 10), 1);

  // Total estimado
  const locEstimadas = locPorProblema * problemas.length;

  // Aplicar techo: máximo 30% del total SLOC
  const techo = sloc * 0.30;

  return Math.min(locEstimadas, techo);
}

/**
 * Calcula costo por severidad de problema
 *
 * Distribuye el costo total proporcionalmente entre severidades
 * aplicando los multiplicadores configurados.
 *
 * @param problemas Lista de problemas
 * @param sloc Total de SLOC
 * @param config Configuración completa
 * @param tarifaAplicada Tarifa horaria
 * @returns Objeto con costo por severidad
 */
function calcularCostoPorSeveridad(
  problemas: ProblemaDeDeudaTécnica[],
  sloc: number,
  config: ConfigDEValoración,
  tarifaAplicada: number
): {
  crítica: number;
  alta: number;
  media: number;
  baja: number;
} {
  const horasPorKLOC = config.technicalDebtRates!.horasPorKLOC.medio;
  const severityWeights = config.technicalDebtRates!.severityWeights;
  const kloc = sloc / 1000;

  const resultado = {
    crítica: 0,
    alta: 0,
    media: 0,
    baja: 0 as any,
  };

  const severidades: Array<'crítica' | 'alta' | 'media' | 'baja'> = [
    'crítica',
    'alta',
    'media',
    'baja',
  ];

  for (const severidad of severidades) {
    const problemasConSeveridad = problemas.filter((p) => p.severidad === severidad);

    if (problemasConSeveridad.length > 0) {
      const severidadKey = severidad === 'crítica' ? 'critica' : severidad;
      const multiplicador = severityWeights[severidadKey as 'critica' | 'alta' | 'media' | 'baja'] || (severidad === 'baja' ? 0.2 : 1.0);
      const locAFectadas =
        (kloc * 1000 * problemasConSeveridad.length) / (problemas.length * 10);
      const horas = (locAFectadas / 1000) * horasPorKLOC * multiplicador;
      const costo = horas * tarifaAplicada;

      resultado[severidad] = costo;
    }
  }

  return resultado;
}

/**
 * Calcula días de remediación por severidad
 *
 * @param problemas Lista de problemas
 * @param sloc Total de SLOC
 * @param config Configuración completa
 * @returns Objeto con días por severidad
 */
function calcularDíasPorSeveridad(
  problemas: ProblemaDeDeudaTécnica[],
  sloc: number,
  config: ConfigDEValoración
): {
  crítica: number;
  alta: number;
  media: number;
  baja: number;
} {
  const horasPorKLOC = config.technicalDebtRates!.horasPorKLOC.medio;
  const severityWeights = config.technicalDebtRates!.severityWeights;
  const kloc = sloc / 1000;

  const resultado = {
    crítica: 0,
    alta: 0,
    media: 0,
    baja: 0 as any,
  };

  const severidades: Array<'crítica' | 'alta' | 'media' | 'baja'> = [
    'crítica',
    'alta',
    'media',
    'baja',
  ];

  for (const severidad of severidades) {
    const problemasConSeveridad = problemas.filter((p) => p.severidad === severidad);

    if (problemasConSeveridad.length > 0) {
      const severidadKey = severidad === 'crítica' ? 'critica' : severidad;
      const multiplicador = severityWeights[severidadKey as 'critica' | 'alta' | 'media' | 'baja'] || (severidad === 'baja' ? 0.2 : 1.0);
      const locAFectadas =
        (kloc * 1000 * problemasConSeveridad.length) / (problemas.length * 10);
      const horas = (locAFectadas / 1000) * horasPorKLOC * multiplicador;
      const días = horas / 8;

      resultado[severidad] = días;
    }
  }

  return resultado;
}

/**
 * Construye una justificación narrativa del análisis de deuda técnica
 *
 * @param estadísticas Estadísticas de problemas
 * @param locAfectadas LOC estimadas afectadas
 * @param días Días totales de remediación
 * @param config Configuración aplicada
 * @param región Región de tarifas
 * @param tarifaAplicada Tarifa horaria aplicada
 * @returns Cadena de justificación
 */
function construirJustificación(
  estadísticas: any,
  locAfectadas: number,
  días: number,
  config: ConfigDEValoración,
  región: string,
  tarifaAplicada: number
): string {
  const horasPorKLOC = config.technicalDebtRates!.horasPorKLOC.medio;
  return (
    `Análisis de deuda técnica CAST: ${estadísticas.total} problemas detectados ` +
    `(${estadísticas.crítica} crítica, ${estadísticas.alta} alta, ${estadísticas.media} media, ${estadísticas.baja} baja). ` +
    `Se estiman ${locAfectadas.toFixed(0)} LOC afectadas (~${((locAfectadas / 1000) * 100).toFixed(1)}% del total). ` +
    `Remediación estimada: ${días.toFixed(1)} días a tarifa ${región} $${tarifaAplicada.toFixed(2)}/hora, ` +
    `usando tasa CAST ${horasPorKLOC} horas/KLOC con multiplicadores de severidad.`
  );
}
