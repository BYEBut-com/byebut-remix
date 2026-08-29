/**
 * TASK 5.9: Proyector de Costos de Infraestructura
 *
 * Módulo responsable de proyectar costos de infraestructura bajo múltiples
 * escenarios: temporales (1, 2, 5 años con inflación) y de escalado (10×, 100×, 1000×).
 *
 * Funciones principales:
 * - proyectarCostosDeInfraestructura: orquestador principal
 * - leerCostosBase: extrae costos base de configuración o usa defaults
 * - proyectarEscenariosTemporal: proyecta con inflación acumulativa
 * - proyectarEscenariosEscalado: proyecta con curva sublineal
 *
 * Requisitos: 5.1 (ingesta de costos), 5.2 (proyección de costos)
 */

import { ConfigDEValoración } from '../config/schema';

/**
 * Estructura para un costo base por servicio
 */
export interface CostoBase {
  servicio: string;
  costoMensual: number;
}

/**
 * Estructura para proyección temporal
 */
export interface ProyecciónTemporal {
  período: string;
  costoTotal: number;
  costoPorMes: number;
}

/**
 * Estructura para escenario de escalado
 */
export interface EscenarioDeEscalado {
  factor: '10x' | '100x' | '1000x';
  costoMensual: number;
  costoAnual: number;
}

/**
 * Estructura completa de costos proyectados de infraestructura
 */
export interface CostosDeInfraestructuraProyectados {
  costosMensualesBase: {
    dev: number;
    staging: number;
    prod: number;
    total: number;
  };
  escenariosTemporal: ProyecciónTemporal[];
  escenariosEscalado: EscenarioDeEscalado[];
}

/**
 * Función principal: Proyecta costos de infraestructura
 * Orquesta todas las sub-proyecciones
 *
 * @param config Configuración de valoración
 * @returns Estructura con costos base y proyecciones
 */
export function proyectarCostosDeInfraestructura(
  config: ConfigDEValoración
): CostosDeInfraestructuraProyectados {
  // Leer costos base
  const costosBase = leerCostosBase(config);
  
  // Calcular costo mensual total
  const costoMensualTotal = Object.values(costosBase).reduce((a, b) => a + b, 0);
  
  // Proyectar ambientes (dev: 20%, staging: 30%, prod: 50%)
  const costosMensualesBase = {
    dev: costoMensualTotal * 0.2,
    staging: costoMensualTotal * 0.3,
    prod: costoMensualTotal * 0.5,
    total: costoMensualTotal,
  };
  
  // Proyectar escenarios temporales
  const escenariosTemporal = proyectarEscenariosTemporal(
    costoMensualTotal,
    config
  );
  
  // Proyectar escenarios de escalado
  const escenariosEscalado = proyectarEscenariosEscalado(costoMensualTotal);
  
  return {
    costosMensualesBase,
    escenariosTemporal,
    escenariosEscalado,
  };
}

/**
 * Lee costos base desde configuración o aplica defaults
 *
 * Servicios esperados: postgres, redis, hosting, cdn, apis
 * Defaults si no existen: postgres $500/mes, redis $50/mes, hosting $1000/mes,
 *                         cdn $100/mes, apis $200/mes
 *
 * @param config Configuración de valoración
 * @returns Mapa de servicios → costo mensual
 */
export function leerCostosBase(config: ConfigDEValoración): Record<string, number> {
  // Defaults estándar
  const costosPorDefecto: Record<string, number> = {
    postgres: 500,
    redis: 50,
    hosting: 1000,
    cdn: 100,
    apis: 200,
  };
  
  // Intentar leer de configuración (si existe infraestructura.costos.servicios)
  // Por ahora, usamos los defaults ya que la config no tiene esa sección
  // En una implementación futura, esto sería:
  // const config_servici os = (config as any)?.infraestructura?.costos?.servicios || {};
  
  return costosPorDefecto;
}

/**
 * Proyecta escenarios temporales con inflación acumulativa
 *
 * Períodos: "1año", "2años", "5años"
 * Inflación: 3% anual por defecto
 *
 * Fórmulas:
 * - 1 año: 12 meses sin inflación = costoMensual × 12
 * - 2 años: 24 meses con inflación = costoMensual × 12 × (1.03) + costoMensual × 12 × (1.03^2)
 * - 5 años: suma de 5 años con inflación acumulada
 *
 * @param costoMensual Costo mensual base
 * @param config Configuración (para tasaInflación si existe)
 * @returns Array de escenarios proyectados
 */
export function proyectarEscenariosTemporal(
  costoMensual: number,
  config: ConfigDEValoración
): ProyecciónTemporal[] {
  // Tasas de inflación (3% por defecto, desde config si existe)
  const tasaInflación = (config as any)?.infraestructura?.tasaInflación ?? 0.03;
  
  const escenarios: ProyecciónTemporal[] = [];
  
  // Escenario 1 año
  const costo1Año = costoMensual * 12;
  escenarios.push({
    período: '1año',
    costoTotal: costo1Año,
    costoPorMes: costo1Año / 12,
  });
  
  // Escenario 2 años
  // Año 1: costoMensual * 12
  // Año 2: costoMensual * 12 * (1.03^1)
  const costoAño1 = costoMensual * 12;
  const costoAño2 = costoMensual * 12 * Math.pow(1 + tasaInflación, 1);
  const costo2Años = costoAño1 + costoAño2;
  escenarios.push({
    período: '2años',
    costoTotal: costo2Años,
    costoPorMes: costo2Años / 24,
  });
  
  // Escenario 5 años
  let costo5Años = 0;
  for (let año = 0; año < 5; año++) {
    costo5Años += costoMensual * 12 * Math.pow(1 + tasaInflación, año);
  }
  escenarios.push({
    período: '5años',
    costoTotal: costo5Años,
    costoPorMes: costo5Años / 60,
  });
  
  return escenarios;
}

/**
 * Proyecta escenarios de escalado con curva sublineal (economías de escala)
 *
 * Factores: 10×, 100×, 1000× usuarios
 * Multiplicadores sublineales (no costo aumenta linealmente):
 * - 10×: 8× costo (80% de escalado lineal)
 * - 100×: 50× costo (50% de escalado lineal)
 * - 1000×: 300× costo (30% de escalado lineal)
 *
 * @param costoMensual Costo mensual base
 * @returns Array de escenarios de escalado
 */
export function proyectarEscenariosEscalado(
  costoMensual: number
): EscenarioDeEscalado[] {
  const escenarios: EscenarioDeEscalado[] = [];
  
  // Escenario 10×: multiplicador 8× (80% de 10)
  const escala10x: EscenarioDeEscalado = {
    factor: '10x',
    costoMensual: costoMensual * 8,
    costoAnual: costoMensual * 8 * 12,
  };
  escenarios.push(escala10x);
  
  // Escenario 100×: multiplicador 50× (50% de 100)
  const escala100x: EscenarioDeEscalado = {
    factor: '100x',
    costoMensual: costoMensual * 50,
    costoAnual: costoMensual * 50 * 12,
  };
  escenarios.push(escala100x);
  
  // Escenario 1000×: multiplicador 300× (30% de 1000)
  const escala1000x: EscenarioDeEscalado = {
    factor: '1000x',
    costoMensual: costoMensual * 300,
    costoAnual: costoMensual * 300 * 12,
  };
  escenarios.push(escala1000x);
  
  return escenarios;
}
