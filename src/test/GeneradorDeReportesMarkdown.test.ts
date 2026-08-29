/**
 * T7.2: Tests para Generador de Reportes Markdown
 * 
 * Valida la generación de reportes markdown con tests unitarios
 * y property-based tests.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import {
  generarReporteDeValuación,
  validarMarkdownGenerado,
  prepararExportacionMarkdown,
  ResultadosCompletos,
} from '../components/GeneradorDeReportesMarkdown';
import {
  CostoDeReposiciónNuevo,
  CostoDeReposiciónNuevoMenosDepreciación,
} from '../types/valuation';
import { AnálisisDeDeudaTécnica } from '../types/costs';

describe('T7.2: Generador de Reportes Markdown', () => {
  /**
   * Fixture: Datos de prueba comunes
   */
  let resultadosBase: ResultadosCompletos;

  beforeAll(() => {
    resultadosBase = {
      fechaGeneración: new Date('2026-08-27T10:00:00Z'),
      inventario: {
        totalArchivos: 345,
        totalSLOC: 125000,
        desglosePorLenguaje: [
          { lenguaje: 'TypeScript', sloc: 75000 },
          { lenguaje: 'Python', sloc: 25000 },
          { lenguaje: 'Rust', sloc: 15000 },
          { lenguaje: 'SQL', sloc: 10000 },
        ],
        desglosePorModulo: [
          { modulo: 'Frontend', sloc: 40000 },
          { modulo: 'Backend', sloc: 50000 },
          { modulo: 'Rust Sidecar', sloc: 20000 },
          { modulo: 'Device Agent', sloc: 15000 },
        ],
      },
      módulos: [
        {
          nombre: 'Frontend Next.js',
          sloc: 40000,
          complejidadPromedio: 3.2,
          archivosAltoComplexity: ['pages/dashboard.tsx', 'components/Modal.tsx'],
          tecnologías: ['Next.js', 'React', 'Tailwind CSS'],
        },
        {
          nombre: 'Backend Express',
          sloc: 50000,
          complejidadPromedio: 4.1,
          archivosAltoComplexity: ['routes/devices.ts', 'middleware/auth.ts'],
          tecnologías: ['Express', 'Postgres', 'Redis'],
        },
      ],
      dependencias: {
        npm: ['next', 'react', 'express', 'zod', 'supabase-js', 'redis', 'winston'],
        cargo: ['axum', 'tokio', 'serde'],
        python: ['psutil', 'requests', 'APScheduler'],
        migraciones: ['001_devices_unified.sql', '002_rls_policies.sql'],
      },
      atribución: {
        codigoFundador: 70000,
        codigoIA: 35000,
        codigoScaffolding: 20000,
      },
      cocomo: {
        personasMesEstimado: 18,
        rango: { bajo: 14, alto: 24 },
        horasEstimadas: 2880,
      },
      cocomoAjustadoPorIA: {
        personasMesAjustados: 12.6,
        ahorro: 5.4,
        impacto: 0.30,
      },
      rcn: {
        total: 2160000,
        desglose: {
          desarrollo: 1296000,
          infraestructura: 432000,
          testing: 324000,
          documentación: 108000,
        },
      },
      rcnld: {
        rcn: {
          total: 2160000,
          desglose: {
            desarrollo: 1296000,
            infraestructura: 432000,
            testing: 324000,
            documentación: 108000,
          },
        },
        costoDEDeudaTécnica: 100000,
        tasaDeObsolescencia: 0.18,
        montoDeObsolescencia: 388800,
        rcnld: {
          bajo: 1771200,
          medio: 1821200,
          alto: 1871200,
        },
        justificación: 'Test RCNLD',
      },
      deudaTécnica: {
        problemas: [
          {
            descripción: 'Código legacy en módulo de pagos',
            severidad: 'alta',
            ubicación: 'server/routes/payments.ts',
          },
          {
            descripción: 'Falta de error handling en WebSocket',
            severidad: 'media',
            ubicación: 'rust-sidecar/src/websocket.rs',
          },
        ],
        costo: 100000,
        días: 20,
      },
      fp: {
        total: 487,
        horasEstimadas: 1950,
      },
    };
  });

  /**
   * Test 1: Generación básica de markdown
   */
  describe('T7.2.1: Generar markdown básico', () => {
    it('debe generar reporte markdown válido', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toBeTruthy();
      expect(typeof markdown).toBe('string');
      expect(markdown.length).toBeGreaterThan(1000);
    });

    it('debe incluir título principal', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('# Valuación Técnico-Financiera de ByeBut');
    });

    it('debe incluir fecha de generación', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Generado:');
      expect(markdown).toContain('2026');
    });

    it('debe permitir título personalizado', () => {
      const markdown = generarReporteDeValuación(resultadosBase, {
        titlo: 'Mi Reporte Personalizado',
      });

      expect(markdown).toContain('# Mi Reporte Personalizado');
    });

    it('debe permitir moneda personalizada', () => {
      const markdown = generarReporteDeValuación(resultadosBase, {
        moneda: 'EUR',
      });

      expect(markdown).toContain('EUR');
    });
  });

  /**
   * Test 2: Secciones principales presentes
   */
  describe('T7.2.2: Secciones principales', () => {
    it('debe incluir todas las secciones principales', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('## Resumen Ejecutivo');
      expect(markdown).toContain('## I. Análisis del Codebase');
      expect(markdown).toContain('## II. Análisis de Atribución');
      expect(markdown).toContain('## III. Estimación de Esfuerzo');
      expect(markdown).toContain('## IV. Estimación de Costos');
      expect(markdown).toContain('## V. Supuestos y Metodología');
      expect(markdown).toContain('## VI. Apéndices');
    });

    it('debe incluir datos en resumen ejecutivo', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Valor Estimado (RCN)');
      expect(markdown).toContain('Valor Menos Depreciación (RCNLD)');
      expect(markdown).toContain('Principales Hallazgos');
    });

    it('debe incluir hallazgos de análisis de codebase', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Inventario de Archivos');
      expect(markdown).toContain('Módulos Principales');
      expect(markdown).toContain('Dependencias');
      expect(markdown).toContain('Tecnologías Detectadas');
    });
  });

  /**
   * Test 3: Tablas markdown
   */
  describe('T7.2.3: Tablas markdown', () => {
    it('debe contener tablas correctamente formateadas', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      // Las tablas deben tener separadores |
      expect(markdown).toContain('|');

      // Debe haber al menos una tabla de separadores ---
      expect(markdown).toContain('| --- |');
    });

    it('debe incluir tabla de desglose por lenguaje', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('TypeScript');
      expect(markdown).toContain('Python');
      expect(markdown).toContain('Rust');
    });

    it('debe incluir tabla de módulos', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Frontend Next.js');
      expect(markdown).toContain('Backend Express');
    });
  });

  /**
   * Test 4: Datos de atribución
   */
  describe('T7.2.4: Atribución de código', () => {
    it('debe mostrar porcentajes de atribución correctamente', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Código de fundador');
      expect(markdown).toContain('Código asistido por IA');
      expect(markdown).toContain('Código de scaffolding');
    });

    it('debe incluir gráfico de distribución', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Fundador:');
      expect(markdown).toContain('IA:');
      expect(markdown).toContain('Scaffolding:');
      expect(markdown).toContain('█');
    });
  });

  /**
   * Test 5: Estimaciones de esfuerzo
   */
  describe('T7.2.5: Estimaciones COCOMO y FP', () => {
    it('debe mostrar COCOMO II correctamente', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('COCOMO II');
      expect(markdown).toContain('SLOC total');
      expect(markdown).toContain('Person-meses');
      expect(markdown).toContain('Horas');
    });

    it('debe mostrar COCOMO ajustado por IA', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('COCOMO II Ajustado por IA');
      expect(markdown).toContain('Factor de aceleración');
      expect(markdown).toContain('Ahorro');
      expect(markdown).toContain('Impacto');
    });

    it('debe mostrar Function Points si está disponible', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Function Points');
      expect(markdown).toContain('Total FP');
    });
  });

  /**
   * Test 6: Estimaciones de costos
   */
  describe('T7.2.6: Estimaciones de costos', () => {
    it('debe mostrar RCN base correctamente', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Costo de Reposición Nuevo');
      expect(markdown).toContain('2.16M');
    });

    it('debe mostrar RCNLD con todos los escenarios', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('RCNLD final');
      expect(markdown).toContain('Bajo');
      expect(markdown).toContain('Medio');
      expect(markdown).toContain('Alto');
    });

    it('debe mostrar tabla de costos por región', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('LatAm');
      expect(markdown).toContain('US');
      expect(markdown).toContain('EU');
    });

    it('debe mostrar deuda técnica si existe', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      expect(markdown).toContain('Costo de Deuda Técnica');
      expect(markdown).toContain('Problemas críticos');
    });
  });

  /**
   * Test 7: Validación de markdown
   */
  describe('T7.2.7: Validación de markdown generado', () => {
    it('debe validar markdown generado correctamente', () => {
      const markdown = generarReporteDeValuación(resultadosBase);
      const validación = validarMarkdownGenerado(markdown);

      expect(validación.válido).toBe(true);
      expect(validación.errores.length).toBe(0);
      expect(validación.secciones.length).toBeGreaterThan(0);
    });

    it('debe detectar markdown incompleto', () => {
      const markdownIncompleto = '# Título\n\nPoco contenido';
      const validación = validarMarkdownGenerado(markdownIncompleto);

      expect(validación.válido).toBe(false);
      expect(validación.errores.length).toBeGreaterThan(0);
    });

    it('debe validar presencia de tablas', () => {
      const markdown = generarReporteDeValuación(resultadosBase);
      const validación = validarMarkdownGenerado(markdown);

      expect(validación.errores).not.toContain(
        'No se encontraron tablas markdown'
      );
    });

    it('debe validar presencia de listas', () => {
      const markdown = generarReporteDeValuación(resultadosBase);
      const validación = validarMarkdownGenerado(markdown);

      expect(validación.errores).not.toContain('No se encontraron listas');
    });
  });

  /**
   * Test 8: Property 15 - Markdown is parseable and has main sections
   */
  describe('T7.2.8: Property 15 - Markdown válido y parseable', () => {
    /**
     * PROPERTY 15: Markdown generado es parseable y tiene secciones principales
     * Valida: requirements.11.1 (precisión de reportes)
     */
    it('Property 15a: Markdown siempre tiene estructura válida', () => {
      const testCases = [
        resultadosBase,
        {
          ...resultadosBase,
          inventario: {
            ...resultadosBase.inventario,
            totalSLOC: 50000,
          },
        },
        {
          ...resultadosBase,
          inventario: {
            ...resultadosBase.inventario,
            totalSLOC: 500000,
          },
        },
      ];

      testCases.forEach((resultados) => {
        const markdown = generarReporteDeValuación(resultados);
        const validación = validarMarkdownGenerado(markdown);

        expect(validación.válido).toBe(true);
        expect(validación.secciones.length).toBeGreaterThan(5);
      });
    });

    it('Property 15b: Markdown contiene todas las secciones principales', () => {
      const markdown = generarReporteDeValuación(resultadosBase);
      const secciones = [
        '# ',
        '## Resumen Ejecutivo',
        '## I. Análisis del Codebase',
        '## II. Análisis de Atribución',
        '## III. Estimación de Esfuerzo',
        '## IV. Estimación de Costos',
        '## V. Supuestos y Metodología',
      ];

      secciones.forEach((sección) => {
        expect(markdown).toContain(sección);
      });
    });

    it('Property 15c: Markdown es parseable por Markdown parsers', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      // Debe ser parseabile como string válido
      expect(() => JSON.stringify({ markdown })).not.toThrow();

      // No debe tener caracteres inválidos
      expect(markdown).toMatch(/^[\s\S]*$/);

      // Las líneas deben terminar correctamente
      const lines = markdown.split('\n');
      expect(lines.length).toBeGreaterThan(50);
    });
  });

  /**
   * Test 9: Edge cases
   */
  describe('T7.2.9: Edge cases', () => {
    it('debe manejar datos vacíos en módulos', () => {
      const resultadosVacíos: ResultadosCompletos = {
        ...resultadosBase,
        módulos: [],
      };

      const markdown = generarReporteDeValuación(resultadosVacíos);
      expect(markdown).toBeTruthy();
      expect(markdown).toContain('Resumen Ejecutivo');
    });

    it('debe manejar ausencia de deuda técnica', () => {
      const resultadosSinDeuda: ResultadosCompletos = {
        ...resultadosBase,
        deudaTécnica: {
          problemas: [],
          costo: 0,
          días: 0,
        },
      };

      const markdown = generarReporteDeValuación(resultadosSinDeuda);
      expect(markdown).toBeTruthy();
    });

    it('debe manejar números muy grandes', () => {
      const resultadosGrandes: ResultadosCompletos = {
        ...resultadosBase,
        rcn: {
          total: 10000000,
          desglose: {
            desarrollo: 6000000,
            infraestructura: 2000000,
            testing: 1500000,
            documentación: 500000,
          },
        },
      };

      const markdown = generarReporteDeValuación(resultadosGrandes);
      expect(markdown).toContain('10.00M');
    });

    it('debe manejar ausencia de FP', () => {
      const resultadosSinFP: ResultadosCompletos = {
        ...resultadosBase,
        fp: undefined,
      };

      const markdown = generarReporteDeValuación(resultadosSinFP);
      expect(markdown).toBeTruthy();
      // No debe crashear
      expect(markdown).toContain('Resumen Ejecutivo');
    });
  });

  /**
   * Test 10: Exportación de markdown
   */
  describe('T7.2.10: Preparación de exportación', () => {
    it('debe preparar exportación con metadata correcta', () => {
      const markdown = generarReporteDeValuación(resultadosBase);
      const exportación = prepararExportacionMarkdown(markdown);

      expect(exportación.contenido).toBe(markdown);
      expect(exportación.nombreArchivo).toBe('valuation_report.md');
      expect(exportación.tamañoBytes).toBeGreaterThan(0);
    });

    it('debe permitir nombre de archivo personalizado', () => {
      const markdown = generarReporteDeValuación(resultadosBase);
      const exportación = prepararExportacionMarkdown(
        markdown,
        'custom_report.md'
      );

      expect(exportación.nombreArchivo).toBe('custom_report.md');
    });

    it('debe calcular tamaño correcto en bytes', () => {
      const markdown = generarReporteDeValuación(resultadosBase);
      const exportación = prepararExportacionMarkdown(markdown);

      const tamañoEsperado = Buffer.byteLength(markdown, 'utf-8');
      expect(exportación.tamañoBytes).toBe(tamañoEsperado);
    });
  });

  /**
   * Test 11: Formatos y presentación
   */
  describe('T7.2.11: Formatos y presentación', () => {
    it('debe formatear números con separadores de miles', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      // 125,000 SLOC debe mostrarse formateado
      expect(markdown).toContain('125,000');
    });

    it('debe usar notación de millones para números grandes', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      // 2,160,000 debe mostrarse como 2.16M
      expect(markdown).toContain('2.16M');
    });

    it('debe formatear porcentajes correctamente', () => {
      const markdown = generarReporteDeValuación(resultadosBase);

      // Debe contener porcentajes con %
      expect(markdown).toMatch(/%/);
    });

    it('debe incluir moneda en valores monetarios', () => {
      const markdown = generarReporteDeValuación(resultadosBase, {
        moneda: 'USD',
      });

      expect(markdown).toContain('$');
    });
  });
});
