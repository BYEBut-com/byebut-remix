/**
 * Tests para T7.4: Generador de Visualizaciones
 */

import { describe, it, expect } from 'vitest';
import {
  generarDatosGráficoPieSLOC,
  generarDatosGráficoBarrasCostos,
  generarDatosGráficoRangoValoraciones,
  generarDatosHeatmapSensibilidad,
  generarTablaSensibilidad,
  generarTodasLasVisualizaciones,
} from '../components/GeneradorDeVisualizaciones';

describe('Generador de Visualizaciones', () => {
  describe('generarDatosGráficoPieSLOC', () => {
    it('debe generar gráfico pie válido', () => {
      const sloc = {
        TypeScript: 45000,
        Python: 25000,
        Rust: 15000,
      };

      const visualización = generarDatosGráficoPieSLOC(sloc);

      expect(visualización.nombre).toBe('sloc_por_lenguaje_pie');
      expect(visualización.tipo).toBe('pie');
      expect(visualización.datos.labels).toHaveLength(3);
      expect(visualización.datos.datasets[0].data).toEqual(Object.values(sloc));
    });

    it('debe incluir porcentajes en etiquetas', () => {
      const sloc = { TypeScript: 50, Python: 50 };
      const visualización = generarDatosGráficoPieSLOC(sloc);

      expect(visualización.datos.labels[0]).toContain('%');
      expect(visualización.datos.labels[0]).toContain('TypeScript');
    });
  });

  describe('generarDatosGráficoBarrasCostos', () => {
    it('debe generar gráfico de barras válido', () => {
      const costos = {
        'Frontend': 150000,
        'Backend': 200000,
        'Infraestructura': 100000,
      };

      const visualización = generarDatosGráficoBarrasCostos(costos);

      expect(visualización.nombre).toBe('costos_por_modulo_barras');
      expect(visualización.tipo).toBe('barras');
      expect(visualización.datos.labels).toHaveLength(3);
      expect(visualización.datos.datasets[0].data).toEqual(Object.values(costos));
    });
  });

  describe('generarDatosGráficoRangoValoraciones', () => {
    it('debe generar gráfico de rango válido', () => {
      const valoraciones = {
        'RCN': { bajo: 1000000, medio: 1500000, alto: 2000000 },
        'DCF': { bajo: 800000, medio: 1200000, alto: 1800000 },
      };

      const visualización = generarDatosGráficoRangoValoraciones(valoraciones);

      expect(visualización.nombre).toBe('rango_valoraciones_barras');
      expect(visualización.tipo).toBe('barras');
      expect(visualización.datos.labels).toEqual(['RCN', 'DCF']);
      expect(visualización.datos.datasets).toHaveLength(3);
    });
  });

  describe('generarDatosHeatmapSensibilidad', () => {
    it('debe generar heatmap válido', () => {
      const matriz = {
        wacc: [0.30, 0.35],
        crecimiento: [0.10, 0.15, 0.20],
        valores: [
          [2000000, 2200000, 2400000],
          [1800000, 2000000, 2200000],
        ],
      };

      const visualización = generarDatosHeatmapSensibilidad(matriz);

      expect(visualización.nombre).toBe('sensibilidad_dcf_heatmap');
      expect(visualización.tipo).toBe('heatmap');
      expect(visualización.datos.wacc).toHaveLength(2);
      expect(visualización.datos.crecimiento).toHaveLength(3);
    });

    it('debe normalizar valores entre 0-100', () => {
      const matriz = {
        wacc: [0.30, 0.50],
        crecimiento: [0.10, 0.20],
        valores: [[1000000, 2000000], [500000, 1500000]],
      };

      const visualización = generarDatosHeatmapSensibilidad(matriz);

      visualización.datos.valores.flat().forEach((v: number) => {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      });
    });
  });

  describe('generarTablaSensibilidad', () => {
    it('debe generar tabla markdown válida', () => {
      const matriz = {
        wacc: [0.30, 0.40],
        crecimiento: [0.10, 0.20],
        valores: [[2000000, 2500000], [1500000, 2000000]],
      };

      const { markdown } = generarTablaSensibilidad(matriz);

      expect(markdown).toContain('WACC');
      expect(markdown).toContain('|');
      expect(markdown).toContain('$2.00M');
    });

    it('debe generar tabla HTML válida', () => {
      const matriz = {
        wacc: [0.30],
        crecimiento: [0.10],
        valores: [[1000000]],
      };

      const { html } = generarTablaSensibilidad(matriz);

      expect(html).toContain('<table');
      expect(html).toContain('</table>');
    });
  });

  describe('generarTodasLasVisualizaciones', () => {
    it('debe generar todas las visualizaciones', () => {
      const datos = {
        slocPorLenguaje: { TypeScript: 50000, Python: 20000 },
        costosPorModulo: { Frontend: 100000, Backend: 150000 },
        valoracionesPorMetodología: {
          RCN: { bajo: 1000000, medio: 1500000, alto: 2000000 },
        },
        matrizDESensibilidad: {
          wacc: [0.30, 0.40],
          crecimiento: [0.10, 0.20],
          valores: [[2000000, 2500000], [1500000, 2000000]],
        },
      };

      const visualizaciones = generarTodasLasVisualizaciones(datos);

      expect(visualizaciones).toHaveLength(4);
    });

    it('debe manejar datos vacíos', () => {
      const datos = {};
      const visualizaciones = generarTodasLasVisualizaciones(datos);

      expect(visualizaciones).toHaveLength(0);
    });
  });

  describe('Property-based tests', () => {
    it('Property 17.1: Todas las visualizaciones tienen propiedades requeridas', () => {
      const sloc = { TypeScript: 50000 };
      const viz = generarDatosGráficoPieSLOC(sloc);

      expect(viz.nombre).toBeDefined();
      expect(viz.tipo).toBeDefined();
      expect(viz.título).toBeDefined();
      expect(viz.datos).toBeDefined();
      expect(viz.rutaDeArchivo).toBeDefined();
    });

    it('Property 17.2: Las rutas de archivos son válidas', () => {
      const sloc = { TypeScript: 50000 };
      const viz = generarDatosGráficoPieSLOC(sloc);

      expect(viz.rutaDeArchivo).toContain('reports/');
    });
  });
});
