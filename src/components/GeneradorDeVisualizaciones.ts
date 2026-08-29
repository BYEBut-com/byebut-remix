/**
 * T7.4: Generador de Visualizaciones (Gráficos en Excel y Markdown)
 * 
 * Genera visualizaciones para el reporte de valoración:
 * - Gráficos pie: distribución SLOC por lenguaje
 * - Gráficos barras: desglose de costos por módulo
 * - Gráficos barras: rango de valoración entre metodologías
 * - Heatmap: matriz de sensibilidad DCF
 * - Tablas de sensibilidad
 */

export interface DatosParaVisualizar {
  /** Distribución de SLOC por lenguaje */
  slocPorLenguaje?: {
    [lenguaje: string]: number;
  };
  
  /** Desglose de costos por módulo */
  costosPorModulo?: {
    [módulo: string]: number;
  };
  
  /** Rango de valoraciones por metodología */
  valoracionesPorMetodología?: {
    [metodología: string]: {
      bajo: number;
      medio: number;
      alto: number;
    };
  };
  
  /** Matriz de sensibilidad para DCF */
  matrizDESensibilidad?: {
    wacc: number[];
    crecimiento: number[];
    valores: number[][];
  };
}

/**
 * Tipos de visualizaciones soportadas
 */
export type TipoDeVisualización = 'pie' | 'barras' | 'línea' | 'heatmap' | 'tabla';

/**
 * Definición de una visualización
 */
export interface Visualización {
  /** Nombre único de la visualización */
  nombre: string;
  
  /** Tipo de gráfico */
  tipo: TipoDeVisualización;
  
  /** Título visible en el gráfico */
  título: string;
  
  /** Descripción de la visualización */
  descripción: string;
  
  /** Datos para renderizar */
  datos: any;
  
  /** Ruta de archivo donde se guardará (PNG/SVG) */
  rutaDeArchivo: string;
  
  /** Configuración adicional específica del tipo */
  configuración?: {
    [clave: string]: any;
  };
}

/**
 * Genera datos para gráfico pie de distribución SLOC por lenguaje
 */
export function generarDatosGráficoPieSLOC(
  slocPorLenguaje: { [lenguaje: string]: number }
): Visualización {
  const total = Object.values(slocPorLenguaje).reduce((a, b) => a + b, 0);
  
  const etiquetas = Object.keys(slocPorLenguaje);
  const valores = Object.values(slocPorLenguaje);
  const porcentajes = valores.map((v) => ((v / total) * 100).toFixed(1));

  return {
    nombre: 'sloc_por_lenguaje_pie',
    tipo: 'pie',
    título: 'Distribución de SLOC por Lenguaje de Programación',
    descripción: `Total de ${total.toLocaleString('es-ES')} líneas de código distribuidas entre ${etiquetas.length} lenguajes`,
    datos: {
      labels: etiquetas.map((lang, i) => `${lang} (${porcentajes[i]}%)`),
      datasets: [
        {
          data: valores,
          backgroundColor: [
            '#FF6384',
            '#36A2EB',
            '#FFCE56',
            '#4BC0C0',
            '#9966FF',
            '#FF9F40',
          ],
          borderColor: '#fff',
          borderWidth: 2,
        },
      ],
    },
    rutaDeArchivo: 'reports/visualization_sloc_pie.png',
    configuración: {
      responsive: true,
      plugins: {
        legend: {
          position: 'bottom',
        },
      },
    },
  };
}

/**
 * Genera datos para gráfico de barras de costos por módulo
 */
export function generarDatosGráficoBarrasCostos(
  costosPorModulo: { [módulo: string]: number }
): Visualización {
  const módulos = Object.keys(costosPorModulo);
  const costos = Object.values(costosPorModulo);
  const total = costos.reduce((a, b) => a + b, 0);

  return {
    nombre: 'costos_por_modulo_barras',
    tipo: 'barras',
    título: 'Desglose de Costos de Reposición por Módulo',
    descripción: `Costo total de reposición: USD ${total.toLocaleString('es-ES', { maximumFractionDigits: 0 })} distribuido en ${módulos.length} módulos`,
    datos: {
      labels: módulos,
      datasets: [
        {
          label: 'Costo USD',
          data: costos,
          backgroundColor: '#36A2EB',
          borderColor: '#2C5AA0',
          borderWidth: 1,
        },
      ],
    },
    rutaDeArchivo: 'reports/visualization_costos_barras.png',
    configuración: {
      indexAxis: 'x',
      responsive: true,
      plugins: {
        legend: {
          display: false,
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: 'USD',
          },
        },
      },
    },
  };
}

/**
 * Genera datos para gráfico de barras con rango de valoraciones
 */
export function generarDatosGráficoRangoValoraciones(
  valoracionesPorMetodología: {
    [metodología: string]: {
      bajo: number;
      medio: number;
      alto: number;
    };
  }
): Visualización {
  const metodologías = Object.keys(valoracionesPorMetodología);
  
  const datosAlto = metodologías.map((m) => valoracionesPorMetodología[m].alto);
  const datosMedio = metodologías.map((m) => valoracionesPorMetodología[m].medio);
  const datosBajo = metodologías.map((m) => valoracionesPorMetodología[m].bajo);

  return {
    nombre: 'rango_valoraciones_barras',
    tipo: 'barras',
    título: 'Rango de Valoración por Metodología',
    descripción: 'Comparativa de valoraciones bajas, medias y altas entre diferentes metodologías de valuación',
    datos: {
      labels: metodologías,
      datasets: [
        {
          label: 'Escenario Alto',
          data: datosAlto,
          backgroundColor: '#4BC0C0',
          borderColor: '#2A9E8E',
          borderWidth: 1,
        },
        {
          label: 'Escenario Medio',
          data: datosMedio,
          backgroundColor: '#FFCE56',
          borderColor: '#FFA500',
          borderWidth: 1,
        },
        {
          label: 'Escenario Bajo',
          data: datosBajo,
          backgroundColor: '#FF6384',
          borderColor: '#C43A5F',
          borderWidth: 1,
        },
      ],
    },
    rutaDeArchivo: 'reports/visualization_rango_valoraciones.png',
    configuración: {
      indexAxis: 'x',
      responsive: true,
      scales: {
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: 'USD',
          },
        },
      },
    },
  };
}

/**
 * Genera datos para heatmap de sensibilidad DCF
 */
export function generarDatosHeatmapSensibilidad(
  matrizDESensibilidad: {
    wacc: number[];
    crecimiento: number[];
    valores: number[][];
  }
): Visualización {
  // Nota: Los valores de la matriz están en unidades monetarias
  // Se normalizan a porcentaje para mejor visualización en heatmap
  
  const min = Math.min(...matrizDESensibilidad.valores.flat());
  const max = Math.max(...matrizDESensibilidad.valores.flat());
  const rango = max - min;

  const valoresNormalizados = matrizDESensibilidad.valores.map((fila) =>
    fila.map((v) => ((v - min) / rango) * 100)
  );

  return {
    nombre: 'sensibilidad_dcf_heatmap',
    tipo: 'heatmap',
    título: 'Matriz de Sensibilidad DCF: WACC vs Crecimiento',
    descripción: 'Variación de la valoración DCF según cambios en WACC (vertical) y tasa de crecimiento (horizontal). Verde = más optimista, Rojo = más conservador',
    datos: {
      wacc: matrizDESensibilidad.wacc.map((w) => `${(w * 100).toFixed(1)}%`),
      crecimiento: matrizDESensibilidad.crecimiento.map((c) => `${(c * 100).toFixed(1)}%`),
      valores: valoresNormalizados,
      valoresOriginales: matrizDESensibilidad.valores,
    },
    rutaDeArchivo: 'reports/visualization_sensibilidad_heatmap.png',
    configuración: {
      colorScale: 'RdYlGn', // Red-Yellow-Green
      minValue: 0,
      maxValue: 100,
    },
  };
}

/**
 * Genera tabla de sensibilidad para markdown
 */
export function generarTablaSensibilidad(
  matrizDESensibilidad: {
    wacc: number[];
    crecimiento: number[];
    valores: number[][];
  }
): {
  markdown: string;
  html: string;
} {
  // Construir tabla markdown
  let markdown = '| WACC \\ Crecimiento | ';
  matrizDESensibilidad.crecimiento.forEach((c) => {
    markdown += `${(c * 100).toFixed(1)}% | `;
  });
  markdown += '\n';

  // Separador
  markdown += '|---|';
  matrizDESensibilidad.crecimiento.forEach(() => {
    markdown += '---|';
  });
  markdown += '\n';

  // Filas
  matrizDESensibilidad.wacc.forEach((w, i) => {
    markdown += `| ${(w * 100).toFixed(1)}% | `;
    matrizDESensibilidad.valores[i].forEach((valor) => {
      markdown += `$${(valor / 1000000).toFixed(2)}M | `;
    });
    markdown += '\n';
  });

  // Construir tabla HTML
  let html = '<table border="1" style="border-collapse: collapse;">\n';
  html += '<thead>\n<tr>\n<th>WACC \\ Crecimiento</th>\n';
  matrizDESensibilidad.crecimiento.forEach((c) => {
    html += `<th>${(c * 100).toFixed(1)}%</th>\n`;
  });
  html += '</tr>\n</thead>\n<tbody>\n';

  matrizDESensibilidad.wacc.forEach((w, i) => {
    html += '<tr>\n';
    html += `<th>${(w * 100).toFixed(1)}%</th>\n`;
    matrizDESensibilidad.valores[i].forEach((valor) => {
      html += `<td>$${(valor / 1000000).toFixed(2)}M</td>\n`;
    });
    html += '</tr>\n';
  });

  html += '</tbody>\n</table>';

  return { markdown, html };
}

/**
 * Colecta todas las visualizaciones para un reporte
 */
export function generarTodasLasVisualizaciones(
  datos: DatosParaVisualizar
): Visualización[] {
  const visualizaciones: Visualización[] = [];

  if (datos.slocPorLenguaje && Object.keys(datos.slocPorLenguaje).length > 0) {
    visualizaciones.push(generarDatosGráficoPieSLOC(datos.slocPorLenguaje));
  }

  if (datos.costosPorModulo && Object.keys(datos.costosPorModulo).length > 0) {
    visualizaciones.push(generarDatosGráficoBarrasCostos(datos.costosPorModulo));
  }

  if (datos.valoracionesPorMetodología && Object.keys(datos.valoracionesPorMetodología).length > 0) {
    visualizaciones.push(generarDatosGráficoRangoValoraciones(datos.valoracionesPorMetodología));
  }

  if (datos.matrizDESensibilidad) {
    visualizaciones.push(generarDatosHeatmapSensibilidad(datos.matrizDESensibilidad));
  }

  return visualizaciones;
}

export type { DatosParaVisualizar, Visualización };
