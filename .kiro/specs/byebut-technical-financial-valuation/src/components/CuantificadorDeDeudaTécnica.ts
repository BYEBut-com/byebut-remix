/**
 * TASK 5.8: Cuantificador de Deuda Técnica (Costo de Remediación)
 *
 * Módulo responsable de cuantificar el costo de remediar problemas de deuda técnica
 * utilizando la metodología CAST (tasa de 1.6-2.1 días/KLOC) y tarifas regionales.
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
  EstimaciónDeRango,
} from '../types/costs';

/**
 * Configuración para el calculador de deuda técnica
 */
export interface ConfigDEDeudaTécnica {
  /** Tasas CAST (días por KLOC) */
  tasaCAST: {
    bajo: number;  // 1.6
    medio: number; // 1.85
    alto: number;  // 2.1
  };

  /** Multiplicadores por severidad */
  multiplicadores: {
    crítica: number;  // 1.5
    alta: number;     // 1.0
    media: number;    // 0.5
    baja: number;     // 0.2
  };

  /** Tarifas de desarrollador por región (USD/hora) */
  tarifas: {
    latAm: { bajo: number; medio: number; alto: number };
    us: { bajo: number; medio: number; alto: number };
    eu: { bajo: number; medio: number; alto: number };
  };

  /** Región para aplicar tarifas */
  región: 'latAm' | 'us' | 'eu';

  /** Horas de persona-mes */
  horasDEPersonMes: number;
}

/**
 * Resultado detallado de la cuantificación de deuda técnica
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

  /** Tasa CAST aplicada (días/KLOC) */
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
 * @param problemas Lista de problemas de deuda técnica detectados
 * @param sloc Total de SLOC del proyecto
 * @param config Configuración de deuda técnica con tasas y tarifas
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
  config: ConfigDEDeudaTécnica
): AnálisisDeDeudaTécnicaDetallado {
  // Calcular estadísticas
  const estadísticas = calcularEstadísticasDeProblemas(problemas);

  // Estimar LOC afectadas
  const locAfectadas = estimarLOCAfectadas(problemas, sloc);

  // Calcular días de remediación
  const días = calcularDíasDeRemediación(problemas, sloc, config);

  // Obtener tarifa aplicada
  const tarifaAplicada = obtenerTarifaAplicada(config);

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
    tasaCAST: config.tasaCAST.medio,
    tarifaAplicada,
    justificación,
  };
}

/**
 * T5.8.2: Calcula los días totales de remediación
 *
 * Agrupa problemas por severidad, calcula LOC afectadas,
 * aplica tasa CAST base (1.8 días/KLOC) y multiplicadores de severidad.
 *
 * Fórmula:
 * Días_Total = Σ(LOC_i / 1000) × Tasa_CAST × Multiplicador_Severidad_i
 *
 * Donde:
 * - Tasa CAST: 1.6-2.1 días/KLOC (default 1.8)
 * - Multiplicadores: crítica 1.5×, alta 1.0×, media 0.5×, baja 0.2×
 *
 * @param problemas Lista de problemas
 * @param sloc Total de SLOC
 * @param config Configuración con tasas CAST y multiplicadores
 * @returns Total de días de remediación
 */
export function calcularDíasDeRemediación(
  problemas: ProblemaDeDeudaTécnica[],
  sloc: number,
  config: ConfigDEDeudaTécnica
): number {
  if (problemas.length === 0) {
    return 0;
  }

  // Usar tasa CAST media por defecto
  const tasaCAST = config.tasaCAST.medio;

  // Convertir SLOC a KLOC
  const kloc = sloc / 1000;

  let díasTotal = 0;

  // Agrupar por severidad y calcular días
  const severidades: Array<'crítica' | 'alta' | 'media' | 'baja'> = [
    'crítica',
    'alta',
    'media',
    'baja',
  ];

  for (const severidad of severidades) {
    const problemasConSeveridad = problemas.filter((p) => p.severidad === severidad);

    if (problemasConSeveridad.length > 0) {
      // Multiplicador de severidad
      const multiplicador = config.multiplicadores[severidad];

      // Aproximar LOC afectadas para esta severidad
      // Distribuir proporcionalmente entre problemas de la misma severidad
      const locAFectadasPorSeveridad =
        (kloc * 1000 * problemasConSeveridad.length) / (problemas.length * 10);

      // Calcular días para esta severidad
      const kloc_severity = Math.max(locAFectadasPorSeveridad / 1000, 0.1);
      const días = kloc_severity * tasaCAST * multiplicador;

      díasTotal += días;
    }
  }

  return díasTotal;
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
 * Obtiene la tarifa horaria aplicada según la región configurada
 *
 * @param config Configuración con tarifas regionales
 * @returns Tarifa media aplicada (USD o EUR/hora)
 */
export function obtenerTarifaAplicada(config: ConfigDEDeudaTécnica): number {
  const tarifas = config.tarifas[config.región];
  return tarifas.medio;
}

/**
 * Calcula costo por severidad de problema
 *
 * Distribuye el costo total proporcionalmente entre severidades
 * aplicando los multiplicadores configurados.
 *
 * @param problemas Lista de problemas
 * @param sloc Total de SLOC
 * @param config Configuración
 * @param tarifaAplicada Tarifa horaria
 * @returns Objeto con costo por severidad
 */
function calcularCostoPorSeveridad(
  problemas: ProblemaDeDeudaTécnica[],
  sloc: number,
  config: ConfigDEDeudaTécnica,
  tarifaAplicada: number
): {
  crítica: number;
  alta: number;
  media: number;
  baja: number;
} {
  const tasaCAST = config.tasaCAST.medio;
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
      const multiplicador = config.multiplicadores[severidad];
      const locAFectadas =
        (kloc * 1000 * problemasConSeveridad.length) / (problemas.length * 10);
      const días = (locAFectadas / 1000) * tasaCAST * multiplicador;
      const costo = convertirDíasACosto(días, tarifaAplicada);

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
 * @param config Configuración
 * @returns Objeto con días por severidad
 */
function calcularDíasPorSeveridad(
  problemas: ProblemaDeDeudaTécnica[],
  sloc: number,
  config: ConfigDEDeudaTécnica
): {
  crítica: number;
  alta: number;
  media: number;
  baja: number;
} {
  const tasaCAST = config.tasaCAST.medio;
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
      const multiplicador = config.multiplicadores[severidad];
      const locAFectadas =
        (kloc * 1000 * problemasConSeveridad.length) / (problemas.length * 10);
      const días = (locAFectadas / 1000) * tasaCAST * multiplicador;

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
 * @param tarifaAplicada Tarifa horaria aplicada
 * @returns Cadena de justificación
 */
function construirJustificación(
  estadísticas: any,
  locAfectadas: number,
  días: number,
  config: ConfigDEDeudaTécnica,
  tarifaAplicada: number
): string {
  return (
    `Análisis de deuda técnica CAST: ${estadísticas.total} problemas detectados ` +
    `(${estadísticas.crítica} crítica, ${estadísticas.alta} alta, ${estadísticas.media} media, ${estadísticas.baja} baja). ` +
    `Se estiman ${locAfectadas.toFixed(0)} LOC afectadas (~${((locAfectadas / 1000) * 100).toFixed(1)}% del total). ` +
    `Remediación estimada: ${días.toFixed(1)} días a tarifa ${config.región} $${tarifaAplicada.toFixed(2)}/hora, ` +
    `usando tasa CAST ${config.tasaCAST.medio} días/KLOC con multiplicadores de severidad.`
  );
}
