import { InfoDelArchivo, InventarioDeArchivos, Lenguaje, Módulo } from '../types/scanner';
declare const EXTENSIONES_POR_LENGUAJE: Record<string, Lenguaje>;
declare const EXCLUSIONES_POR_DEFECTO: string[];
export declare function escanearWorkspace(
  raíz: string,
  exclusionesPersonalizadas?: string[]
): Promise<InventarioDeArchivos>;
/**
 * Detecta módulos principales en el inventario
 * @param inventario Inventario de archivos escaneado
 * @returns Array de módulos detectados
 */
export declare function detectarMódulos(inventario: InventarioDeArchivos): Módulo[];
export declare function detectarMódulosDesdeDisco(
  inventario: InventarioDeArchivos
): Promise<Map<string, InfoDelArchivo[]>>;
export { EXTENSIONES_POR_LENGUAJE, EXCLUSIONES_POR_DEFECTO };
export type { Módulo } from '../types/scanner';
