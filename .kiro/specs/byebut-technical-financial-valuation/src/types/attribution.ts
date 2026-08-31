/**
 * Type definitions for code attribution analysis
 */

/**
 * Estimated code attribution breakdown by origin
 * Percentages should sum to 100% or very close
 */
export interface AtribuciónEstimada {
  /** Percentage of code written directly by founder/team */
  códigoDeFundador: number; // 0-100

  /** Percentage of code generated with IA assistance */
  códigoAsistidoPorIA: number; // 0-100

  /** Percentage of boilerplate/scaffolding code */
  códigoDeScaffolding: number; // 0-100
}

/**
 * Git metadata for a file
 */
export interface MetadatosDeGit {
  /** File path */
  ruta: string;

  /** Primary author (most commits) */
  autorPrincipal: string;

  /** Percentage of lines attributed to primary author via blame */
  porcentajeDelAutorPrincipal: number; // 0-100

  /** Recent commits (last 2-3 weeks) with potential IA patterns */
  commitsRecientes: CommitReciente[];

  /** Whether file has git history */
  tieneHistorico: boolean;
}

/**
 * Recent commit metadata
 */
export interface CommitReciente {
  mensaje: string;
  autor: string;
  fecha: Date;
  patternsDeIA: string[];
}

/**
 * Code style analysis results
 */
export interface AnálisisDeEstiloDeCódigo {
  /** File path */
  ruta: string;

  /** Programming language */
  lenguaje: string;

  /** File content for analysis */
  contenido: string;

  /** Lines with IA markers (comments, error handling) */
  líneasConMarcadoresDeIA: number;

  /** Lines with scaffolding patterns */
  líneasConScaffolding: number;

  /** Detected patterns */
  patronesDetectados: PatrónesDetectados;
}

/**
 * Detected code patterns
 */
export interface PatrónesDetectados {
  /** IA-related patterns found */
  ia: string[];

  /** Scaffolding patterns found */
  scaffolding: string[];

  /** Human-written patterns found */
  human: string[];
}

/**
 * Git-based attribution result
 */
export interface ResultadoDeAtribuciónGit {
  archivo: string;
  atribución: AtribuciónEstimada;
  confianza: "alta" | "media" | "baja";
  justificación: string;
}

/**
 * Style-based attribution result
 */
export interface ResultadoDeAtribuciónDeEstilo {
  archivo: string;
  atribución: AtribuciónEstimada;
  confianza: "alta" | "media" | "baja";
  justificación: string;
}

/**
 * Manual attribution override from configuration
 */
export interface SobrescrituraDeAtribución {
  /** File path to override */
  archivo: string;

  /** Founder-written percentage (must be 0-100) */
  códigoDeFundador: number;

  /** IA-assisted percentage (must be 0-100) */
  códigoAsistidoPorIA: number;

  /** Scaffolding percentage (must be 0-100) */
  códigoDeScaffolding: number;
}

/**
 * Configuration section for manual attributions
 */
export interface ConfiguraciónDeAtribución {
  /** Array of manual attribution overrides */
  manual: SobrescrituraDeAtribución[];
}

/**
 * Attribution data aggregated by language
 * Shows SLOC breakdown by attribution type for a single language
 */
export interface FilasDelResumenPorLenguaje {
  /** Programming language */
  lenguaje: string;

  /** Total SLOC for this language */
  totalSLOC: number;

  /** SLOC attributed to founder for this language */
  slocDeFundador: number;

  /** SLOC attributed to IA assistance for this language */
  slocAsistidoPorIA: number;

  /** SLOC from scaffolding/boilerplate for this language */
  slocDeScaffolding: number;

  /** Founder percentage (0-100) for this language */
  porcentajeFundador: number;

  /** IA assistance percentage (0-100) for this language */
  porcentajeAsistidoPorIA: number;

  /** Scaffolding percentage (0-100) for this language */
  porcentajeScaffolding: number;
}

/**
 * Complete attribution summary aggregated by module
 * Weighted averages calculated by SLOC for each language
 */
export interface ResumenDeAtribución {
  /** Table of attribution data by language */
  tabla: FilasDelResumenPorLenguaje[];

  /** Total SLOC across all languages */
  totalSLOCGlobal: number;

  /** Global founder percentage (weighted average) */
  porcentajeFundadorGlobal: number;

  /** Global IA assistance percentage (weighted average) */
  porcentajeAsistidoPorIAGlobal: number;

  /** Global scaffolding percentage (weighted average) */
  porcentajeScaffoldingGlobal: number;

  /** Number of files analyzed */
  archivosAnalizados: number;

  /** Detailed attribution data per file for verification */
  detallesPorArchivo?: Array<{
    archivo: string;
    lenguaje: string;
    sloc: number;
    atribución: AtribuciónEstimada;
  }>;
}

/**
 * Statistics about attribution analysis
 * Used for reporting and quality assurance
 */
export interface EstadísticasDeAtribución {
  /** Percentage of files analyzed by method */
  porcentajePorMétodo: Record<'git' | 'estilo' | 'manual' | 'porDefecto', number>;

  /** Percentage of files by confidence level */
  porcentajePorConfianza: Record<'alta' | 'media' | 'baja', number>;

  /** Count of files with risk flags */
  archivosConBanderas: number;
}

/**
 * Attribution assumption result for a single file
 */
export interface SupuestoDeAtribución {
  /** File path */
  archivo: string;

  /** Method used: 'git', 'estilo', 'manual', or 'porDefecto' */
  método: 'git' | 'estilo' | 'manual' | 'porDefecto';

  /** Estimated attribution */
  atribución: AtribuciónEstimada;

  /** Confidence level */
  confianza: 'alta' | 'media' | 'baja';

  /** Reason for high uncertainty flags if any */
  banderasDeAltoRiesgo: string[];

  /** Short explanation of the estimation method */
  justificación: string;
}

/**
 * Complete attribution assumptions report
 */
export interface ReporteDeSupuestos {
  /** Total files analyzed */
  archivosAnalizados: number;

  /** Files with high-confidence attribution */
  archivosConAltaConfianza: number;

  /** Files with medium-confidence attribution */
  archivosConMediaConfianza: number;

  /** Files with low-confidence attribution */
  archivosConBajaConfianza: number;

  /** Per-file assumptions */
  supuestosPorArchivo: SupuestoDeAtribución[];

  /** Overall assumptions document with benchmarks and sources */
  documentoDeSupuestos: string;

  /** Summary statistics */
  estadísticas: EstadísticasDeAtribución;
}
