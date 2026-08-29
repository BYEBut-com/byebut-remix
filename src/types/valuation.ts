/**
 * Tipos para el módulo Motor de Valoración
 * Define las estructuras de datos para métodos de valoración empresarial
 */

/**
 * Datos de obsolescencia para el cálculo RCNLD
 */
export interface DatosDeObsolescencia {
  /** Tasa de obsolescencia (0.10 a 0.30) */
  tasaDeObsolescencia: number;
  
  /** Justificación de la tasa */
  justificación: string;
  
  /** Tipo de módulo para determinar tasa por defecto */
  tipoDeModulo?: 'frontend' | 'backend' | 'rust' | 'python' | 'database' | 'otro';
}

/**
 * Cálculo de Costo de Reposición Nuevo (CRN)
 */
export interface CostoDeReposiciónNuevo {
  /** Costo total de reposición */
  total: number;
  
  /** Desglose por componentes */
  desglose: {
    desarrollo: number;
    infraestructura: number;
    testing: number;
    documentación: number;
  };
}

/**
 * Datos de obsolescencia para el cálculo RCNLD
 */
export interface DatosDeObsolescencia {
  /** Tasa de obsolescencia (0.10 a 0.30) */
  tasaDeObsolescencia: number;
  
  /** Justificación de la tasa */
  justificación: string;
  
  /** Tipo de módulo para determinar tasa por defecto */
  tipoDeModulo?: 'frontend' | 'backend' | 'rust' | 'python' | 'database' | 'otro';
}

/**
 * Cálculo de Costo de Reposición menos Depreciación
 */
export interface CostoDeReposiciónNuevoMenosDepreciación {
  /** Costo de Reposición Nuevo base */
  rcn: CostoDeReposiciónNuevo;
  
  /** Costo de deuda técnica a remediar */
  costoDEDeudaTécnica: number;
  
  /** Tasa de obsolescencia aplicada (0.10 a 0.30) */
  tasaDeObsolescencia: number;
  
  /** Monto en unidades monetarias de obsolescencia */
  montoDeObsolescencia: number;
  
  /** RCNLD final: RCN - Obsolescencia + DeudaTécnica */
  rcnld: {
    bajo: number;
    medio: number;
    alto: number;
  };
  
  /** Justificación y explicación de los cálculos */
  justificación: string;
}

/**
 * Análisis de Flujo de Caja Descontado (DCF)
 */
export interface FlujoDeCajaDescontado {
  /** Proyecciones anuales (en años) */
  años: {
    año: number;
    flujo: number;
  }[];
  
  /** Tasas de descuento aplicadas */
  tasas: {
    año: number;
    tasa: number;
  }[];
  
  /** Valor Presente Neto (VPN) */
  vpm: number;
  
  /** Valor terminal descontado */
  terminal: number;
}

/**
 * Valoración usando el método Berkus
 */
export interface ValoraciónDEBerkus {
  /** Factores evaluados en la valoración */
  factores: {
    nombre: string;
    puntuación: number;
    peso: number;
  }[];
  
  /** Puntaje total acumulado */
  puntaje: number;
  
  /** Valoración total en moneda base */
  total: number;
}

/**
 * Valoración usando el método Scorecard
 */
export interface ValoraciónDeScorecard {
  /** Valoración base de mercado comparable */
  baseline: number;
  
  /** Factores de ajuste aplicados */
  factores: {
    nombre: string;
    porcentaje: number;
  }[];
  
  /** Ajuste total calculado */
  ajuste: number;
  
  /** Valoración total resultante */
  total: number;
}
