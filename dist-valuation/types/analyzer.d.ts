/**
 * Tipos para el módulo Analizador
 * Define las estructuras de datos para análisis de complejidad, dependencias y tecnologías
 */
/**
 * Lenguajes de programación soportados
 */
export declare enum Lenguaje {
    TypeScript = "TypeScript",
    JavaScript = "JavaScript",
    Rust = "Rust",
    Python = "Python",
    SQL = "SQL",
    YAML = "YAML"
}
/**
 * Métricas de complejidad del código
 */
export interface MétricasDeComplejidad {
    /** Complejidad ciclomática promedio */
    ciclomática: number;
    /** Número total de líneas de código */
    líneas: number;
    /** Número de archivos analizados */
    archivos: number;
}
/**
 * Métrica de Líneas Significativas de Código (SLOC) por lenguaje
 */
export interface SLOCPorLenguaje {
    /** Lenguaje de programación */
    lenguaje: Lenguaje | string;
    /** Líneas Significativas de Código */
    sloc: number;
    /** Cantidad de archivos */
    archivos: number;
}
/**
 * Grafo de dependencias entre paquetes
 */
export interface GrafoDeDependencias {
    /** Lista de paquetes/módulos identificados */
    paquetes: string[];
    /** Versiones de cada paquete */
    versiones: {
        [paquete: string]: string;
    };
    /** Tipo de grafo: directo, transitivo, etc. */
    tipo: "directo" | "transitivo" | "completo";
}
/**
 * Inventario de tecnologías utilizadas en el proyecto
 */
export interface InventarioDeTecnologías {
    /** Frameworks detectados (ej: React, Express, Django) */
    frameworks: string[];
    /** Librerías y dependencias principales */
    librerías: string[];
    /** Patrones de arquitectura identificados */
    patrones: string[];
}
