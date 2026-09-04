/**
 * Tests para TASK 8.2: Esquema de Validación Zod para Configuración de Valoración
 *
 * Valida:
 * - Validación exitosa de configuraciones completas
 * - Rechazo de configuraciones inválidas con mensajes de error apropiados
 * - Valores por defecto se aplican correctamente
 * - Hash de configuración es determinístico y sensible a cambios
 * - Validación segura (safeParse) funciona para entradas no confiables
 */

import { describe, it, expect } from 'vitest';
import {
  validarConfigDEValoración,
  validarConfigDEValoraciónSegura,
  obtenerConfigPredeterminada,
  calcularHashDeConfig,
  ConfigDEValoración
} from './schema';

describe('Esquema de Validación (T8.2)', () => {
  describe('obtenerConfigPredeterminada', () => {
    it('debe retornar una configuración predeterminada válida', () => {
      const configPredeterminada = obtenerConfigPredeterminada();
      
      // Verificar estructura básica
      expect(configPredeterminada).toBeDefined();
      expect(configPredeterminada.tasasDEDesarrollador).toBeDefined();
      expect(configPredeterminada.tasasDEDesarrollador.latAm).toBeDefined();
      expect(configPredeterminada.tasasDEDesarrollador.latAm.medio).toBeGreaterThan(0);
      
      expect(configPredeterminada.parámetrosDECOCOMO).toBeDefined();
      expect(configPredeterminada.parámetrosDECOCOMO.a).toBeGreaterThan(0);
      expect(configPredeterminada.parámetrosDECOCOMO.b).toBeGreaterThanOrEqual(0.9);
      
      expect(configPredeterminada.dcfAssumptions).toBeDefined();
      expect(configPredeterminada.dcfAssumptions.crecimientoDERevenue).toBeDefined();
    });

    it('la configuración predeterminada debe ser válida según el esquema', () => {
      const configPredeterminada = obtenerConfigPredeterminada();
      
      // Debe pasar validación sin errores
      const resultado = validarConfigDEValoraciónSegura(configPredeterminada);
      expect(resultado.éxito).toBe(true);
      expect(resultado.errores).toBeUndefined();
    });
  });

  describe('validarConfigDEValoración', () => {
    it('debe aceptar una configuración completa válida', () => {
      const configCompleta = obtenerConfigPredeterminada();
      
      const resultado = validarConfigDEValoración(configCompleta);
      expect(resultado).toEqual(configCompleta); // Devolver los mismos datos validados
    });

    it('debe aplicar valores por defecto a campos faltantes', () => {
      // Configuración mínima sin campos opcionales
      const configMínima = {
        tasasDEDesarrollador: {
          latAm: { bajo: 40, medio: 50, alto: 60 },
          us: { bajo: 100, medio: 130, alto: 170 },
          eu: { bajo: 90, medio: 120, alto: 160 }
        }
      } as any; // Simular entrada parcial

      const resultado = validarConfigDEValoración(configMínima);
      
      // Debe tener todos los campos con valores por defecto aplicados
      expect(resultado.parámetrosDECOCOMO).toBeDefined();
      expect(resultado.dcfAssumptions).toBeDefined();
      expect(resultado.technicalDebtRates).toBeDefined();
    });

    it('debe rechazar tarifas de desarrollador negativas', () => {
      const configInvalida = {
        ...obtenerConfigPredeterminada(),
        tasasDEDesarrollador: {
          latAm: { bajo: -10, medio: 50, alto: 60 }, // Valor negativo
          us: { bajo: 100, medio: 130, alto: 170 },
          eu: { bajo: 90, medio: 120, alto: 160 }
        }
      };

      expect(() => validarConfigDEValoración(configInvalida)).toThrow();
    });

    it('debe rechazar parámetros COCOMO fuera de rango', () => {
      const configInvalida = {
        ...obtenerConfigPredeterminada(),
        parámetrosDECOCOMO: {
          a: -1.0, // Parámetro A negativo
          b: 0.5   // Parámetro B menor a 0.9
        }
      };

      expect(() => validarConfigDEValoración(configInvalida)).toThrow();
    });
  });

  describe('validarConfigDEValoraciónSegura', () => {
    it('debe retornar éxito:true para config válida', () => {
      const configCompleta = obtenerConfigPredeterminada();
      
      const resultado = validarConfigDEValoraciónSegura(configCompleta);
      expect(resultado.éxito).toBe(true);
      expect(resultado.datos).toEqual(configCompleta);
      expect(resultado.errores).toBeUndefined();
    });

    it('debe retornar éxito:false para config inválida', () => {
      const configInvalida = {
        tasasDEDesarrollador: {
          latAm: { bajo: -10, medio: -20, alto: -30 } // Todos negativos
        }
      };

      const resultado = validarConfigDEValoraciónSegura(configInvalida);
      expect(resultado.éxito).toBe(false);
      expect(resultado.errores).toBeDefined();
      expect(resultado.datos).toBeUndefined();
    });

    it('debe incluir mensajes de error detallados', () => {
      const configInvalida = {
        tasasDEDesarrollador: {
          latAm: { bajo: -10, medio: 0, alto: 60 }
        }
      };

      const resultado = validarConfigDEValoraciónSegura(configInvalida);
      expect(resultado.éxito).toBe(false);
      expect(resultado.errores?.issues).toBeDefined();
      expect(resultado.errores?.issues.length).toBeGreaterThan(0);
      
      // Verificar que el mensaje de error menciona "positiva"
      const mensajes = resultado.errores!.issues.map(issue => issue.message).join(' ');
      expect(mensajes).toContain('positiva'); // Mensaje de Zod
    });
  });

  describe('calcularHashDeConfig', () => {
    it('debe generar un hash SHA-256 de 64 caracteres', () => {
      const config = obtenerConfigPredeterminada();
      const hash = calcularHashDeConfig(config);
      
      expect(hash).toHaveLength(64); // SHA-256 en hex
      expect(hash).toMatch(/^[a-f0-9]{64}$/); // Formato hex
    });

    it('debe ser determinístico (misma configuración → mismo hash)', () => {
      const config = obtenerConfigPredeterminada();
      const hash1 = calcularHashDeConfig(config);
      const hash2 = calcularHashDeConfig(config);
      
      expect(hash1).toBe(hash2);
    });

    it('debe ser sensible a cambios (config diferente → hash diferente)', () => {
      const config1 = obtenerConfigPredeterminada();
      const config2 = {
        ...config1,
        parámetrosDECOCOMO: {
          ...config1.parámetrosDECOCOMO,
          a: config1.parámetrosDECOCOMO.a + 0.1 // Cambio pequeño
        }
      };

      const hash1 = calcularHashDeConfig(config1);
      const hash2 = calcularHashDeConfig(config2);
      
      expect(hash1).not.toBe(hash2);
    });

    it('debe ser insensible al orden de propiedades', () => {
      // Crear configuración con propiedades en diferente orden
      const configOrdenada = obtenerConfigPredeterminada();
      const configDesordenada = {
        ...configOrdenada,
        dcfAssumptions: configOrdenada.dcfAssumptions,
        parámetrosDECOCOMO: configOrdenada.parámetrosDECOCOMO,
        tasasDEDesarrollador: configOrdenada.tasasDEDesarrollador
      } as ConfigDEValoración;

      const hashOrdenada = calcularHashDeConfig(configOrdenada);
      const hashDesordenada = calcularHashDeConfig(configDesordenada);
      
      expect(hashOrdenada).toBe(hashDesordenada); // Debería ser el mismo porque ordena internamente
    });
  });
});