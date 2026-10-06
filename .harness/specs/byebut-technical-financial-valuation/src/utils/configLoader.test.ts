/**
 * Tests for Configuration Loader
 * Validates task 4.4: Load and apply manual attribution configuration
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  cargarSobrescrituras,
  validarSobrescritura,
  aplicarSobrescrituras,
  generarResumenDeOverrides,
} from './configLoader';
import { AtribuciónEstimada, SobrescrituraDeAtribución } from '../types/attribution';

describe('Configuration Loader - Manual Attribution Overrides', () => {
  let tempDir: string;

  beforeEach(() => {
    // Create temporary directory for test files
    tempDir = path.join(process.cwd(), '.test-temp-' + Date.now());
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
  });

  afterEach(() => {
    // Clean up temporary files
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe('cargarSobrescrituras', () => {
    it('should load empty array when no attributions section exists', () => {
      const configPath = path.join(tempDir, 'config.yaml');
      fs.writeFileSync(
        configPath,
        `
tasasDeDesarrollador:
  latAm:
    bajo: 45
`
      );

      const result = cargarSobrescrituras(configPath);
      expect(result).toEqual([]);
    });

    it('should load manual attribution overrides from YAML', () => {
      const configPath = path.join(tempDir, 'config.yaml');
      fs.writeFileSync(
        configPath,
        `
attributions:
  manual:
    - archivo: "src/components/ScannerDeWorkspace.ts"
      códigoDeFundador: 90
      códigoAsistidoPorIA: 10
      códigoDeScaffolding: 0
    - archivo: "src/components/AnalizadorDeCodebase.ts"
      códigoDeFundador: 75
      códigoAsistidoPorIA: 15
      códigoDeScaffolding: 10
`
      );

      const result = cargarSobrescrituras(configPath);
      expect(result).toHaveLength(2);
      expect(result[0].archivo).toBe('src/components/ScannerDeWorkspace.ts');
      expect(result[0].códigoDeFundador).toBe(90);
      expect(result[1].códigoAsistidoPorIA).toBe(15);
    });

    it('should throw error if config file does not exist', () => {
      const configPath = path.join(tempDir, 'nonexistent.yaml');

      expect(() => cargarSobrescrituras(configPath)).toThrow();
    });

    it('should throw error if manual override has invalid percentages', () => {
      const configPath = path.join(tempDir, 'config.yaml');
      fs.writeFileSync(
        configPath,
        `
attributions:
  manual:
    - archivo: "test.ts"
      códigoDeFundador: 100
      códigoAsistidoPorIA: 100
      códigoDeScaffolding: 0
`
      );

      expect(() => cargarSobrescrituras(configPath)).toThrow();
    });

    it('should return empty array when manual section is empty', () => {
      const configPath = path.join(tempDir, 'config.yaml');
      fs.writeFileSync(
        configPath,
        `
attributions:
  manual: []
`
      );

      const result = cargarSobrescrituras(configPath);
      expect(result).toEqual([]);
    });
  });

  describe('validarSobrescritura', () => {
    it('should validate correct override with percentages summing to 100', () => {
      const override: SobrescrituraDeAtribución = {
        archivo: 'test.ts',
        códigoDeFundador: 50,
        códigoAsistidoPorIA: 30,
        códigoDeScaffolding: 20,
      };

      expect(() => validarSobrescritura(override)).not.toThrow();
    });

    it('should throw error if percentages do not sum to 100', () => {
      const override: SobrescrituraDeAtribución = {
        archivo: 'test.ts',
        códigoDeFundador: 50,
        códigoAsistidoPorIA: 30,
        códigoDeScaffolding: 10,
      };

      expect(() => validarSobrescritura(override)).toThrow(/must be exactly 100/);
    });

    it('should throw error if any percentage is negative', () => {
      const override: SobrescrituraDeAtribución = {
        archivo: 'test.ts',
        códigoDeFundador: -10,
        códigoAsistidoPorIA: 60,
        códigoDeScaffolding: 50,
      };

      expect(() => validarSobrescritura(override)).toThrow(/must be 0-100/);
    });

    it('should throw error if any percentage exceeds 100', () => {
      const override: SobrescrituraDeAtribución = {
        archivo: 'test.ts',
        códigoDeFundador: 150,
        códigoAsistidoPorIA: 20,
        códigoDeScaffolding: 0,
      };

      expect(() => validarSobrescritura(override)).toThrow(/must be 0-100/);
    });

    it('should allow percentages of 0 or 100 for individual categories', () => {
      const override1: SobrescrituraDeAtribución = {
        archivo: 'test.ts',
        códigoDeFundador: 100,
        códigoAsistidoPorIA: 0,
        códigoDeScaffolding: 0,
      };

      const override2: SobrescrituraDeAtribución = {
        archivo: 'test.ts',
        códigoDeFundador: 0,
        códigoAsistidoPorIA: 50,
        códigoDeScaffolding: 50,
      };

      expect(() => validarSobrescritura(override1)).not.toThrow();
      expect(() => validarSobrescritura(override2)).not.toThrow();
    });
  });

  describe('aplicarSobrescrituras', () => {
    it('should apply overrides to attribution map', () => {
      const atribuciones = new Map<string, AtribuciónEstimada>([
        ['src/test.ts', { códigoDeFundador: 50, códigoAsistidoPorIA: 30, códigoDeScaffolding: 20 }],
        [
          'src/other.ts',
          { códigoDeFundador: 40, códigoAsistidoPorIA: 40, códigoDeScaffolding: 20 },
        ],
      ]);

      const sobrescrituras: SobrescrituraDeAtribución[] = [
        {
          archivo: 'src/test.ts',
          códigoDeFundador: 90,
          códigoAsistidoPorIA: 10,
          códigoDeScaffolding: 0,
        },
      ];

      const result = aplicarSobrescrituras(atribuciones, sobrescrituras);

      expect(result.get('src/test.ts')).toEqual({
        códigoDeFundador: 90,
        códigoAsistidoPorIA: 10,
        códigoDeScaffolding: 0,
      });
      expect(result.get('src/other.ts')).toEqual({
        códigoDeFundador: 40,
        códigoAsistidoPorIA: 40,
        códigoDeScaffolding: 20,
      });
    });

    it('should handle path normalization (forward/backward slashes)', () => {
      const atribuciones = new Map<string, AtribuciónEstimada>([
        [
          'src\\test.ts',
          { códigoDeFundador: 50, códigoAsistidoPorIA: 30, códigoDeScaffolding: 20 },
        ],
      ]);

      const sobrescrituras: SobrescrituraDeAtribución[] = [
        {
          archivo: 'src/test.ts',
          códigoDeFundador: 85,
          códigoAsistidoPorIA: 15,
          códigoDeScaffolding: 0,
        },
      ];

      const result = aplicarSobrescrituras(atribuciones, sobrescrituras);

      // Original key should be updated
      expect(result.get('src\\test.ts')).toEqual({
        códigoDeFundador: 85,
        códigoAsistidoPorIA: 15,
        códigoDeScaffolding: 0,
      });
    });

    it('should not crash if override references non-existent file', () => {
      const atribuciones = new Map<string, AtribuciónEstimada>([
        [
          'src/exists.ts',
          { códigoDeFundador: 50, códigoAsistidoPorIA: 30, códigoDeScaffolding: 20 },
        ],
      ]);

      const sobrescrituras: SobrescrituraDeAtribución[] = [
        {
          archivo: 'src/nonexistent.ts',
          códigoDeFundador: 85,
          códigoAsistidoPorIA: 15,
          códigoDeScaffolding: 0,
        },
      ];

      expect(() => aplicarSobrescrituras(atribuciones, sobrescrituras)).not.toThrow();

      const result = aplicarSobrescrituras(atribuciones, sobrescrituras);
      expect(result.size).toBe(1);
      expect(result.get('src/exists.ts')).toEqual({
        códigoDeFundador: 50,
        códigoAsistidoPorIA: 30,
        códigoDeScaffolding: 20,
      });
    });

    it('should apply multiple overrides', () => {
      const atribuciones = new Map<string, AtribuciónEstimada>([
        ['src/a.ts', { códigoDeFundador: 50, códigoAsistidoPorIA: 30, códigoDeScaffolding: 20 }],
        ['src/b.ts', { códigoDeFundador: 40, códigoAsistidoPorIA: 40, códigoDeScaffolding: 20 }],
        ['src/c.ts', { códigoDeFundador: 60, códigoAsistidoPorIA: 20, códigoDeScaffolding: 20 }],
      ]);

      const sobrescrituras: SobrescrituraDeAtribución[] = [
        {
          archivo: 'src/a.ts',
          códigoDeFundador: 100,
          códigoAsistidoPorIA: 0,
          códigoDeScaffolding: 0,
        },
        {
          archivo: 'src/b.ts',
          códigoDeFundador: 0,
          códigoAsistidoPorIA: 100,
          códigoDeScaffolding: 0,
        },
      ];

      const result = aplicarSobrescrituras(atribuciones, sobrescrituras);

      expect(result.get('src/a.ts')).toEqual({
        códigoDeFundador: 100,
        códigoAsistidoPorIA: 0,
        códigoDeScaffolding: 0,
      });
      expect(result.get('src/b.ts')).toEqual({
        códigoDeFundador: 0,
        códigoAsistidoPorIA: 100,
        códigoDeScaffolding: 0,
      });
      expect(result.get('src/c.ts')).toEqual({
        códigoDeFundador: 60,
        códigoAsistidoPorIA: 20,
        códigoDeScaffolding: 20,
      });
    });

    it('should not mutate original map', () => {
      const original = new Map<string, AtribuciónEstimada>([
        ['src/test.ts', { códigoDeFundador: 50, códigoAsistidoPorIA: 30, códigoDeScaffolding: 20 }],
      ]);

      const sobrescrituras: SobrescrituraDeAtribución[] = [
        {
          archivo: 'src/test.ts',
          códigoDeFundador: 85,
          códigoAsistidoPorIA: 15,
          códigoDeScaffolding: 0,
        },
      ];

      const result = aplicarSobrescrituras(original, sobrescrituras);

      // Original should remain unchanged
      expect(original.get('src/test.ts')).toEqual({
        códigoDeFundador: 50,
        códigoAsistidoPorIA: 30,
        códigoDeScaffolding: 20,
      });

      expect(result.get('src/test.ts')).toEqual({
        códigoDeFundador: 85,
        códigoAsistidoPorIA: 15,
        códigoDeScaffolding: 0,
      });
    });
  });

  describe('generarResumenDeOverrides', () => {
    it('should generate summary string for no overrides', () => {
      const result = generarResumenDeOverrides([]);
      expect(result).toContain('No manual attribution overrides');
    });

    it('should generate summary string for multiple overrides', () => {
      const sobrescrituras: SobrescrituraDeAtribución[] = [
        {
          archivo: 'src/a.ts',
          códigoDeFundador: 80,
          códigoAsistidoPorIA: 20,
          códigoDeScaffolding: 0,
        },
        {
          archivo: 'src/b.ts',
          códigoDeFundador: 50,
          códigoAsistidoPorIA: 30,
          códigoDeScaffolding: 20,
        },
      ];

      const result = generarResumenDeOverrides(sobrescrituras);

      expect(result).toContain('Manual Attribution Overrides (2 files)');
      expect(result).toContain('src/a.ts');
      expect(result).toContain('80% founder');
      expect(result).toContain('src/b.ts');
    });
  });

  /**
   * **Property 7: Sobrescrituras manuales reemplazan estimaciones completamente**
   * Validates: requirements.2.3 (precedence of configuration)
   *
   * For any attribution estimate and manual override for same file,
   * the final result must use values from override, not estimate
   */
  describe('Property 7: Manual overrides completely replace estimates', () => {
    it('override values must replace all estimate components', () => {
      // Generate random estimates
      const randomEstimate = (): AtribuciónEstimada => ({
        códigoDeFundador: Math.floor(Math.random() * 100),
        códigoAsistidoPorIA: Math.floor(Math.random() * 100),
        códigoDeScaffolding: Math.floor(Math.random() * 100),
      });

      const atribuciones = new Map<string, AtribuciónEstimada>([
        ['file1.ts', randomEstimate()],
        ['file2.ts', randomEstimate()],
      ]);

      const override: SobrescrituraDeAtribución = {
        archivo: 'file1.ts',
        códigoDeFundador: 100,
        códigoAsistidoPorIA: 0,
        códigoDeScaffolding: 0,
      };

      const result = aplicarSobrescrituras(atribuciones, [override]);
      const actual = result.get('file1.ts');

      // Override must completely replace estimate
      expect(actual?.códigoDeFundador).toBe(100);
      expect(actual?.códigoAsistidoPorIA).toBe(0);
      expect(actual?.códigoDeScaffolding).toBe(0);

      // Non-overridden file must keep original values
      expect(result.get('file2.ts')).toEqual(atribuciones.get('file2.ts'));
    });
  });
});
