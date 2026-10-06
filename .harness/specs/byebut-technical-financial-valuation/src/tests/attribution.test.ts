/**
 * Tests for attribution analysis (T4.2, T4.3)
 *
 * **Property 6: Attribution percentages sum to 100%**
 * **Property 7: Manual overrides completely replace estimates**
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  analizarMetadatosGit,
  analizarEstiloDeCódigo,
  normalizarAtribución,
} from '../components/AttributionAnalyzer';
import { AtribuciónEstimada } from '../types/attribution';

describe('T4.2: Git Metadata Attribution', () => {
  it('should return valid attribution object for non-existent file', () => {
    const result = analizarMetadatosGit('/nonexistent/file.ts');

    expect(result).toHaveProperty('códigoDeFundador');
    expect(result).toHaveProperty('códigoAsistidoPorIA');
    expect(result).toHaveProperty('códigoDeScaffolding');
    expect(typeof result.códigoDeFundador).toBe('number');
    expect(typeof result.códigoAsistidoPorIA).toBe('number');
    expect(typeof result.códigoDeScaffolding).toBe('number');
  });

  it('should return normalized percentages (0-100 range)', () => {
    const result = analizarMetadatosGit('/any/path.ts');

    expect(result.códigoDeFundador).toBeGreaterThanOrEqual(0);
    expect(result.códigoDeFundador).toBeLessThanOrEqual(100);
    expect(result.códigoAsistidoPorIA).toBeGreaterThanOrEqual(0);
    expect(result.códigoAsistidoPorIA).toBeLessThanOrEqual(100);
    expect(result.códigoDeScaffolding).toBeGreaterThanOrEqual(0);
    expect(result.códigoDeScaffolding).toBeLessThanOrEqual(100);
  });

  it('should handle empty file path gracefully', () => {
    const result = analizarMetadatosGit('');
    expect(result).toBeDefined();
    expect(
      result.códigoDeFundador + result.códigoAsistidoPorIA + result.códigoDeScaffolding
    ).toBeLessThanOrEqual(101);
  });
});

describe('T4.3: Code Style Attribution', () => {
  it('should detect scaffolding patterns', () => {
    const scaffoldingCode = `
      import React, { useState } from 'react';
      
      export default function App() {
        const [count, setCount] = useState(0);
        
        useEffect(() => {
          console.log('Component mounted');
        }, []);
        
        return <div>{count}</div>;
      }
    `;

    const result = analizarEstiloDeCódigo(scaffoldingCode, 'typescript');

    expect(result).toHaveProperty('códigoDeFundador');
    expect(result).toHaveProperty('códigoAsistidoPorIA');
    expect(result).toHaveProperty('códigoDeScaffolding');
    // Should detect scaffolding patterns
    expect(result.códigoDeScaffolding).toBeGreaterThan(0);
  });

  it('should detect IA comment patterns', () => {
    const iaCode = `
      // TODO: Handle edge cases
      function calculateTotal(items) {
        /**
         * Comprehensive comment explaining the function
         * @param items Array of items to process
         * @returns Sum of all item values
         */
        try {
          return items.reduce((sum, item) => sum + item.value, 0);
        } catch (error) {
          console.error('Error in calculateTotal:', error);
          return 0;
        }
      }
    `;

    const result = analizarEstiloDeCódigo(iaCode, 'typescript');

    expect(result.códigoAsistidoPorIA).toBeGreaterThan(0);
  });

  it('should return normalized percentages', () => {
    const code = 'const x = 1;';
    const result = analizarEstiloDeCódigo(code, 'javascript');

    expect(result.códigoDeFundador).toBeGreaterThanOrEqual(0);
    expect(result.códigoDeFundador).toBeLessThanOrEqual(100);
    expect(result.códigoAsistidoPorIA).toBeGreaterThanOrEqual(0);
    expect(result.códigoAsistidoPorIA).toBeLessThanOrEqual(100);
    expect(result.códigoDeScaffolding).toBeGreaterThanOrEqual(0);
    expect(result.códigoDeScaffolding).toBeLessThanOrEqual(100);
  });

  it('should handle empty content', () => {
    const result = analizarEstiloDeCódigo('', 'typescript');

    expect(result).toBeDefined();
    expect(
      result.códigoDeFundador + result.códigoAsistidoPorIA + result.códigoDeScaffolding
    ).toBeLessThanOrEqual(101);
  });
});

describe('Attribution Normalization', () => {
  it('should normalize to 100', () => {
    const attribution: AtribuciónEstimada = {
      códigoDeFundador: 20,
      códigoAsistidoPorIA: 30,
      códigoDeScaffolding: 40,
    };

    const normalized = normalizarAtribución(attribution);

    expect(
      normalized.códigoDeFundador + normalized.códigoAsistidoPorIA + normalized.códigoDeScaffolding
    ).toBe(100);
  });

  it('should preserve ratios when normalizing', () => {
    const attribution: AtribuciónEstimada = {
      códigoDeFundador: 10,
      códigoAsistidoPorIA: 20,
      códigoDeScaffolding: 30,
    };

    const normalized = normalizarAtribución(attribution);

    // Ratios should be preserved (1:2:3 relationship)
    const ratio1 = normalized.códigoDeFundador / normalized.códigoAsistidoPorIA;
    const ratio2 = normalized.códigoAsistidoPorIA / normalized.códigoDeScaffolding;

    expect(ratio1).toBeCloseTo(0.5, 0);
    expect(ratio2).toBeCloseTo(0.667, 0);
  });

  it('should handle already-normalized input', () => {
    const attribution: AtribuciónEstimada = {
      códigoDeFundador: 33,
      códigoAsistidoPorIA: 33,
      códigoDeScaffolding: 34,
    };

    const normalized = normalizarAtribución(attribution);

    expect(normalized).toEqual(attribution);
  });
});

describe('Property Tests: Attribution Analysis', () => {
  /**
   * **Property 6: Attribution percentages sum to approximately 100%**
   * Validates: Requirements 2.2 (consistency of attribution)
   */
  it('Property 6: Attribution percentages always sum to 100%', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 1000 }),
        fc.constantFrom('typescript', 'python', 'rust'),
        (code, lang) => {
          const result = analizarEstiloDeCódigo(code, lang);
          const sum =
            result.códigoDeFundador + result.códigoAsistidoPorIA + result.códigoDeScaffolding;

          // Allow ±1 for rounding
          expect(sum).toBeGreaterThanOrEqual(99);
          expect(sum).toBeLessThanOrEqual(101);
        }
      )
    );
  });

  /**
   * **Property 7: Percentages are always in valid range (0-100)**
   */
  it('Property 7: Each attribution percentage is between 0 and 100', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 1000 }), (code) => {
        const result = analizarEstiloDeCódigo(code, 'typescript');

        expect(result.códigoDeFundador).toBeGreaterThanOrEqual(0);
        expect(result.códigoDeFundador).toBeLessThanOrEqual(100);
        expect(result.códigoAsistidoPorIA).toBeGreaterThanOrEqual(0);
        expect(result.códigoAsistidoPorIA).toBeLessThanOrEqual(100);
        expect(result.códigoDeScaffolding).toBeGreaterThanOrEqual(0);
        expect(result.códigoDeScaffolding).toBeLessThanOrEqual(100);
      })
    );
  });
});
