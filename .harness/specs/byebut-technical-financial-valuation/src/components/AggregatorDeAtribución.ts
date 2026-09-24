/**
 * Aggregator for attribution data by module
 * Calculates weighted averages by SLOC for each language
 */

import type { 
  ResumenDeAtribución, 
  FilasDelResumenPorLenguaje,
  AtribuciónEstimada 
} from '../types/attribution';
import type { InfoDelArchivo } from '../types/scanner';

/**
 * Aggregate attribution data by module, calculating weighted averages by SLOC
 * 
 * **Validates: Requirements 2.5** (tabla de resumen de atribución)
 * 
 * @param archivos Array of files with attribution data
 * @returns Summary of attribution aggregated by language with weighted averages
 * 
 * @example
 * ```typescript
 * const archivos: InfoDelArchivo[] = [
 *   {
 *     ruta: 'src/utils.ts',
 *     lenguaje: Lenguaje.TypeScript,
 *     sloc: 100,
 *     atribución: {
 *       códigoDeFundador: 70,
 *       códigoAsistidoPorIA: 20,
 *       códigoDeScaffolding: 10
 *     }
 *   }
 * ];
 * 
 * const resumen = agregarAtribuciónPorMódulo(archivos);
 * // Result includes table with language breakdown and weighted averages
 * ```
 */
export function agregarAtribuciónPorMódulo(
  archivos: InfoDelArchivo[]
): ResumenDeAtribución {
  // Validate input
  if (!archivos || archivos.length === 0) {
    return crearResumenVacío();
  }

  // Group files by language
  const archivosPorLenguaje = agruparPorLenguaje(archivos);

  // Calculate aggregated data for each language
  const tabla: FilasDelResumenPorLenguaje[] = [];
  let totalSLOCGlobal = 0;
  let slocDeFundadorGlobal = 0;
  let slocAsistidoPorIAGlobal = 0;
  let slocDeScaffoldingGlobal = 0;

  for (const [lenguaje, archivosDelLenguaje] of archivosPorLenguaje.entries()) {
    const fila = calcularFilaPorLenguaje(lenguaje, archivosDelLenguaje);
    tabla.push(fila);

    // Accumulate global totals
    totalSLOCGlobal += fila.totalSLOC;
    slocDeFundadorGlobal += fila.slocDeFundador;
    slocAsistidoPorIAGlobal += fila.slocAsistidoPorIA;
    slocDeScaffoldingGlobal += fila.slocDeScaffolding;
  }

  // Calculate global weighted averages
  const porcentajeFundadorGlobal = 
    totalSLOCGlobal > 0 
      ? (slocDeFundadorGlobal / totalSLOCGlobal) * 100 
      : 0;

  const porcentajeAsistidoPorIAGlobal = 
    totalSLOCGlobal > 0 
      ? (slocAsistidoPorIAGlobal / totalSLOCGlobal) * 100 
      : 0;

  const porcentajeScaffoldingGlobal = 
    totalSLOCGlobal > 0 
      ? (slocDeScaffoldingGlobal / totalSLOCGlobal) * 100 
      : 0;

  // Validate that percentages sum to ~100%
  const sumaGlobal = 
    porcentajeFundadorGlobal + 
    porcentajeAsistidoPorIAGlobal + 
    porcentajeScaffoldingGlobal;

  // Allow small floating point error (±0.01%)
  if (Math.abs(sumaGlobal - 100) > 0.01) {
    console.warn(
      `[ADVERTENCIA] Porcentajes globales suman ${sumaGlobal.toFixed(2)}% ` +
      `(esperado ~100%). Esto puede indicar inconsistencias en datos de atribución.`
    );
  }

  // Build details per file for verification
  const detallesPorArchivo = archivos
    .filter((a): a is InfoDelArchivo & { sloc: number; atribución: AtribuciónEstimada } => !!(a.atribución && a.sloc && a.sloc > 0))
    .map(a => ({
      archivo: a.ruta,
      lenguaje: a.lenguaje,
      sloc: a.sloc,
      atribución: a.atribución
    }));

  return {
    tabla,
    totalSLOCGlobal,
    porcentajeFundadorGlobal,
    porcentajeAsistidoPorIAGlobal,
    porcentajeScaffoldingGlobal,
    archivosAnalizados: archivos.length,
    detallesPorArchivo
  };
}

/**
 * Group files by language for parallel processing
 * 
 * @param archivos Files to group
 * @returns Map of language to files
 */
function agruparPorLenguaje(
  archivos: InfoDelArchivo[]
): Map<string, InfoDelArchivo[]> {
  const mapa = new Map<string, InfoDelArchivo[]>();

  for (const archivo of archivos) {
    const lenguaje = archivo.lenguaje;
    
    if (!mapa.has(lenguaje)) {
      mapa.set(lenguaje, []);
    }
    
    mapa.get(lenguaje)!.push(archivo);
  }

  return mapa;
}

/**
 * Calculate aggregated row for a single language
 * Computes weighted averages by SLOC
 * 
 * @param lenguaje Language name
 * @param archivos Files of this language
 * @returns Single row of summary table
 */
function calcularFilaPorLenguaje(
  lenguaje: string,
  archivos: InfoDelArchivo[]
): FilasDelResumenPorLenguaje {
  let totalSLOC = 0;
  let slocDeFundador = 0;
  let slocAsistidoPorIA = 0;
  let slocDeScaffolding = 0;

  // Accumulate SLOC by attribution type
  for (const archivo of archivos) {
    const sloc = archivo.sloc ?? 0;
    
    if (sloc <= 0) {
      continue; // Skip files with no code
    }

    const atribución = archivo.atribución;
    if (!atribución) {
      continue; // Skip files without attribution data
    }

    totalSLOC += sloc;

    // Calculate SLOC contribution for each attribution type
    slocDeFundador += (sloc * atribución.códigoDeFundador) / 100;
    slocAsistidoPorIA += (sloc * atribución.códigoAsistidoPorIA) / 100;
    slocDeScaffolding += (sloc * atribución.códigoDeScaffolding) / 100;
  }

  // Calculate percentages
  const porcentajeFundador = totalSLOC > 0 
    ? (slocDeFundador / totalSLOC) * 100 
    : 0;

  const porcentajeAsistidoPorIA = totalSLOC > 0 
    ? (slocAsistidoPorIA / totalSLOC) * 100 
    : 0;

  const porcentajeScaffolding = totalSLOC > 0 
    ? (slocDeScaffolding / totalSLOC) * 100 
    : 0;

  return {
    lenguaje,
    totalSLOC: Math.round(totalSLOC),
    slocDeFundador: Math.round(slocDeFundador),
    slocAsistidoPorIA: Math.round(slocAsistidoPorIA),
    slocDeScaffolding: Math.round(slocDeScaffolding),
    porcentajeFundador: parseFloat(porcentajeFundador.toFixed(2)),
    porcentajeAsistidoPorIA: parseFloat(porcentajeAsistidoPorIA.toFixed(2)),
    porcentajeScaffolding: parseFloat(porcentajeScaffolding.toFixed(2))
  };
}

/**
 * Create empty summary for zero files
 * 
 * @returns Empty attribution summary
 */
function crearResumenVacío(): ResumenDeAtribución {
  return {
    tabla: [],
    totalSLOCGlobal: 0,
    porcentajeFundadorGlobal: 0,
    porcentajeAsistidoPorIAGlobal: 0,
    porcentajeScaffoldingGlobal: 0,
    archivosAnalizados: 0,
    detallesPorArchivo: []
  };
}
