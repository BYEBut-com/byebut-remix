/**
 * Tipos para el módulo Calculador de Costos
 * Define las estructuras de datos para estimaciones de esfuerzo, costo y deuda técnica
 */

/**
 * Estimaciones de esfuerzo de desarrollo
 */
export interface EstimacionesDeEsfuerzo {
  /** Estimación en personas-mes */
  personasMes: number;
  
  /** Estimación en personas-horas */
  personasHoras: number;
  
  /** Rango de estimación (mínimo, máximo) */
  rango: {
    mínimo: number;
    máximo: number;
  };
}

/**
 * Estimaciones de costo de desarrollo
 */
export interface EstimacionesDeCosto {
  /** Estimación costo bajo */
  bajo: number;
  
  /** Estimación costo medio */
  medio: number;
  
  /** Estimación costo alto */
  alto: number;
  
  /** Moneda utilizada (ej: USD, EUR, ARS) */
  moneda: string;
}

/**
 * Problema de deuda técnica detectado
 */
export interface ProblemaDeDeudaTécnica {
  /** Archivo donde se detectó el problema */
  archivo: string;
  
  /** Número de línea */
  línea: number;
  
  /** Severidad del problema */
  severidad: "crítica" | "alta" | "media" | "baja";
  
  /** Tipo/categoría del problema */
  tipo: string;
  
  /** Descripción del problema */
  descripción: string;
  
  /** Herramienta que lo detectó */
  herramienta: "eslint" | "pylint" | "custom";
  
  /** ID único del problema */
  id?: string;
}

/**
 * Análisis de deuda técnica acumulada
 */
export interface AnálisisDeDeudaTécnica {
  /** Lista de problemas técnicos identificados */
  problemas: ProblemaDeDeudaTécnica[];
  
  /** Costo estimado de resolución en moneda base */
  costo: number;
  
  /** Tiempo estimado de resolución en días */
  días: number;
}

/**
 * Costos de infraestructura y servicios
 */
export interface CostosDeInfraestructura {
  /** Costo mensual total */
  mensual: number;
  
  /** Costo anual total */
  anual: number;
  
  /** Desglose por servicio */
  porServicio: {
    nombre: string;
    mensual: number;
    anual: number;
  }[];
}
