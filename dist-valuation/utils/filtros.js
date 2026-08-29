"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PATRONES_POR_TIPO = exports.PATRONES_DE_EXCLUSION_POR_DEFECTO = void 0;
exports.aplicarFiltros = aplicarFiltros;
exports.crearPatronesPersonalizados = crearPatronesPersonalizados;
exports.validarPatrón = validarPatrón;
exports.filtrarRutas = filtrarRutas;
exports.patronesDelCategoria = patronesDelCategoria;
const minimatch_1 = require("minimatch");
/**
 * Patrones de exclusión por defecto para workspace scan
 */
exports.PATRONES_DE_EXCLUSION_POR_DEFECTO = [
    'node_modules/**',
    '.git/**',
    'dist/**',
    'build/**',
    'vendor/**',
    'migrations.DEPRECATED/**',
    '.next/**',
    '.venv/**',
    '__pycache__/**',
    'target/**',
    '.env*',
    '*.log',
    '.coverage',
    'htmlcov/**',
    '.vercel/**',
    '.kiro/specs/**',
    'backups/**',
    'test-results/**',
    'playwright-report/**',
    'htmlcov/**',
    '.husky/**',
    '.github/workflows/**',
    'docs/**',
];
/**
 * Aplicar filtros de exclusión a una ruta
 * @param ruta Ruta del archivo/directorio a evaluar
 * @param patrones Array de patrones de exclusión (minimatch)
 * @returns true si el archivo debe ser INCLUIDO, false si debe ser EXCLUIDO
 */
function aplicarFiltros(ruta, patrones) {
    for (const patrón of patrones) {
        if ((0, minimatch_1.minimatch)(ruta, patrón, { matchBase: true })) {
            return false; // Excluir
        }
    }
    return true; // Incluir
}
/**
 * Crear un conjunto de patrones de exclusión personalizados
 * @param basePatterns Patrones base (por defecto)
 * @param adicionalesPatterns Patrones adicionales a agregar
 * @returns Array combinado de patrones
 */
function crearPatronesPersonalizados(adicionalesPatterns) {
    const patrones = [...exports.PATRONES_DE_EXCLUSION_POR_DEFECTO];
    if (adicionalesPatterns && adicionalesPatterns.length > 0) {
        patrones.push(...adicionalesPatterns);
    }
    return patrones;
}
/**
 * Validar un patrón de minimatch
 * @param patrón Patrón a validar
 * @returns true si el patrón es válido
 */
function validarPatrón(patrón) {
    try {
        // Intentar compilar el patrón
        (0, minimatch_1.minimatch)('test.txt', patrón);
        return true;
    }
    catch (error) {
        return false;
    }
}
/**
 * Filtrar un array de rutas usando los patrones especificados
 * @param rutas Array de rutas a filtrar
 * @param patrones Array de patrones de exclusión
 * @returns Array de rutas después de aplicar filtros (solo incluidos)
 */
function filtrarRutas(rutas, patrones) {
    return rutas.filter(ruta => aplicarFiltros(ruta, patrones));
}
/**
 * Obtener patrones de exclusión por tipo
 */
exports.PATRONES_POR_TIPO = {
    dependencias: ['node_modules/**', 'vendor/**'],
    controlDeVersion: ['.git/**', '.gitignore', '.gitattributes'],
    compilación: ['dist/**', 'build/**', '.next/**', 'target/**'],
    ambiente: ['.env*', '.venv/**', '__pycache__/**'],
    testing: ['coverage/**', '.coverage', 'htmlcov/**', 'test-results/**', 'playwright-report/**'],
    ci: ['.github/**', '.husky/**', '.vercel/**'],
    deprecated: ['migrations.DEPRECATED/**'],
    documentation: ['docs/**'],
    logs: ['*.log'],
};
/**
 * Crear patrones personalizados por categoría
 */
function patronesDelCategoria(categorías) {
    return categorías.flatMap(cat => exports.PATRONES_POR_TIPO[cat]);
}
