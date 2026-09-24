/**
 * Configuration Loader - Loads and validates YAML configuration
 * Implements task 4.4: Load and apply manual attribution configuration
 */

import { readFileSync } from 'fs';
import * as yaml from 'js-yaml';
import { SobrescrituraDeAtribución, AtribuciónEstimada } from '../types/attribution';

/**
 * Loads manual attribution overrides from valuation_config.yaml
 * Returns array of file-level attribution overrides
 *
 * **Validates: Requirements 2.3 (manual overrides)**
 *
 * @param rutaConfig - Path to valuation_config.yaml
 * @returns Array of SobrescrituraDeAtribución from config
 * @throws Error if config file not found or invalid YAML
 */
export function cargarSobrescrituras(rutaConfig: string): SobrescrituraDeAtribución[] {
  try {
    const contenidoYaml = readFileSync(rutaConfig, 'utf-8');
    const config = yaml.load(contenidoYaml) as Record<string, any>;

    // Navigate to attributions.manual section
    if (!config.attributions) {
      console.warn(`[Config] No 'attributions' section found in ${rutaConfig}`);
      return [];
    }

    if (!config.attributions.manual || !Array.isArray(config.attributions.manual)) {
      console.warn(`[Config] No 'attributions.manual' array found in ${rutaConfig}`);
      return [];
    }

    const sobrescrituras = config.attributions.manual as SobrescrituraDeAtribución[];

    // Validate each override
    for (const override of sobrescrituras) {
      validarSobrescritura(override);
    }

    console.info(`[Config] ✅ Cargadas ${sobrescrituras.length} sobrescrituras de atribución`);
    return sobrescrituras;
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`[Config] Error loading config from ${rutaConfig}: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Validates a single attribution override has percentages that sum to 100
 *
 * @param override - Attribution override to validate
 * @throws Error if percentages don't sum to 100 or are outside valid range
 */
export function validarSobrescritura(override: SobrescrituraDeAtribución): void {
  const { archivo, códigoDeFundador, códigoAsistidoPorIA, códigoDeScaffolding } = override;

  // Validate individual percentages
  if (
    typeof códigoDeFundador !== 'number' ||
    typeof códigoAsistidoPorIA !== 'number' ||
    typeof códigoDeScaffolding !== 'number'
  ) {
    throw new Error(
      `[Validation] Invalid override for ${archivo}: percentages must be numbers`
    );
  }

  if (códigoDeFundador < 0 || códigoDeFundador > 100) {
    throw new Error(
      `[Validation] Invalid override for ${archivo}: códigoDeFundador must be 0-100, got ${códigoDeFundador}`
    );
  }

  if (códigoAsistidoPorIA < 0 || códigoAsistidoPorIA > 100) {
    throw new Error(
      `[Validation] Invalid override for ${archivo}: códigoAsistidoPorIA must be 0-100, got ${códigoAsistidoPorIA}`
    );
  }

  if (códigoDeScaffolding < 0 || códigoDeScaffolding > 100) {
    throw new Error(
      `[Validation] Invalid override for ${archivo}: códigoDeScaffolding must be 0-100, got ${códigoDeScaffolding}`
    );
  }

  // Validate sum equals 100
  const suma = códigoDeFundador + códigoAsistidoPorIA + códigoDeScaffolding;
  if (suma !== 100) {
    throw new Error(
      `[Validation] Invalid override for ${archivo}: percentages sum to ${suma}, must be exactly 100`
    );
  }
}

/**
 * Applies manual attribution overrides to a map of file attributions
 * Files with overrides in configuration completely replace heuristic estimates
 *
 * **Validates: Requirements 2.3 (manual override application)**
 *
 * @param atribuciones - Map of file path to estimated attribution
 * @param sobrescrituras - Array of manual overrides from configuration
 * @returns New map with overrides applied
 */
export function aplicarSobrescrituras(
  atribuciones: Map<string, AtribuciónEstimada>,
  sobrescrituras: SobrescrituraDeAtribución[]
): Map<string, AtribuciónEstimada> {
  const resultado = new Map(atribuciones);
  let aplicadas = 0;

  for (const override of sobrescrituras) {
    const { archivo, códigoDeFundador, códigoAsistidoPorIA, códigoDeScaffolding } = override;

    // Check if file exists in attributions map (normalize paths)
    const claveExistente = encontrarClaveDelArchivo(resultado, archivo);

    if (claveExistente) {
      resultado.set(claveExistente, {
        códigoDeFundador,
        códigoAsistidoPorIA,
        códigoDeScaffolding,
      });
      aplicadas++;
      console.debug(`[Attribution] Sobrescritura aplicada para ${archivo}`);
    } else {
      console.warn(`[Attribution] Archivo en sobrescritura no encontrado: ${archivo}`);
    }
  }

  console.info(`[Attribution] ✅ ${aplicadas}/${sobrescrituras.length} sobrescrituras aplicadas`);
  return resultado;
}

/**
 * Finds a file key in the map accounting for path normalization differences
 * Handles case-insensitive matching and forward/backward slash conversion
 *
 * @param map - Map of file paths to attributions
 * @param archivoABuscar - File path to search for
 * @returns Exact key from map if found, null otherwise
 */
function encontrarClaveDelArchivo(
  map: Map<string, AtribuciónEstimada>,
  archivoABuscar: string
): string | null {
  // Normalize paths (forward slashes, lowercase for comparison)
  const normalizado = normalizarRuta(archivoABuscar);

  for (const clave of map.keys()) {
    if (normalizarRuta(clave) === normalizado) {
      return clave;
    }
  }

  return null;
}

/**
 * Normalizes file path for comparison
 * Converts backslashes to forward slashes, removes leading/trailing whitespace
 *
 * @param ruta - File path to normalize
 * @returns Normalized path
 */
function normalizarRuta(ruta: string): string {
  return ruta.replace(/\\/g, '/').trim().toLowerCase();
}

/**
 * Builds a summary of which files have manual overrides
 * Useful for logging and validation
 *
 * @param sobrescrituras - Array of manual overrides
 * @returns Summary string
 */
export function generarResumenDeOverrides(sobrescrituras: SobrescrituraDeAtribución[]): string {
  if (sobrescrituras.length === 0) {
    return 'No manual attribution overrides configured';
  }

  const líneas = [
    `Manual Attribution Overrides (${sobrescrituras.length} files):`,
    ...sobrescrituras.map((s) => {
      return `  - ${s.archivo}: ${s.códigoDeFundador}% founder, ${s.códigoAsistidoPorIA}% IA, ${s.códigoDeScaffolding}% scaffolding`;
    }),
  ];

  return líneas.join('\n');
}
