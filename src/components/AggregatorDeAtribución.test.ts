/**
 * Tests for AggregatorDeAtribución
 * Validates attribution aggregation and weighted average calculations
 */

import { describe, it, expect } from 'vitest';
import { fc } from 'fast-check';
import { 
  agregarAtribuciónPorMódulo 
} from './AggregatorDeAtribución';
import type { 
  InfoDelArchivo
} from '../types/scanner';
import { Lenguaje } from '../types/scanner';

// ============================================================================
// Test Utilities
// ============================================================================

/**
 * Create a mock InfoDelArchivo for testing
 */
function crearArchivo(
  ruta: string,
  lenguaje: Lenguaje,
  sloc: number,
  fundador: number,
  ia: number,
  scaffolding: number
): InfoDelArchivo {
  return {
    ruta,
    lenguaje,
    sloc,
    complejidadCiclomática: 0,
    atribución: {
      códigoDeFundador: fundador,
      códigoAsistidoPorIA: ia,
      códigoDeScaffolding: scaffolding
    }
  };
}

// ============================================================================
// Unit Tests
// ============================================================================

describe('agregarAtribuciónPorMódulo - Unit Tests', () => {
  it('should return empty summary for empty input', () => {
    const resumen = agregarAtribuciónPorMódulo([]);
    
    expect(resumen.tabla).toHaveLength(0);
    expect(resumen.totalSLOCGlobal).toBe(0);
    expect(resumen.archivosAnalizados).toBe(0);
  });

  it('should handle single file with 100% founder code', () => {
    const archivos = [
      crearArchivo('src/utils.ts', Lenguaje.TypeScript, 100, 100, 0, 0)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.tabla).toHaveLength(1);
    expect(resumen.tabla[0]).toMatchObject({
      lenguaje: Lenguaje.TypeScript,
      totalSLOC: 100,
      slocDeFundador: 100,
      slocAsistidoPorIA: 0,
      slocDeScaffolding: 0,
      porcentajeFundador: 100,
      porcentajeAsistidoPorIA: 0,
      porcentajeScaffolding: 0
    });
    expect(resumen.porcentajeFundadorGlobal).toBe(100);
  });

  it('should handle single file with 100% IA-assisted code', () => {
    const archivos = [
      crearArchivo('src/component.tsx', Lenguaje.TypeScript, 200, 0, 100, 0)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.tabla[0]).toMatchObject({
      totalSLOC: 200,
      slocDeFundador: 0,
      slocAsistidoPorIA: 200,
      slocDeScaffolding: 0,
      porcentajeFundador: 0,
      porcentajeAsistidoPorIA: 100,
      porcentajeScaffolding: 0
    });
  });

  it('should handle single file with 100% scaffolding code', () => {
    const archivos = [
      crearArchivo('src/types.ts', Lenguaje.TypeScript, 150, 0, 0, 100)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.tabla[0]).toMatchObject({
      totalSLOC: 150,
      slocDeFundador: 0,
      slocAsistidoPorIA: 0,
      slocDeScaffolding: 150,
      porcentajeFundador: 0,
      porcentajeAsistidoPorIA: 0,
      porcentajeScaffolding: 100
    });
  });

  it('should calculate weighted averages for mixed attribution in single language', () => {
    const archivos = [
      crearArchivo('src/file1.ts', Lenguaje.TypeScript, 100, 100, 0, 0),
      crearArchivo('src/file2.ts', Lenguaje.TypeScript, 100, 0, 100, 0)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.tabla).toHaveLength(1);
    expect(resumen.tabla[0]).toMatchObject({
      totalSLOC: 200,
      slocDeFundador: 100,
      slocAsistidoPorIA: 100,
      porcentajeFundador: 50,
      porcentajeAsistidoPorIA: 50
    });
  });

  it('should calculate weighted averages with different SLOC counts', () => {
    const archivos = [
      crearArchivo('src/file1.ts', Lenguaje.TypeScript, 300, 100, 0, 0),
      crearArchivo('src/file2.ts', Lenguaje.TypeScript, 100, 0, 100, 0)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    // Expected: (300*100 + 100*0) / 400 = 75% founder
    expect(resumen.tabla[0]).toMatchObject({
      totalSLOC: 400,
      slocDeFundador: 300,
      slocAsistidoPorIA: 100,
      porcentajeFundador: 75,
      porcentajeAsistidoPorIA: 25
    });
  });

  it('should separate aggregation by language', () => {
    const archivos = [
      crearArchivo('src/main.ts', Lenguaje.TypeScript, 100, 50, 25, 25),
      crearArchivo('src/main.py', Lenguaje.Python, 200, 70, 20, 10)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.tabla).toHaveLength(2);
    
    const tsRow = resumen.tabla.find(r => r.lenguaje === Lenguaje.TypeScript);
    const pyRow = resumen.tabla.find(r => r.lenguaje === Lenguaje.Python);

    expect(tsRow?.totalSLOC).toBe(100);
    expect(pyRow?.totalSLOC).toBe(200);
  });

  it('should calculate global weighted averages across languages', () => {
    const archivos = [
      crearArchivo('src/main.ts', Lenguaje.TypeScript, 200, 100, 0, 0),
      crearArchivo('src/main.py', Lenguaje.Python, 100, 0, 100, 0)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.totalSLOCGlobal).toBe(300);
    expect(resumen.porcentajeFundadorGlobal).toBeCloseTo(66.67, 1);
    expect(resumen.porcentajeAsistidoPorIAGlobal).toBeCloseTo(33.33, 1);
  });

  it('should include per-file details in result', () => {
    const archivos = [
      crearArchivo('src/file1.ts', Lenguaje.TypeScript, 100, 80, 10, 10),
      crearArchivo('src/file2.ts', Lenguaje.TypeScript, 50, 50, 30, 20)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.detallesPorArchivo).toHaveLength(2);
    expect(resumen.detallesPorArchivo?.[0]).toMatchObject({
      archivo: 'src/file1.ts',
      lenguaje: Lenguaje.TypeScript,
      sloc: 100
    });
  });

  it('should handle files with zero SLOC gracefully', () => {
    const archivos = [
      crearArchivo('src/file1.ts', Lenguaje.TypeScript, 0, 100, 0, 0),
      crearArchivo('src/file2.ts', Lenguaje.TypeScript, 100, 50, 30, 20)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    // Zero-SLOC file should be ignored
    expect(resumen.tabla[0].totalSLOC).toBe(100);
    expect(resumen.tabla[0].porcentajeFundador).toBe(50);
  });

  it('should count all files in archivosAnalizados', () => {
    const archivos = [
      crearArchivo('src/file1.ts', Lenguaje.TypeScript, 100, 100, 0, 0),
      crearArchivo('src/file2.ts', Lenguaje.TypeScript, 0, 50, 50, 0),
      crearArchivo('src/file3.py', Lenguaje.Python, 200, 70, 30, 0)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.archivosAnalizados).toBe(3);
  });

  it('should handle complex attribution splits', () => {
    const archivos = [
      crearArchivo('src/file1.ts', Lenguaje.TypeScript, 100, 60, 20, 20),
      crearArchivo('src/file2.ts', Lenguaje.TypeScript, 200, 40, 40, 20)
    ];

    const resumen = agregarAtribuciónPorMódulo(archivos);

    expect(resumen.tabla[0].porcentajeFundador).toBeCloseTo(46.67, 1);
  });
});

// ============================================================================
// Property-Based Tests
// ============================================================================

describe('agregarAtribuciónPorMódulo - Property-Based Tests', () => {
  /**
   * **Property 6: Porcentajes de atribución suman 100%**
   */
  it('P6: Attribution percentages sum to ~100%', () => {
    const arb = fc.array(
      fc.record({
        ruta: fc.string(),
        sloc: fc.integer({ min: 1, max: 10000 }),
        fundador: fc.integer({ min: 0, max: 100 }),
        ia: fc.integer({ min: 0, max: 100 }),
        scaffolding: fc.integer({ min: 0, max: 100 })
      }),
      { minLength: 1, maxLength: 50 }
    );

    fc.assert(
      fc.property(arb, (datos) => {
        const archivos = datos.map((d) => {
          const total = d.fundador + d.ia + d.scaffolding;
          const factor = total > 0 ? 100 / total : 1;

          return crearArchivo(
            d.ruta,
            Lenguaje.TypeScript,
            d.sloc,
            Math.round(d.fundador * factor),
            Math.round(d.ia * factor),
            Math.round(d.scaffolding * factor)
          );
        });

        const resumen = agregarAtribuciónPorMódulo(archivos);

        const suma = 
          resumen.porcentajeFundadorGlobal +
          resumen.porcentajeAsistidoPorIAGlobal +
          resumen.porcentajeScaffoldingGlobal;

        return Math.abs(suma - 100) < 0.1;
      })
    );
  });

  /**
   * **Property 7: Per-language percentages also sum to ~100%**
   */
  it('P7: Per-language percentages sum to ~100%', () => {
    const arb = fc.array(
      fc.record({
        lenguaje: fc.constantFrom(Lenguaje.TypeScript, Lenguaje.Python, Lenguaje.Rust),
        sloc: fc.integer({ min: 1, max: 5000 }),
        fundador: fc.integer({ min: 0, max: 100 }),
        ia: fc.integer({ min: 0, max: 100 })
      }),
      { minLength: 1, maxLength: 20 }
    );

    fc.assert(
      fc.property(arb, (datos) => {
        const archivos = datos.map((d, idx) => {
          const total = d.fundador + d.ia;
          const factor = total > 0 ? 100 / total : 1;

          return crearArchivo(
            `file${idx}.ts`,
            d.lenguaje,
            d.sloc,
            Math.round(d.fundador * factor),
            Math.round(d.ia * factor),
            0
          );
        });

        const resumen = agregarAtribuciónPorMódulo(archivos);

        return resumen.tabla.every((fila) => {
          const suma = 
            fila.porcentajeFundador + 
            fila.porcentajeAsistidoPorIA + 
            fila.porcentajeScaffolding;
          return Math.abs(suma - 100) < 0.1;
        });
      })
    );
  });

  /**
   * **Invariant: SLOC conservation**
   */
  it('Invariant: SLOC attribution must be conserved', () => {
    const arb = fc.array(
      fc.record({
        ruta: fc.string(),
        sloc: fc.integer({ min: 1, max: 10000 }),
        fundador: fc.integer({ min: 0, max: 100 }),
        ia: fc.integer({ min: 0, max: 100 })
      }),
      { minLength: 1, maxLength: 50 }
    );

    fc.assert(
      fc.property(arb, (datos) => {
        const archivos = datos.map((d) => {
          const total = d.fundador + d.ia;
          const factor = total > 0 ? 100 / total : 1;

          return crearArchivo(
            d.ruta,
            Lenguaje.TypeScript,
            d.sloc,
            Math.round(d.fundador * factor),
            Math.round(d.ia * factor),
            0
          );
        });

        const resumen = agregarAtribuciónPorMódulo(archivos);

        return resumen.tabla.every((fila) => {
          const suma = 
            fila.slocDeFundador +
            fila.slocAsistidoPorIA +
            fila.slocDeScaffolding;

          return Math.abs(suma - fila.totalSLOC) <= 1;
        });
      })
    );
  });

  /**
   * **Invariant: Aggregation is deterministic**
   */
  it('Invariant: Aggregation is deterministic', () => {
    const arb = fc.array(
      fc.record({
        ruta: fc.string(),
        sloc: fc.integer({ min: 1, max: 10000 }),
        fundador: fc.integer({ min: 0, max: 100 }),
        ia: fc.integer({ min: 0, max: 100 })
      }),
      { minLength: 1, maxLength: 50 }
    );

    fc.assert(
      fc.property(arb, (datos) => {
        const archivos = datos.map((d) => {
          const total = d.fundador + d.ia;
          const factor = total > 0 ? 100 / total : 1;

          return crearArchivo(
            d.ruta,
            Lenguaje.TypeScript,
            d.sloc,
            Math.round(d.fundador * factor),
            Math.round(d.ia * factor),
            0
          );
        });

        const resumen1 = agregarAtribuciónPorMódulo(archivos);
        const resumen2 = agregarAtribuciónPorMódulo(archivos);

        return (
          resumen1.totalSLOCGlobal === resumen2.totalSLOCGlobal &&
          resumen1.porcentajeFundadorGlobal === resumen2.porcentajeFundadorGlobal &&
          resumen1.tabla.length === resumen2.tabla.length
        );
      })
    );
  });
});
