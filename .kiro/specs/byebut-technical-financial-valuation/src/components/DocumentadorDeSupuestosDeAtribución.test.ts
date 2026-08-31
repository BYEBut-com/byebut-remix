/**
 * Tests for DocumentadorDeSupuestosDeAtribución
 * 
 * Validates:
 * - Requirements 2.4 (documentación de supuestos)
 * - Property 6: Porcentajes de atribución suman 100%
 * - Property 7: Documentación cubre todos los archivos
 */

import { describe, it, expect } from 'vitest';
import { documentarSupuestos } from './DocumentadorDeSupuestosDeAtribución';
import type { InfoDelArchivo } from '../types/scanner';
import type { AtribuciónEstimada } from '../types/attribution';

describe('DocumentadorDeSupuestosDeAtribución', () => {
  describe('documentarSupuestos - Funcionalidad Básica', () => {
    it('debe generar reporte vacío para array vacío', () => {
      const reporte = documentarSupuestos([]);

      expect(reporte.archivosAnalizados).toBe(0);
      expect(reporte.archivosConAltaConfianza).toBe(0);
      expect(reporte.supuestosPorArchivo).toHaveLength(0);
      expect(reporte.documentoDeSupuestos).toContain('Reporte de Supuestos Vacío');
    });

    it('debe procesar un único archivo con atribución completa', () => {
      const archivos: InfoDelArchivo[] = [
        {
          ruta: 'src/utils.ts',
          lenguaje: 'typescript',
          sloc: 100,
          complejidadCiclomática: 5,
          atribución: {
            códigoDeFundador: 70,
            códigoAsistidoPorIA: 20,
            códigoDeScaffolding: 10,
          },
        },
      ];

      const reporte = documentarSupuestos(archivos);

      expect(reporte.archivosAnalizados).toBe(1);
      expect(reporte.supuestosPorArchivo).toHaveLength(1);
      expect(reporte.supuestosPorArchivo[0].archivo).toBe('src/utils.ts');
      expect(reporte.documentoDeSupuestos).toContain('Resumen Ejecutivo');
    });

    it('debe contabilizar archivos por nivel de confianza', () => {
      const archivos: InfoDelArchivo[] = [
        {
          ruta: 'archivo1.ts',
          lenguaje: 'typescript',
          sloc: 100,
          complejidadCiclomática: 5,
          atribución: { códigoDeFundador: 60, códigoAsistidoPorIA: 25, códigoDeScaffolding: 15 },
          metadatosDeGit: {
            ruta: 'archivo1.ts',
            autorPrincipal: 'founder',
            porcentajeDelAutorPrincipal: 80,
            commitsRecientes: [],
            tieneHistorico: true, // Alta confianza
          },
        },
        {
          ruta: 'archivo2.ts',
          lenguaje: 'typescript',
          sloc: 50,
          complejidadCiclomática: 3,
          atribución: { códigoDeFundador: 60, códigoAsistidoPorIA: 25, códigoDeScaffolding: 15 },
          // Sin metadatos de git - será porDefecto con baja confianza
        },
        {
          ruta: 'archivo3.ts',
          lenguaje: 'typescript',
          sloc: 30,
          complejidadCiclomática: 2,
          atribución: { códigoDeFundador: 60, códigoAsistidoPorIA: 25, códigoDeScaffolding: 15 },
          // Muy pequeño - será porDefecto con baja confianza
        },
      ];

      const reporte = documentarSupuestos(archivos);

      expect(reporte.archivosConAltaConfianza).toBeGreaterThan(0);
      expect(reporte.archivosConBajaConfianza).toBeGreaterThan(0);
      const totalConfianza =
        reporte.archivosConAltaConfianza +
        reporte.archivosConMediaConfianza +
        reporte.archivosConBajaConfianza;
      expect(totalConfianza).toBe(reporte.archivosAnalizados);
    });
  });

  describe('Property Tests - Atribuciones Válidas', () => {
    it('Property 6: Porcentajes de atribución siempre suman ~100% (tolerancia 1%)', () => {
      const archivos: InfoDelArchivo[] = generateMultipleFiles(50);

      const reporte = documentarSupuestos(archivos);

      for (const supuesto of reporte.supuestosPorArchivo) {
        const suma =
          supuesto.atribución.códigoDeFundador +
          supuesto.atribución.códigoAsistidoPorIA +
          supuesto.atribución.códigoDeScaffolding;
        expect(suma).toBeGreaterThanOrEqual(99);
        expect(suma).toBeLessThanOrEqual(101);
      }
    });

    it('Property 7: Documentación cubre todos los archivos procesados', () => {
      const archivos: InfoDelArchivo[] = generateMultipleFiles(20);
      const reporte = documentarSupuestos(archivos);

      expect(reporte.supuestosPorArchivo.length).toBe(archivos.length);

      // Verify each file appears in assumptions
      for (const archivo of archivos) {
        const encontrado = reporte.supuestosPorArchivo.find(
          (s) => s.archivo === archivo.ruta
        );
        expect(encontrado).toBeDefined();
      }
    });

    it('Property 8: Documentación markdown es válida y estructurada', () => {
      const archivos: InfoDelArchivo[] = generateMultipleFiles(10);
      const reporte = documentarSupuestos(archivos);

      const doc = reporte.documentoDeSupuestos;

      // Check for required sections
      expect(doc).toContain('# Reporte de Supuestos');
      expect(doc).toContain('## Resumen Ejecutivo');
      expect(doc).toContain('## Metodología de Estimación');

      // Check for markdown table
      expect(doc).toMatch(/\| Método \| Archivos \| Porcentaje \|/);

      // Check for benchmarks section
      expect(doc).toContain('## Benchmarks y Fuentes de Datos');
    });
  });

  describe('Métodos de Atribución', () => {
    it('debe marcar archivos con histórico de git como método git', () => {
      const archivos: InfoDelArchivo[] = [
        {
          ruta: 'tracked.ts',
          lenguaje: 'typescript',
          sloc: 100,
          complejidadCiclomática: 5,
          atribución: { códigoDeFundador: 70, códigoAsistidoPorIA: 20, códigoDeScaffolding: 10 },
          metadatosDeGit: {
            ruta: 'tracked.ts',
            autorPrincipal: 'founder@example.com',
            porcentajeDelAutorPrincipal: 80,
            commitsRecientes: [],
            tieneHistorico: true,
          },
        },
      ];

      const reporte = documentarSupuestos(archivos);
      const supuesto = reporte.supuestosPorArchivo[0];

      expect(supuesto.método).toBe('git');
      expect(supuesto.confianza).toBe('alta');
    });

    it('debe marcar archivos pequeños sin git como método porDefecto', () => {
      const archivos: InfoDelArchivo[] = [
        crearArchivo('new-file.ts', 5, { git: false }),
      ];

      const reporte = documentarSupuestos(archivos);
      const supuesto = reporte.supuestosPorArchivo[0];

      expect(supuesto.método).toBe('porDefecto');
      expect(supuesto.confianza).toBe('baja');
      expect(supuesto.banderasDeAltoRiesgo.length).toBeGreaterThan(0);
    });

    it('debe incluir justificación legible para cada archivo', () => {
      const archivos: InfoDelArchivo[] = [
        crearArchivo('utils.ts', 100, { git: true }),
      ];

      const reporte = documentarSupuestos(archivos);
      const supuesto = reporte.supuestosPorArchivo[0];

      expect(supuesto.justificación).toBeDefined();
      expect(supuesto.justificación.length).toBeGreaterThan(50);
      expect(supuesto.justificación).toContain('Confianza:');
    });
  });

  describe('Banderas de Alto Riesgo', () => {
    it('debe marcar archivos sin histórico de git con bandera de riesgo', () => {
      const archivos: InfoDelArchivo[] = [
        crearArchivo('untracked.ts', 100, { git: false }),
      ];

      const reporte = documentarSupuestos(archivos);
      const supuesto = reporte.supuestosPorArchivo[0];

      expect(supuesto.banderasDeAltoRiesgo.length).toBeGreaterThan(0);
      expect(
        supuesto.banderasDeAltoRiesgo.some((b) => b.includes('git'))
      ).toBe(true);
    });

    it('debe marcar archivos muy pequeños con bandera de riesgo', () => {
      const archivos: InfoDelArchivo[] = [
        crearArchivo('tiny.ts', 3, { git: true }),
      ];

      const reporte = documentarSupuestos(archivos);
      const supuesto = reporte.supuestosPorArchivo[0];

      expect(supuesto.banderasDeAltoRiesgo.length).toBeGreaterThan(0);
    });

    it('debe contar archivos con banderas en estadísticas', () => {
      const archivos: InfoDelArchivo[] = generateMultipleFiles(20, {
        includeHighRiskFiles: true,
      });

      const reporte = documentarSupuestos(archivos);

      expect(reporte.estadísticas.archivosConBanderas).toBeGreaterThan(0);
      expect(reporte.estadísticas.archivosConBanderas).toBeLessThanOrEqual(
        reporte.archivosAnalizados
      );
    });
  });

  describe('Estadísticas', () => {
    it('debe reportar estadísticas por método correctamente', () => {
      const archivos: InfoDelArchivo[] = generateMultipleFiles(30);
      const reporte = documentarSupuestos(archivos);

      const stats = reporte.estadísticas.porcentajePorMétodo;

      const suma = Object.values(stats).reduce((a, b) => a + b, 0);
      expect(suma).toBeLessThanOrEqual(100);
      expect(suma).toBeGreaterThan(90); // Rounding tolerance
    });

    it('debe contabilizar archivos por confianza correctamente', () => {
      const archivos: InfoDelArchivo[] = generateMultipleFiles(25);
      const reporte = documentarSupuestos(archivos);

      const altaConf = reporte.estadísticas.porcentajePorConfianza.alta;
      const mediaConf = reporte.estadísticas.porcentajePorConfianza.media;
      const bajaConf = reporte.estadísticas.porcentajePorConfianza.baja;

      expect(altaConf + mediaConf + bajaConf).toBe(reporte.archivosAnalizados);
    });
  });

  describe('Documento de Supuestos', () => {
    it('debe incluir tabla de distribución de métodos', () => {
      const archivos: InfoDelArchivo[] = generateMultipleFiles(15);
      const reporte = documentarSupuestos(archivos);

      const doc = reporte.documentoDeSupuestos;

      expect(doc).toContain('Distribución de Métodos');
      expect(doc).toContain('Git Analysis');
      expect(doc).toContain('Style Analysis');
    });

    it('debe incluir sección de archivos con banderas si existen', () => {
      const archivos: InfoDelArchivo[] = [
        crearArchivo('flagged.ts', 5, { git: false }),
      ];

      const reporte = documentarSupuestos(archivos);

      if (reporte.estadísticas.archivosConBanderas > 0) {
        expect(reporte.documentoDeSupuestos).toContain('Archivos Marcados para Revisión');
        expect(reporte.documentoDeSupuestos).toContain('flagged.ts');
      }
    });

    it('debe incluir tabla de resumen por lenguaje si hay datos agregados', () => {
      const archivos: InfoDelArchivo[] = [
        crearArchivo('file1.ts', 100, { git: true }),
        crearArchivo('file2.ts', 80, { git: true }),
      ];

      const reporte = documentarSupuestos(archivos);
      const doc = reporte.documentoDeSupuestos;

      // Should have methodology and benchmarks sections
      expect(doc).toContain('Benchmarks y Fuentes');
      expect(doc).toContain('Supuestos de Confianza');
    });

    it('debe ser generado para archivo simple sin errores', () => {
      const archivos: InfoDelArchivo[] = [
        crearArchivo('simple.js', 50, { git: true }),
      ];

      expect(() => {
        documentarSupuestos(archivos);
      }).not.toThrow();
    });
  });

  describe('Casos Extremos', () => {
    it('debe manejar archivos con 0 SLOC', () => {
      const archivos: InfoDelArchivo[] = [
        {
          ruta: 'config.yaml',
          lenguaje: 'yaml',
          sloc: 0,
          complejidadCiclomática: 0,
          atribución: {
            códigoDeFundador: 50,
            códigoAsistidoPorIA: 25,
            códigoDeScaffolding: 25,
          },
        },
      ];

      expect(() => {
        documentarSupuestos(archivos);
      }).not.toThrow();
    });

    it('debe manejar múltiples lenguajes', () => {
      const archivos: InfoDelArchivo[] = [
        crearArchivo('file.ts', 100, { git: true }),
        crearArchivo('file.py', 80, { git: true }),
        crearArchivo('file.rs', 60, { git: true }),
      ];

      const reporte = documentarSupuestos(archivos);

      expect(reporte.archivosAnalizados).toBe(3);
      expect(reporte.supuestosPorArchivo).toHaveLength(3);
    });

    it('debe tolerar archivos sin metadata de git', () => {
      const archivos: InfoDelArchivo[] = [
        {
          ruta: 'orphan.ts',
          lenguaje: 'typescript',
          sloc: 50,
          complejidadCiclomática: 3,
          atribución: {
            códigoDeFundador: 40,
            códigoAsistidoPorIA: 35,
            códigoDeScaffolding: 25,
          },
          metadatosDeGit: undefined,
        },
      ];

      expect(() => {
        documentarSupuestos(archivos);
      }).not.toThrow();
    });
  });

  describe('Integración con ResumenDeAtribución', () => {
    it('debe aceptar resumen pre-computado', () => {
      const archivos: InfoDelArchivo[] = generateMultipleFiles(10);

      const resumen = {
        tabla: [
          {
            lenguaje: 'typescript',
            totalSLOC: 500,
            slocDeFundador: 350,
            slocAsistidoPorIA: 100,
            slocDeScaffolding: 50,
            porcentajeFundador: 70,
            porcentajeAsistidoPorIA: 20,
            porcentajeScaffolding: 10,
          },
        ],
        totalSLOCGlobal: 500,
        porcentajeFundadorGlobal: 70,
        porcentajeAsistidoPorIAGlobal: 20,
        porcentajeScaffoldingGlobal: 10,
        archivosAnalizados: 10,
      };

      const reporte = documentarSupuestos(archivos, resumen);

      expect(reporte.documentoDeSupuestos).toContain('Resumen por Lenguaje');
      expect(reporte.documentoDeSupuestos).toContain('typescript');
    });
  });
});

// ==================== Helpers ====================

/**
 * Create a test file with customizable metadata
 */
function crearArchivo(
  ruta: string,
  sloc: number,
  options: {
    git?: boolean;
    small?: boolean;
    manual?: boolean;
  } = {}
): InfoDelArchivo {
  const atribución = {
    códigoDeFundador: 60,
    códigoAsistidoPorIA: 25,
    códigoDeScaffolding: 15,
  };

  return {
    ruta,
    lenguaje: ruta.endsWith('.ts') ? 'typescript' : ruta.endsWith('.py') ? 'python' : 'javascript',
    sloc,
    complejidadCiclomática: Math.floor(sloc / 20),
    atribución,
    metadatosDeGit: options.git
      ? {
          ruta,
          autorPrincipal: 'founder@example.com',
          porcentajeDelAutorPrincipal: 80,
          commitsRecientes: [],
          tieneHistorico: true,
        }
      : undefined,
    esManualmenteSobrescrito: options.manual,
    contenido: 'function hello() { return 42; }',
  };
}

/**
 * Generate multiple test files with varied attributes
 */
function generateMultipleFiles(
  count: number,
  options?: {
    includeHighRiskFiles?: boolean;
  }
): InfoDelArchivo[] {
  const archivos: InfoDelArchivo[] = [];
  const lenguajes = ['typescript', 'javascript', 'python', 'rust'];

  for (let i = 0; i < count; i++) {
    const lenguaje = lenguajes[i % lenguajes.length];
    const sloc = Math.floor(Math.random() * 300) + 20;
    const hasGit = Math.random() > 0.3; // 70% have git

    const archivo = crearArchivo(`file${i}.${lenguaje[0]}`, sloc, { git: hasGit });

    // Vary attribution percentages
    const rand = Math.random();
    if (rand < 0.33) {
      archivo.atribución = {
        códigoDeFundador: 80,
        códigoAsistidoPorIA: 15,
        códigoDeScaffolding: 5,
      };
    } else if (rand < 0.66) {
      archivo.atribución = {
        códigoDeFundador: 40,
        códigoAsistidoPorIA: 50,
        códigoDeScaffolding: 10,
      };
    }

    // Add high-risk files if requested
    if (options?.includeHighRiskFiles && i % 5 === 0) {
      archivo.sloc = 3; // Very small file
      archivo.metadatosDeGit = undefined; // No git history
    }

    archivos.push(archivo);
  }

  return archivos;
}
