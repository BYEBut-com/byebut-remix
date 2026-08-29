/**
 * Tests para TASK 8.3: Cargador de Configuración
 *
 * Valida:
 * - Carga exitosa de archivos YAML válidos
 * - Aplicación correcta de valores por defecto
 * - Manejo de errores descriptivo para configuración inválida
 * - Sobrescrituras parciales funcionan correctamente
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import {
  cargarConfiguración,
  leerArchivoYAML,
  aplicarValoresDefecto,
  cargarConfiguracióConFallback,
  ErrorDeCargaDEConfiguración,
} from './loader';
import { obtenerConfigPredeterminada, ConfigDEValoración } from './schema';

// Directorio temporal para tests
const directorioTemporal = path.join(__dirname, 'test_configs');

beforeAll(() => {
  // Crear directorio temporal si no existe
  if (!fs.existsSync(directorioTemporal)) {
    fs.mkdirSync(directorioTemporal, { recursive: true });
  }
});

afterAll(() => {
  // Limpiar archivos de test
  if (fs.existsSync(directorioTemporal)) {
    fs.rmSync(directorioTemporal, { recursive: true, force: true });
  }
});

describe('Cargador de Configuración (T8.3)', () => {
  describe('leerArchivoYAML', () => {
    it('debe leer un archivo YAML válido y parsearlo correctamente', () => {
      // Crear archivo YAML temporal
      const rutaYAML = path.join(directorioTemporal, 'test_valid.yaml');
      const contenidoYAML = `
        nombre: "ByeBut"
        versión: "1.0.0"
        números:
          - 1
          - 2
          - 3
      `;
      fs.writeFileSync(rutaYAML, contenidoYAML, 'utf-8');

      // Leer archivo
      const datos = leerArchivoYAML(rutaYAML);

      // Verificar contenido
      expect(datos).toEqual({
        nombre: 'ByeBut',
        versión: '1.0.0',
        números: [1, 2, 3],
      });
    });

    it('debe lanzar error si archivo no existe', () => {
      const rutaNoExistente = path.join(
        directorioTemporal,
        'no_existe.yaml'
      );

      expect(() => leerArchivoYAML(rutaNoExistente)).toThrow(
        ErrorDeCargaDEConfiguración
      );
    });

    it('debe lanzar error si YAML es inválido', () => {
      // Crear archivo YAML inválido
      const rutaYAMLInvalido = path.join(
        directorioTemporal,
        'test_invalid.yaml'
      );
      const contenidoInvalido = `
        clave sin valor:
        [estructura inválida
      `;
      fs.writeFileSync(rutaYAMLInvalido, contenidoInvalido, 'utf-8');

      // Intentar leer
      expect(() => leerArchivoYAML(rutaYAMLInvalido)).toThrow(
        ErrorDeCargaDEConfiguración
      );
    });
  });

  describe('aplicarValoresDefecto', () => {
    it('debe aplicar valores por defecto para campos faltantes', () => {
      // Configuración parcial (solo un campo)
      const configParcial: Partial<ConfigDEValoración> = {
        horasDEPersonMes: 200, // Override del default
      };

      const configCompleta = aplicarValoresDefecto(configParcial);

      // Verificar que tiene valores por defecto
      expect(configCompleta.horasDEPersonMes).toBe(200);
      expect(configCompleta.tasasDEDesarrollador).toBeDefined();
      expect(configCompleta.tasasDEDesarrollador.latAm).toBeDefined();
      expect(configCompleta.parámetrosDECOCOMO).toBeDefined();
    });

    it('debe mantener valores especificados y usar defaults para el resto', () => {
      // Configuración con algunos valores especificados
      const configParcial: Partial<ConfigDEValoración> = {
        tasasDEDesarrollador: {
          latAm: { bajo: 50, medio: 65, alto: 80 },
          us: { bajo: 120, medio: 150, alto: 200 },
          eu: { bajo: 110, medio: 145, alto: 190 },
        },
      };

      const configCompleta = aplicarValoresDefecto(configParcial);

      // Verificar valores especificados
      expect(configCompleta.tasasDEDesarrollador.latAm.bajo).toBe(50);
      expect(configCompleta.tasasDEDesarrollador.latAm.medio).toBe(65);

      // Verificar que se aplicó default para otros campos
      expect(configCompleta.parámetrosDECOCOMO.a).toBe(2.94);
      expect(configCompleta.parámetrosDECOCOMO.b).toBe(1.08);
    });

    it('debe lanzar error si configuración parcial es inválida', () => {
      // Configuración con valores fuera de rango
      const configInvalida: any = {
        parámetrosDECOCOMO: {
          a: -1, // Debe ser positivo
          b: 1.08,
        },
      };

      expect(() => aplicarValoresDefecto(configInvalida)).toThrow(
        ErrorDeCargaDEConfiguración
      );
    });
  });

  describe('cargarConfiguración', () => {
    it('debe cargar configuración válida exitosamente', () => {
      // Crear archivo de configuración válido
      const rutaConfig = path.join(
        directorioTemporal,
        'test_valid_config.yaml'
      );
      const config: ConfigDEValoración = obtenerConfigPredeterminada();
      const contenido = yaml.dump(config);
      fs.writeFileSync(rutaConfig, contenido, 'utf-8');

      // Cargar configuración
      const configCargada = cargarConfiguración(rutaConfig);

      // Verificar que se cargó correctamente
      expect(configCargada.horasDEPersonMes).toBe(152);
      expect(configCargada.tasasDEDesarrollador.latAm.bajo).toBe(45);
    });

    it('debe aplicar valores por defecto cuando campos faltan en YAML', () => {
      // Crear archivo YAML con solo algunos campos
      const rutaConfig = path.join(
        directorioTemporal,
        'test_partial_config.yaml'
      );
      const contenido = `
tasasDEDesarrollador:
  latAm:
    bajo: 50
    medio: 65
    alto: 80
  us:
    bajo: 120
    medio: 150
    alto: 200
  eu:
    bajo: 110
    medio: 145
    alto: 190
      `;
      fs.writeFileSync(rutaConfig, contenido, 'utf-8');

      // Cargar configuración
      const configCargada = cargarConfiguración(rutaConfig);

      // Verificar que se sobrescribieron tasas latAm
      expect(configCargada.tasasDEDesarrollador.latAm.bajo).toBe(50);

      // Verificar que se aplicaron defaults para otros campos
      expect(configCargada.parámetrosDECOCOMO.a).toBe(2.94);
      expect(configCargada.horasDEPersonMes).toBe(152);
    });

    it('debe lanzar error descriptivo si configuración es inválida', () => {
      // Crear archivo con configuración inválida
      const rutaConfig = path.join(
        directorioTemporal,
        'test_invalid_config.yaml'
      );
      const contenido = `
tasasDEDesarrollador:
  latAm:
    bajo: -10      # Error: debe ser positivo
    medio: 60
    alto: 75
  us:
    bajo: 120
    medio: 150
    alto: 200
  eu:
    bajo: 110
    medio: 145
    alto: 190
      `;
      fs.writeFileSync(rutaConfig, contenido, 'utf-8');

      // Intentar cargar configuración
      expect(() => cargarConfiguración(rutaConfig)).toThrow(
        ErrorDeCargaDEConfiguración
      );

      // Verificar que el error incluye mensaje descriptivo
      try {
        cargarConfiguración(rutaConfig);
      } catch (error) {
        expect((error as Error).message).toContain('Validación fallida');
      }
    });

    it('debe incluir ruta del archivo en el error de carga', () => {
      const rutaNoExistente = '/ruta/inexistente/config.yaml';

      try {
        cargarConfiguración(rutaNoExistente);
        fail('Debería haber lanzado un error');
      } catch (error) {
        // La ruta se resuelve a absoluta, así que solo verificar que contiene una ruta
        expect((error as Error).message).toContain('Error al cargar configuración');
        expect((error as Error).message).toContain('config.yaml');
      }
    });

    it('debe validar rangos de valores (ejemplo: WACC dentro de límites)', () => {
      // Crear archivo con WACC fuera de rango
      const rutaConfig = path.join(
        directorioTemporal,
        'test_wacc_invalid.yaml'
      );
      const configPredeterminada = obtenerConfigPredeterminada();
      configPredeterminada.rangoDeWACC.latAm.bajo = 0.05; // Muy bajo, debe estar >= 0.25

      const contenido = yaml.dump(configPredeterminada);
      fs.writeFileSync(rutaConfig, contenido, 'utf-8');

      // Intentar cargar
      expect(() => cargarConfiguración(rutaConfig)).toThrow(
        ErrorDeCargaDEConfiguración
      );
    });
  });

  describe('Sobrescrituras parciales', () => {
    it('debe permitir sobrescribir solo tasas latAm sin afectar otros campos', () => {
      const rutaConfig = path.join(
        directorioTemporal,
        'test_override_latam.yaml'
      );
      const contenido = `
tasasDEDesarrollador:
  latAm:
    bajo: 100
    medio: 120
    alto: 140
  us:
    bajo: 120
    medio: 150
    alto: 200
  eu:
    bajo: 110
    medio: 145
    alto: 190
      `;
      fs.writeFileSync(rutaConfig, contenido, 'utf-8');

      const config = cargarConfiguración(rutaConfig);

      // Verificar sobrescrituras
      expect(config.tasasDEDesarrollador.latAm.bajo).toBe(100);
      expect(config.tasasDEDesarrollador.latAm.medio).toBe(120);

      // Verificar que otros campos no se vieron afectados
      expect(config.tasasDEDesarrollador.us.bajo).toBe(120);
      expect(config.parámetrosDECOCOMO.a).toBe(2.94);
    });

    it('debe permitir sobrescribir factores IA sin afectar WACC', () => {
      const rutaConfig = path.join(
        directorioTemporal,
        'test_override_ia.yaml'
      );
      const config = obtenerConfigPredeterminada();
      config.factoresDEaceleraciónDEIA.ui.bajo = 5; // Override

      const contenido = yaml.dump(config);
      fs.writeFileSync(rutaConfig, contenido, 'utf-8');

      const configCargada = cargarConfiguración(rutaConfig);

      // Verificar sobrescritura
      expect(configCargada.factoresDEaceleraciónDEIA.ui.bajo).toBe(5);

      // Verificar que WACC no cambió
      expect(configCargada.rangoDeWACC.latAm.bajo).toBe(0.35);
    });
  });

  describe('cargarConfiguracióConFallback', () => {
    it('debe usar valores por defecto si rutaConfig no se proporciona', () => {
      const config = cargarConfiguracióConFallback(undefined);

      expect(config.horasDEPersonMes).toBe(152);
      expect(config.tasasDEDesarrollador.latAm.bajo).toBe(45);
    });

    it('debe usar valores por defecto si archivo no existe', () => {
      const rutaNoExistente = '/ruta/que/no/existe/config.yaml';
      const advertencias: string[] = [];

      const config = cargarConfiguracióConFallback(
        rutaNoExistente,
        (msg) => advertencias.push(msg)
      );

      expect(config.horasDEPersonMes).toBe(152);
      expect(advertencias.length).toBeGreaterThan(0);
      expect(advertencias[0]).toContain('Error al cargar');
    });

    it('debe retornar valores por defecto y registrar advertencia si hay error', () => {
      const rutaConfig = path.join(
        directorioTemporal,
        'test_fallback_invalid.yaml'
      );
      fs.writeFileSync(rutaConfig, 'invalid: [yaml', 'utf-8'); // YAML inválido

      const advertencias: string[] = [];
      const config = cargarConfiguracióConFallback(
        rutaConfig,
        (msg) => advertencias.push(msg)
      );

      expect(config).toEqual(obtenerConfigPredeterminada());
      expect(advertencias.length).toBeGreaterThan(0);
    });
  });

  describe('Validación de Consistencia', () => {
    it('Property 1: Porcentajes de WACC están dentro de rangos válidos', () => {
      const config = cargarConfiguración(
        path.join(__dirname, '../../config/valuation_config.yaml')
      );

      // LatAm: 25-55%
      expect(config.rangoDeWACC.latAm.bajo).toBeGreaterThanOrEqual(0.25);
      expect(config.rangoDeWACC.latAm.bajo).toBeLessThanOrEqual(0.55);
      expect(config.rangoDeWACC.latAm.alto).toBeGreaterThanOrEqual(0.25);
      expect(config.rangoDeWACC.latAm.alto).toBeLessThanOrEqual(0.55);

      // US: 10-25%
      expect(config.rangoDeWACC.us.bajo).toBeGreaterThanOrEqual(0.10);
      expect(config.rangoDeWACC.us.bajo).toBeLessThanOrEqual(0.25);

      // EU: 8-22%
      expect(config.rangoDeWACC.eu.bajo).toBeGreaterThanOrEqual(0.08);
      expect(config.rangoDeWACC.eu.bajo).toBeLessThanOrEqual(0.22);
    });

    it('Property 2: Factores de IA siempre >= 1.0', () => {
      const config = cargarConfiguración(
        path.join(__dirname, '../../config/valuation_config.yaml')
      );

      // Verificar todos los factores
      expect(config.factoresDEaceleraciónDEIA.ui.bajo).toBeGreaterThanOrEqual(1.0);
      expect(config.factoresDEaceleraciónDEIA.ui.medio).toBeGreaterThanOrEqual(1.0);
      expect(config.factoresDEaceleraciónDEIA.ui.alto).toBeGreaterThanOrEqual(1.0);

      expect(config.factoresDEaceleraciónDEIA.backend.bajo).toBeGreaterThanOrEqual(1.0);
      expect(config.factoresDEaceleraciónDEIA.sistemas.bajo).toBeGreaterThanOrEqual(1.0);
      expect(config.factoresDEaceleraciónDEIA.baseDatos.bajo).toBeGreaterThanOrEqual(1.0);
    });

    it('Property 3: Tasas de desarrollador son positivas en todas las regiones', () => {
      const config = cargarConfiguración(
        path.join(__dirname, '../../config/valuation_config.yaml')
      );

      // LatAm
      expect(config.tasasDEDesarrollador.latAm.bajo).toBeGreaterThan(0);
      expect(config.tasasDEDesarrollador.latAm.medio).toBeGreaterThan(0);
      expect(config.tasasDEDesarrollador.latAm.alto).toBeGreaterThan(0);

      // US
      expect(config.tasasDEDesarrollador.us.bajo).toBeGreaterThan(0);
      expect(config.tasasDEDesarrollador.us.medio).toBeGreaterThan(0);
      expect(config.tasasDEDesarrollador.us.alto).toBeGreaterThan(0);

      // EU
      expect(config.tasasDEDesarrollador.eu.bajo).toBeGreaterThan(0);
      expect(config.tasasDEDesarrollador.eu.medio).toBeGreaterThan(0);
      expect(config.tasasDEDesarrollador.eu.alto).toBeGreaterThan(0);
    });

    it('Property 4: Horas por persona-mes es realista (>= 100)', () => {
      const config = cargarConfiguración(
        path.join(__dirname, '../../config/valuation_config.yaml')
      );

      expect(config.horasDEPersonMes).toBeGreaterThanOrEqual(100);
    });
  });
});
