/**
 * Integration Test: ProyectorDeCostosInfra
 *
 * Tests the complete workflow of the projection system
 * with realistic data flow
 */

import { describe, it, expect } from 'vitest';
import {
  proyectarCostosDeInfraestructura,
  leerCostosBase,
  proyectarEscenariosTemporal,
  proyectarEscenariosEscalado,
} from '../components/ProyectorDeCostosInfra';
import { obtenerConfigPredeterminada } from '../config/schema';

describe('ProyectorDeCostosInfra - Integration Tests', () => {
  it('flujo completo: leer → temporal → escalado', () => {
    // Paso 1: Obtener configuración
    const config = obtenerConfigPredeterminada();
    
    // Paso 2: Leer costos base
    const costos = leerCostosBase(config);
    const totalMensual = Object.values(costos).reduce((a, b) => a + b, 0);
    
    expect(totalMensual).toBe(1850);
    
    // Paso 3: Proyectar escenarios temporales
    const escenariosTempo = proyectarEscenariosTemporal(totalMensual, config);
    expect(escenariosTempo).toHaveLength(3);
    expect(escenariosTempo[0].período).toBe('1año');
    expect(escenariosTempo[1].período).toBe('2años');
    expect(escenariosTempo[2].período).toBe('5años');
    
    // Paso 4: Proyectar escenarios de escalado
    const escenariosEscalado = proyectarEscenariosEscalado(totalMensual);
    expect(escenariosEscalado).toHaveLength(3);
    expect(escenariosEscalado[0].factor).toBe('10x');
    expect(escenariosEscalado[1].factor).toBe('100x');
    expect(escenariosEscalado[2].factor).toBe('1000x');
    
    // Paso 5: Ejecutar orquestador principal
    const resultado = proyectarCostosDeInfraestructura(config);
    
    // Verificaciones finales
    expect(resultado.costosMensualesBase.total).toBe(1850);
    expect(resultado.escenariosTemporal).toHaveLength(3);
    expect(resultado.escenariosEscalado).toHaveLength(3);
  });

  it('consistencia: escalados > base pero < lineal', () => {
    const config = obtenerConfigPredeterminada();
    const costos = leerCostosBase(config);
    const totalMensual = Object.values(costos).reduce((a, b) => a + b, 0);
    
    const escenariosEscalado = proyectarEscenariosEscalado(totalMensual);
    
    // 10x: debe ser > base pero < 10× base (lineal)
    expect(escenariosEscalado[0].costoMensual).toBeGreaterThan(totalMensual);
    expect(escenariosEscalado[0].costoMensual).toBeLessThan(totalMensual * 10);
    
    // 100x: debe ser > 10x pero < 100× base
    expect(escenariosEscalado[1].costoMensual).toBeGreaterThan(escenariosEscalado[0].costoMensual);
    expect(escenariosEscalado[1].costoMensual).toBeLessThan(totalMensual * 100);
    
    // 1000x: debe ser > 100x pero < 1000× base
    expect(escenariosEscalado[2].costoMensual).toBeGreaterThan(escenariosEscalado[1].costoMensual);
    expect(escenariosEscalado[2].costoMensual).toBeLessThan(totalMensual * 1000);
  });

  it('distribución de ambientes suma al total', () => {
    const config = obtenerConfigPredeterminada();
    const resultado = proyectarCostosDeInfraestructura(config);
    const base = resultado.costosMensualesBase;
    
    // Suma de dev, staging, prod debe aproximarse al total
    const suma = base.dev + base.staging + base.prod;
    expect(suma).toBeCloseTo(base.total, 1);
  });

  it('proyecciones temporales validan monotonía y conversión', () => {
    const config = obtenerConfigPredeterminada();
    const costoMensual = 2000;
    const escenarios = proyectarEscenariosTemporal(costoMensual, config);
    
    // Verificar monotonicidad
    expect(escenarios[0].costoTotal).toBeLessThanOrEqual(escenarios[1].costoTotal);
    expect(escenarios[1].costoTotal).toBeLessThanOrEqual(escenarios[2].costoTotal);
    
    // Verificar conversión de unidades
    expect(escenarios[0].costoPorMes).toBeCloseTo(escenarios[0].costoTotal / 12, 1);
    expect(escenarios[1].costoPorMes).toBeCloseTo(escenarios[1].costoTotal / 24, 1);
    expect(escenarios[2].costoPorMes).toBeCloseTo(escenarios[2].costoTotal / 60, 1);
  });

  it('valores esperados para caso de uso real (1850 base mensual)', () => {
    const config = obtenerConfigPredeterminada();
    const resultado = proyectarCostosDeInfraestructura(config);
    const base = resultado.costosMensualesBase.total;
    
    // Esperados para 1850/mes
    expect(base).toBe(1850);
    
    // Escenarios temporales esperados (aproximados)
    // 1 año: 1850 * 12 = 22200
    expect(resultado.escenariosTemporal[0].costoTotal).toBeCloseTo(22200, -2);
    
    // 2 años con inflación 3%
    // Año 1: 22200, Año 2: 22200 * 1.03 = 22866, Total: 45066
    expect(resultado.escenariosTemporal[1].costoTotal).toBeGreaterThan(44000);
    expect(resultado.escenariosTemporal[1].costoTotal).toBeLessThan(47000);
    
    // 5 años con inflación
    expect(resultado.escenariosTemporal[2].costoTotal).toBeGreaterThan(110000);
    expect(resultado.escenariosTemporal[2].costoTotal).toBeLessThan(120000);
    
    // Escenarios de escalado esperados
    // 10x: 1850 * 8 = 14800
    expect(resultado.escenariosEscalado[0].costoMensual).toBe(14800);
    
    // 100x: 1850 * 50 = 92500
    expect(resultado.escenariosEscalado[1].costoMensual).toBe(92500);
    
    // 1000x: 1850 * 300 = 555000
    expect(resultado.escenariosEscalado[2].costoMensual).toBe(555000);
  });
});
