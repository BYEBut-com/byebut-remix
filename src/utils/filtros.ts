import { minimatch } from 'minimatch';

/**
 * Patrones de exclusión por defecto para workspace scan
 */
export const PATRONES_DE_EXCLUSION_POR_DEFECTO: string[] = [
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
export function aplicarFiltros(ruta: string, patrones: string[]): boolean {
  for (const patrón of patrones) {
    if (minimatch(ruta, patrón, { matchBase: true })) {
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
export function crearPatronesPersonalizados(
  adicionalesPatterns?: string[]
): string[] {
  const patrones = [...PATRONES_DE_EXCLUSION_POR_DEFECTO];
  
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
export function validarPatrón(patrón: string): boolean {
  try {
    // Intentar compilar el patrón
    minimatch('test.txt', patrón);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Filtrar un array de rutas usando los patrones especificados
 * @param rutas Array de rutas a filtrar
 * @param patrones Array de patrones de exclusión
 * @returns Array de rutas después de aplicar filtros (solo incluidos)
 */
export function filtrarRutas(rutas: string[], patrones: string[]): string[] {
  return rutas.filter(ruta => aplicarFiltros(ruta, patrones));
}

/**
 * Obtener patrones de exclusión por tipo
 */
export const PATRONES_POR_TIPO = {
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
export function patronesDelCategoria(categorías: (keyof typeof PATRONES_POR_TIPO)[]): string[] {
  return categorías.flatMap(cat => PATRONES_POR_TIPO[cat]);
}
