import {
  InventarioDeArchivos,
  InfoDelArchivo,
  Módulo,
  EstadísticasDelMódulo,
} from '../types/scanner';
/**
 * Mapeo de prefijos de ruta a nombres de módulo
 */
declare const PATRONES_DE_MÓDULOS: Record<
  'landing-next' | 'server' | 'rust-sidecar' | 'device-agent' | 'supabase' | '.kiro',
  RegExp
>;
/**
 * Obtiene el nombre del módulo basado en la ruta del archivo
 * @param ruta Ruta relativa del archivo normalizada
 * @returns Nombre del módulo correspondiente
 */
export declare function obtenerNombreDeModulo(
  ruta: string
): 'landing-next' | 'server' | 'rust-sidecar' | 'device-agent' | 'supabase' | '.kiro' | 'otros';
/**
 * Calcula estadísticas de un conjunto de archivos
 * @param archivos Lista de archivos del módulo
 * @returns Estadísticas agregadas del módulo
 */
export declare function calcularEstadísticasDelMódulo(
  archivos: InfoDelArchivo[]
): EstadísticasDelMódulo;
/**
 * Obtiene la raíz del módulo basada en su nombre
 * @param nombreMódulo Nombre del módulo
 * @returns Ruta raíz esperada del módulo
 */
export declare function obtenerRaízDelMódulo(
  nombreMódulo:
    'landing-next' | 'server' | 'rust-sidecar' | 'device-agent' | 'supabase' | '.kiro' | 'otros'
): string;
/**
 * Detecta módulos principales en el inventario de archivos
 * Agrupa archivos por módulo según sus rutas
 *
 * @param inventario Inventario de archivos escaneado
 * @returns Array de módulos detectados con estadísticas
 *
 * @example
 * const inventario = await escanearWorkspace('/ruta/workspace');
 * const módulos = detectarMódulos(inventario);
 * // módulos contiene arrays con landing-next, server, rust-sidecar, etc.
 */
export declare function detectarMódulos(inventario: InventarioDeArchivos): Módulo[];
export { PATRONES_DE_MÓDULOS };
