/**
 * Tipos para el módulo Scanner
 * Define las estructuras de datos para análisis de archivos y módulos
 */

export enum Lenguaje {
  TypeScript = 'typescript',
  JavaScript = 'javascript',
  Rust = 'rust',
  Python = 'python',
  SQL = 'sql',
  Configuración = 'config',
}

/**
 * Información sobre un archivo individual
 */
export interface InfoDelArchivo {
  /** Ruta relativa del archivo desde la raíz */
  ruta: string;
  
  /** Ruta completa absoluta del archivo */
  rutaCompleta?: string;
  
  /** Lenguaje de programación detectado */
  lenguaje: Lenguaje;
  
  /** Tamaño del archivo en bytes */
  tamaño: number;
  
  /** Fecha de creación */
  creado?: Date;
  
  /** Fecha de última modificación */
  modificado?: Date;
  
  /** Líneas Significativas de Código */
  sloc?: number;
  
  /** Complejidad ciclomática */
  complejidadCiclomática?: number;
}

/**
 * Resumen de estadísticas del escaneo
 */
export interface ResumenDeEscaneo {
  /** Total de archivos encontrados */
  totalArchivos: number;
  
  /** Tamaño total en bytes */
  totalTamaño: number;
  
  /** Desglose de archivos por lenguaje */
  archivoPorLenguaje: Record<Lenguaje, number>;
  
  /** Patrones de exclusión aplicados */
  exclusionesAplicadas: string[];
}

/**
 * Inventario completo de archivos del proyecto
 */
export interface InventarioDeArchivos {
  /** Lista de todos los archivos analizados */
  archivos: InfoDelArchivo[];
  
  /** Resumen agregado */
  resumen?: ResumenDeEscaneo;
  
  /** Total de archivos */
  totalArchivos: number;
  
  /** Total de SLOC */
  totalSLOC: number;
  
  /** Tamaño total en bytes */
  totalTamaño: number;
  
  /** Total de errores */
  totalErrores?: number;
}

/**
 * Estadísticas de un módulo
 */
export interface EstadísticasDelMódulo {
  /** Total de archivos en el módulo */
  total: number;
  
  /** Desglose de archivos por lenguaje */
  porLenguaje: Record<string, number>;
  
  /** Tamaño total en bytes */
  tamaño: number;
}

/**
 * Información sobre un módulo del proyecto
 */
export interface Módulo {
  /** Nombre descriptivo del módulo */
  nombre: "landing-next" | "server" | "rust-sidecar" | "device-agent" | "supabase" | ".kiro" | "otros";
  
  /** Ruta del directorio del módulo */
  raíz: string;
  
  /** Lista de archivos que componen el módulo */
  archivos: InfoDelArchivo[];
  
  /** Estadísticas del módulo */
  estadísticas: EstadísticasDelMódulo;
}
