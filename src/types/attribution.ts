/**
 * Tipos para el módulo Clasificador de Atribución
 * Define las estructuras de datos para clasificación de código
 */

/**
 * Datos de atribución del código
 */
export interface DatosDeAtribución {
  /** Porcentaje de código escrito por el fundador */
  códigoDeFundador: number;
  
  /** Porcentaje de código asistido por IA */
  códigoAsistidoPorIA: number;
  
  /** Porcentaje de código de scaffolding/generación automática */
  códigoDeScaffolding: number;
}

/**
 * Sobrescritura manual de porcentajes de atribución para archivos específicos
 */
export interface SobrescrituraDeAtribución {
  /** Ruta del archivo a sobrescribir */
  archivo: string;
  
  /** Porcentajes personalizados para este archivo */
  porcentajes: DatosDeAtribución;
}

/**
 * Resultado de atribución estimada del código
 */
export interface AtribuciónEstimada {
  /** Método utilizado para la estimación */
  método: "análisis_semántico" | "análisis_estadístico" | "heurístico" | "manual";
  
  /** Nivel de confianza en la estimación (0-100) */
  confianza: number;
  
  /** Valores de atribución estimados */
  valores: DatosDeAtribución;
}

/**
 * Fila de tabla de atribución agregada por lenguaje
 * Muestra el desglose de SLOC por tipo de atribución para un lenguaje específico
 */
export interface FilasDelResumenPorLenguaje {
  /** Lenguaje de programación */
  lenguaje: string;

  /** SLOC total para este lenguaje */
  totalSLOC: number;

  /** SLOC atribuido al fundador para este lenguaje */
  slocDeFundador: number;

  /** SLOC atribuido a asistencia de IA para este lenguaje */
  slocAsistidoPorIA: number;

  /** SLOC de scaffolding/boilerplate para este lenguaje */
  slocDeScaffolding: number;

  /** Porcentaje de fundador (0-100) para este lenguaje */
  porcentajeFundador: number;

  /** Porcentaje de asistencia de IA (0-100) para este lenguaje */
  porcentajeAsistidoPorIA: number;

  /** Porcentaje de scaffolding (0-100) para este lenguaje */
  porcentajeScaffolding: number;
}

/**
 * Resumen completo de atribución agregado por módulo
 * Promedios ponderados calculados por SLOC para cada lenguaje
 */
export interface ResumenDeAtribución {
  /** Tabla de datos de atribución por lenguaje */
  tabla: FilasDelResumenPorLenguaje[];

  /** SLOC total entre todos los lenguajes */
  totalSLOCGlobal: number;

  /** Porcentaje global de fundador (promedio ponderado) */
  porcentajeFundadorGlobal: number;

  /** Porcentaje global de asistencia de IA (promedio ponderado) */
  porcentajeAsistidoPorIAGlobal: number;

  /** Porcentaje global de scaffolding (promedio ponderado) */
  porcentajeScaffoldingGlobal: number;

  /** Cantidad de archivos analizados */
  archivosAnalizados: number;

  /** Datos detallados por archivo para verificación */
  detallesPorArchivo?: Array<{
    archivo: string;
    lenguaje: string;
    sloc: number;
    atribución: DatosDeAtribución;
  }>;
}
