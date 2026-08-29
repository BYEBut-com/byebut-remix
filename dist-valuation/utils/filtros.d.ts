/**
 * Patrones de exclusión por defecto para workspace scan
 */
export declare const PATRONES_DE_EXCLUSION_POR_DEFECTO: string[];
/**
 * Aplicar filtros de exclusión a una ruta
 * @param ruta Ruta del archivo/directorio a evaluar
 * @param patrones Array de patrones de exclusión (minimatch)
 * @returns true si el archivo debe ser INCLUIDO, false si debe ser EXCLUIDO
 */
export declare function aplicarFiltros(ruta: string, patrones: string[]): boolean;
/**
 * Crear un conjunto de patrones de exclusión personalizados
 * @param basePatterns Patrones base (por defecto)
 * @param adicionalesPatterns Patrones adicionales a agregar
 * @returns Array combinado de patrones
 */
export declare function crearPatronesPersonalizados(adicionalesPatterns?: string[]): string[];
/**
 * Validar un patrón de minimatch
 * @param patrón Patrón a validar
 * @returns true si el patrón es válido
 */
export declare function validarPatrón(patrón: string): boolean;
/**
 * Filtrar un array de rutas usando los patrones especificados
 * @param rutas Array de rutas a filtrar
 * @param patrones Array de patrones de exclusión
 * @returns Array de rutas después de aplicar filtros (solo incluidos)
 */
export declare function filtrarRutas(rutas: string[], patrones: string[]): string[];
/**
 * Obtener patrones de exclusión por tipo
 */
export declare const PATRONES_POR_TIPO: {
    dependencias: string[];
    controlDeVersion: string[];
    compilación: string[];
    ambiente: string[];
    testing: string[];
    ci: string[];
    deprecated: string[];
    documentation: string[];
    logs: string[];
};
/**
 * Crear patrones personalizados por categoría
 */
export declare function patronesDelCategoria(categorías: (keyof typeof PATRONES_POR_TIPO)[]): string[];
