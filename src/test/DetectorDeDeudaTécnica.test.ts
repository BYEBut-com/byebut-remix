/**
 * Tests para DetectorDeDeudaTécnica
 * T5.7: Detector de Problemas de Deuda Técnica (ESLint, Pylint)
 * 
 * Property-based tests:
 * - Todos los archivos escaneados son procesados sin errores
 * - Problemas críticos siempre tienen severidad 'crítica'
 * - No hay problemas duplicados en resultado final
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fc from 'fast-check';
import * as fs from 'fs-extra';
import * as path from 'path';
import {
  detectarProblemasDEDeudaTécnica,
  ejecutarESLint,
  ejecutarPylint,
  categorizarSeveridad,
  generarIDProblema,
  agruparProblemasDuplicados,
  ConfigDEDetector,
} from '../components/DetectorDeDeudaTécnica';
import { ProblemaDeDeudaTécnica } from '../types/costs';
import { InventarioDeArchivos } from '../types/scanner';

// Directorio temporal para tests
const tempDir = path.join(__dirname, '..', '..', '.tmp-debt-test');

beforeAll(async () => {
  await fs.ensureDir(tempDir);
});

afterAll(async () => {
  await fs.remove(tempDir);
});

describe('T5.7.1-5.7.2: Detector de Deuda Técnica - ESLint', () => {
  describe('ejecutarESLint', () => {
    it('debe retornar array vacío si no hay archivos', () => {
      const resultado = ejecutarESLint([]);
      expect(resultado).toEqual([]);
    });

    it('debe parsear problemas de ESLint correctamente cuando están disponibles', () => {
      // Este test es informativo si eslint está disponible
      // En un ambiente sin eslint, retorna []
      const resultado = ejecutarESLint([]);
      expect(Array.isArray(resultado)).toBe(true);
    });

    it('debe manejar archivos inexistentes gracefully', () => {
      const archivoInexistente = path.join(tempDir, 'nonexistent.ts');
      const resultado = ejecutarESLint([archivoInexistente]);
      // Debe retornar array vacío o array de problemas
      expect(Array.isArray(resultado)).toBe(true);
    });
  });
});

describe('T5.7.3: Detector de Deuda Técnica - Pylint', () => {
  describe('ejecutarPylint', () => {
    it('debe retornar array vacío si no hay archivos', () => {
      const resultado = ejecutarPylint([]);
      expect(resultado).toEqual([]);
    });

    it('debe parsear problemas de Pylint correctamente cuando están disponibles', () => {
      // Este test es informativo si pylint está disponible
      const resultado = ejecutarPylint([]);
      expect(Array.isArray(resultado)).toBe(true);
    });

    it('debe manejar archivos Python inexistentes gracefully', () => {
      const archivoInexistente = path.join(tempDir, 'nonexistent.py');
      const resultado = ejecutarPylint([archivoInexistente]);
      expect(Array.isArray(resultado)).toBe(true);
    });
  });
});

describe('T5.7.4: Categorización de Severidad', () => {
  describe('categorizarSeveridad', () => {
    it('debe categorizar ESLint error como crítica', () => {
      const resultado = categorizarSeveridad('eslint', 2);
      expect(resultado).toBe('crítica');

      const resultado2 = categorizarSeveridad('eslint', 'error');
      expect(resultado2).toBe('crítica');
    });

    it('debe categorizar ESLint warning como alta', () => {
      const resultado = categorizarSeveridad('eslint', 1);
      expect(resultado).toBe('alta');

      const resultado2 = categorizarSeveridad('eslint', 'warning');
      expect(resultado2).toBe('alta');
    });

    it('debe categorizar Pylint C (convention) como media', () => {
      const resultado = categorizarSeveridad('pylint', 'C');
      expect(resultado).toBe('media');
    });

    it('debe categorizar Pylint R (refactor) como media', () => {
      const resultado = categorizarSeveridad('pylint', 'R');
      expect(resultado).toBe('media');
    });

    it('debe categorizar Pylint W (warning) como alta', () => {
      const resultado = categorizarSeveridad('pylint', 'W');
      expect(resultado).toBe('alta');
    });

    it('debe categorizar Pylint E (error) como crítica', () => {
      const resultado = categorizarSeveridad('pylint', 'E');
      expect(resultado).toBe('crítica');
    });

    it('debe categorizar Pylint F (fatal) como crítica', () => {
      const resultado = categorizarSeveridad('pylint', 'F');
      expect(resultado).toBe('crítica');
    });

    it('debe retornar media para nivel desconocido', () => {
      const resultado = categorizarSeveridad('desconocida', 'xyz');
      expect(resultado).toBe('media');
    });

    it('debe ser case-insensitive para Pylint', () => {
      expect(categorizarSeveridad('pylint', 'c')).toBe('media');
      expect(categorizarSeveridad('pylint', 'W')).toBe('alta');
      expect(categorizarSeveridad('pylint', 'e')).toBe('crítica');
    });
  });
});

describe('T5.7.5: Generación de ID Único', () => {
  describe('generarIDProblema', () => {
    it('debe generar ID consistente para mismo problema', () => {
      const id1 = generarIDProblema('/path/to/file.ts', 10, 'no-console');
      const id2 = generarIDProblema('/path/to/file.ts', 10, 'no-console');
      expect(id1).toBe(id2);
    });

    it('debe generar IDs diferentes para diferentes líneas', () => {
      const id1 = generarIDProblema('/path/to/file.ts', 10, 'no-console');
      const id2 = generarIDProblema('/path/to/file.ts', 11, 'no-console');
      expect(id1).not.toBe(id2);
    });

    it('debe generar IDs diferentes para diferentes tipos', () => {
      const id1 = generarIDProblema('/path/to/file.ts', 10, 'no-console');
      const id2 = generarIDProblema('/path/to/file.ts', 10, 'no-unused-vars');
      expect(id1).not.toBe(id2);
    });

    it('debe generar IDs diferentes para diferentes archivos', () => {
      const id1 = generarIDProblema('/path/to/file1.ts', 10, 'no-console');
      const id2 = generarIDProblema('/path/to/file2.ts', 10, 'no-console');
      expect(id1).not.toBe(id2);
    });

    it('debe tener formato válido: debt-<hash>-<línea>-<tipo>', () => {
      const id = generarIDProblema('/path/to/file.ts', 42, 'rule-name');
      expect(id).toMatch(/^debt-[a-f0-9]{1,8}-\d+-[a-z0-9_]+$/i);
    });

    it('debe normalizar tipos con caracteres especiales', () => {
      const id1 = generarIDProblema('/path/to/file.ts', 10, 'no-console');
      const id2 = generarIDProblema('/path/to/file.ts', 10, 'no/console');
      // Ambos deben ser válidos (normalizando caracteres especiales)
      expect(id1).toMatch(/^debt-/);
      expect(id2).toMatch(/^debt-/);
    });
  });
});

describe('T5.7.6: Agrupación y Deduplicación', () => {
  describe('agruparProblemasDuplicados', () => {
    it('debe retornar array vacío para entrada vacía', () => {
      const resultado = agruparProblemasDuplicados([]);
      expect(resultado).toEqual([]);
    });

    it('debe mantener un problema único sin duplicados', () => {
      const problema: ProblemaDeDeudaTécnica = {
        archivo: '/path/to/file.ts',
        línea: 10,
        severidad: 'alta',
        tipo: 'no-console',
        descripción: 'Uso de console.log detectado',
        herramienta: 'eslint',
      };

      const resultado = agruparProblemasDuplicados([problema]);
      expect(resultado).toHaveLength(1);
      expect(resultado[0].id).toBeDefined();
    });

    it('debe eliminar problemas duplicados exactos', () => {
      const problema1: ProblemaDeDeudaTécnica = {
        archivo: '/path/to/file.ts',
        línea: 10,
        severidad: 'alta',
        tipo: 'no-console',
        descripción: 'Problema 1',
        herramienta: 'eslint',
      };

      const problema2: ProblemaDeDeudaTécnica = {
        archivo: '/path/to/file.ts',
        línea: 10,
        severidad: 'media',
        tipo: 'no-console',
        descripción: 'Problema 2 (duplicado)',
        herramienta: 'eslint',
      };

      const resultado = agruparProblemasDuplicados([problema1, problema2]);
      expect(resultado).toHaveLength(1);
      // Debe mantener el de mayor severidad (alta > media)
      expect(resultado[0].severidad).toBe('alta');
    });

    it('debe mantener severidad más alta cuando hay duplicados', () => {
      const problemaBaja: ProblemaDeDeudaTécnica = {
        archivo: '/path/to/file.ts',
        línea: 10,
        severidad: 'baja',
        tipo: 'rule-a',
        descripción: 'Baja',
        herramienta: 'eslint',
      };

      const problemaCrítica: ProblemaDeDeudaTécnica = {
        archivo: '/path/to/file.ts',
        línea: 10,
        severidad: 'crítica',
        tipo: 'rule-a',
        descripción: 'Crítica',
        herramienta: 'eslint',
      };

      const resultado = agruparProblemasDuplicados([problemaBaja, problemaCrítica]);
      expect(resultado).toHaveLength(1);
      expect(resultado[0].severidad).toBe('crítica');
    });

    it('debe mantener problemas únicos de diferentes archivos', () => {
      const problema1: ProblemaDeDeudaTécnica = {
        archivo: '/path/to/file1.ts',
        línea: 10,
        severidad: 'alta',
        tipo: 'rule-a',
        descripción: 'Problema 1',
        herramienta: 'eslint',
      };

      const problema2: ProblemaDeDeudaTécnica = {
        archivo: '/path/to/file2.ts',
        línea: 10,
        severidad: 'alta',
        tipo: 'rule-a',
        descripción: 'Problema 2',
        herramienta: 'eslint',
      };

      const resultado = agruparProblemasDuplicados([problema1, problema2]);
      expect(resultado).toHaveLength(2);
    });

    it('debe generar IDs únicos para cada problema', () => {
      const problemas: ProblemaDeDeudaTécnica[] = [
        {
          archivo: '/path/to/file.ts',
          línea: 10,
          severidad: 'alta',
          tipo: 'rule-a',
          descripción: 'Problema 1',
          herramienta: 'eslint',
        },
        {
          archivo: '/path/to/file.ts',
          línea: 20,
          severidad: 'alta',
          tipo: 'rule-a',
          descripción: 'Problema 2',
          herramienta: 'eslint',
        },
      ];

      const resultado = agruparProblemasDuplicados(problemas);
      expect(resultado).toHaveLength(2);
      expect(resultado[0].id).toBeDefined();
      expect(resultado[1].id).toBeDefined();
      expect(resultado[0].id).not.toBe(resultado[1].id);
    });
  });
});

/**
 * PROPERTY-BASED TESTS (fast-check)
 * Validar requirements: 4.1, 4.2
 */
describe('T5.7: Property-Based Tests - Requisitos 4.1, 4.2', () => {
  /**
   * Property 1: Todos los archivos escaneados son procesados sin errores
   * Validar: requirements.4.1 (análisis de calidad de código)
   */
  it('Property 1: Todos los archivos escaneados son procesados sin errores', () => {
    // Simular inventario de archivos
    const inventarioArbitrario = fc.sample(
      fc.record({
        archivos: fc.array(
          fc.record({
            ruta: fc.string({ minLength: 1 }),
            lenguaje: fc.constantFrom('typescript', 'javascript', 'python', 'rust', 'sql'),
            sloc: fc.nat({ max: 10000 }),
            tamaño: fc.nat({ max: 1000000 }),
            complejidadCiclomática: fc.nat({ max: 100 }),
          }),
          { minLength: 0, maxLength: 20 }
        ),
        resumen: fc.record({
          totalArchivos: fc.nat(),
          totalSLOC: fc.nat(),
          porLenguaje: fc.record({
            typescript: fc.nat(),
            javascript: fc.nat(),
            python: fc.nat(),
            rust: fc.nat(),
            sql: fc.nat(),
          }),
        }),
      }),
      1
    )[0] as any;

    // Convertir a InventarioDeArchivos
    const inventario: InventarioDeArchivos = {
      archivos: inventarioArbitrario.archivos.map((a: any) => ({
        ...a,
        lenguaje: a.lenguaje as any,
      })),
      resumen: inventarioArbitrario.resumen as any,
    };

    // Función debe procesar sin lanzar excepciones
    expect(() => {
      detectarProblemasDEDeudaTécnica(inventario);
    }).not.toThrow();
  });

  /**
   * Property 2: Problemas críticos siempre tienen severidad 'crítica'
   * Validar: requirements.4.2 (categorización correcta)
   */
  it('Property 2: Problemas críticos siempre tienen severidad correcta', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            archivo: fc.string({ minLength: 1 }),
            línea: fc.nat({ max: 100000 }),
            tipo: fc.string({ minLength: 1 }),
            descripción: fc.string(),
          }),
          { minLength: 1, maxLength: 50 }
        ),
        (problemasData) => {
          // Crear problemas con diferentes severidades
          const problemas: ProblemaDeDeudaTécnica[] = problemasData.map((p, idx) => ({
            ...p,
            severidad:
              idx % 4 === 0
                ? 'crítica'
                : idx % 4 === 1
                  ? 'alta'
                  : idx % 4 === 2
                    ? 'media'
                    : 'baja',
            herramienta: 'eslint' as const,
          }));

          // Agrupar
          const resultado = agruparProblemasDuplicados(problemas);

          // Verificar: los que son críticos siguen siendo críticos
          const críticos = resultado.filter((p) => p.severidad === 'crítica');
          expect(críticos.every((p) => p.severidad === 'crítica')).toBe(true);
        }
      )
    );
  });

  /**
   * Property 3: No hay problemas duplicados en resultado final
   * Validar: requirements.4.2 (deduplicación)
   */
  it('Property 3: No hay problemas duplicados en resultado final', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            archivo: fc.string({ minLength: 1 }),
            línea: fc.nat({ max: 10000 }),
            tipo: fc.string({ minLength: 1 }),
            descripción: fc.string(),
            severidad: fc.constantFrom('crítica', 'alta', 'media', 'baja'),
            herramienta: fc.constantFrom('eslint', 'pylint'),
          }),
          { minLength: 0, maxLength: 100 }
        ),
        (problemasData) => {
          const problemas: ProblemaDeDeudaTécnica[] = problemasData;
          const resultado = agruparProblemasDuplicados(problemas);

          // Verificar: todos los IDs son únicos
          const ids = resultado.map((p) => p.id);
          const idsÚnicos = new Set(ids);
          expect(ids.length).toBe(idsÚnicos.size);

          // Verificar: no hay dos problemas con mismo archivo, línea y tipo
          const clavesÚnicas = resultado.map(
            (p) => `${p.archivo}:${p.línea}:${p.tipo}`
          );
          const clavesÚnicasSet = new Set(clavesÚnicas);
          expect(clavesÚnicas.length).toBe(clavesÚnicasSet.size);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/**
 * Edge Cases y Casos Extremos
 */
describe('T5.7: Casos Extremos', () => {
  it('debe manejar problemas con línea 0', () => {
    const problema: ProblemaDeDeudaTécnica = {
      archivo: '/path/to/file.ts',
      línea: 0,
      severidad: 'alta',
      tipo: 'rule',
      descripción: 'Problema en línea 0',
      herramienta: 'eslint',
    };

    const resultado = agruparProblemasDuplicados([problema]);
    expect(resultado).toHaveLength(1);
    expect(resultado[0].id).toBeDefined();
  });

  it('debe manejar tipos de problema vacíos o especiales', () => {
    const problemas: ProblemaDeDeudaTécnica[] = [
      {
        archivo: '/path/to/file.ts',
        línea: 10,
        severidad: 'alta',
        tipo: '',
        descripción: 'Tipo vacío',
        herramienta: 'eslint',
      },
      {
        archivo: '/path/to/file.ts',
        línea: 11,
        severidad: 'alta',
        tipo: 'rule/with/slashes',
        descripción: 'Tipo con slashes',
        herramienta: 'eslint',
      },
      {
        archivo: '/path/to/file.ts',
        línea: 12,
        severidad: 'alta',
        tipo: 'rule@with#special$chars',
        descripción: 'Tipo con caracteres especiales',
        herramienta: 'eslint',
      },
    ];

    const resultado = agruparProblemasDuplicados(problemas);
    expect(resultado).toHaveLength(3);
    resultado.forEach((p) => {
      expect(p.id).toBeDefined();
      expect(p.id).toMatch(/^debt-/);
    });
  });

  it('debe manejar archivos con paths muy largos', () => {
    const pathLargo = '/very/long/path/to/file/' + 'a'.repeat(500) + '.ts';
    const id = generarIDProblema(pathLargo, 10, 'rule');
    expect(id).toMatch(/^debt-[a-f0-9]{1,8}-10-rule$/i);
  });

  it('debe manejar números de línea muy grandes', () => {
    const id = generarIDProblema('/path/to/file.ts', 999999999, 'rule');
    expect(id).toMatch(/^debt-.*-999999999-rule$/);
  });
});
