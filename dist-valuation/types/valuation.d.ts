/**
 * Tipos para el módulo Motor de Valoración
 * Define las estructuras de datos para métodos de valoración empresarial
 */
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
 * Cálculo de Costo de Reposición menos Depreciación
 */
export interface CostoDeReposiciónNuevoMenosDepreciación {
    /** Costo de Reposición Nuevo calculado */
    rcn: number;
    /** Depreciación acumulada */
    depreciación: number;
    /** Resultado: RCN - Depreciación */
    resultado: number;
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
