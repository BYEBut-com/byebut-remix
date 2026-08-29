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
