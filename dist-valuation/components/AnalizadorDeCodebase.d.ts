import { Lenguaje } from '../types/scanner';
/**
 * Contador de SLOC (Source Lines of Code) con exclusión de comentarios
 */
export declare function contarSLOC(contenido: string, lenguaje: Lenguaje): number;
/**
 * Medir complejidad ciclomática de un archivo
 */
export declare function medirComplejidadCiclomática(contenido: string, lenguaje: Lenguaje): number;
/**
 * Analizar un archivo y retornar métricas
 */
export declare function analizarArchivo(
  rutaArchivo: string,
  lenguaje: Lenguaje
): Promise<{
  sloc: number;
  complejidadCiclomática: number;
  esAltaComplejidad: boolean;
}>;
/**
 * Calcular estadísticas de complejidad para un conjunto de archivos
 */
export declare function calcularEstadísticasDeComplejidad(
  archivoConComplejidad: Array<{
    sloc: number;
    complejidad: number;
  }>
): {
  complejidadPromedio: number;
  complejidadMáxima: number;
  archivosConAltaComplejidad: number;
};
