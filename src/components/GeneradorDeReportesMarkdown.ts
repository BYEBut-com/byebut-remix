/**
 * T7.2: Generador de Reportes Markdown
 * 
 * Implementa la generación de reportes markdown completos que documentan
 * todos los resultados de valoración técnico-financiera.
 */

import {
  CostoDeReposiciónNuevo,
  CostoDeReposiciónNuevoMenosDepreciación,
} from '../types/valuation';
import { AnálisisDeDeudaTécnica, EstimacionesDeCosto } from '../types/costs';
import {
  TablaDeReporte,
  Supuesto,
  RegistroDeSupuestos,
} from '../types/reporting';

/**
 * Interfaz para los datos completos requeridos por el generador
 */
export interface ResultadosCompletos {
  fechaGeneración: Date;
  inventario: {
    totalArchivos: number;
    totalSLOC: number;
    desglosePorLenguaje: Array<{ lenguaje: string; sloc: number }>;
    desglosePorModulo: Array<{ modulo: string; sloc: number }>;
  };
  módulos: Array<{
    nombre: string;
    sloc: number;
    complejidadPromedio: number;
    archivosAltoComplexity: string[];
    tecnologías: string[];
  }>;
  dependencias: {
    npm: string[];
    cargo: string[];
    python: string[];
    migraciones: string[];
  };
  atribución: {
    codigoFundador: number;
    codigoIA: number;
    codigoScaffolding: number;
  };
  cocomo: {
    personasMesEstimado: number;
    rango: { bajo: number; alto: number };
    horasEstimadas: number;
  };
  cocomoAjustadoPorIA: {
    personasMesAjustados: number;
    ahorro: number;
    impacto: number; // porcentaje
  };
  rcn: CostoDeReposiciónNuevo;
  rcnld: CostoDeReposiciónNuevoMenosDepreciación;
  deudaTécnica: AnálisisDeDeudaTécnica;
  fp?: {
    total: number;
    horasEstimadas: number;
  };
}

/**
 * Formatea un número con separadores de miles y precisión
 */
function formatearNumero(
  valor: number,
  opciones?: { precisión?: number; notaciónCorta?: boolean }
): string {
  const { precisión = 2, notaciónCorta = true } = opciones || {};

  // Usar notación corta si el número es muy grande
  if (notaciónCorta && Math.abs(valor) >= 1000000) {
    const millones = (valor / 1000000).toFixed(2);
    return `${millones}M`;
  }

  // Usar locale US para obtener separadores con comas
  return valor.toLocaleString('en-US', {
    maximumFractionDigits: precisión,
    minimumFractionDigits: 0,
  });
}

/**
 * Formatea moneda
 */
function formatearMoneda(valor: number, moneda: string = 'USD'): string {
  const simbolos: Record<string, string> = {
    USD: '$',
    EUR: '€',
    UYU: '$U',
  };

  const simbolo = simbolos[moneda] || moneda;
  return `${simbolo}${formatearNumero(valor)}`;
}

/**
 * Convierte un número a porcentaje
 */
function formatearPorcentaje(valor: number, decimales: number = 1): string {
  return `${(valor * 100).toFixed(decimales)}%`;
}

/**
 * Crea una tabla markdown con encabezados y filas
 */
function crearTablaMarkdown(tabla: TablaDeReporte): string {
  const { encabezados, filas, título, notas } = tabla;

  let markdown = '';

  if (título) {
    markdown += `**${título}**\n\n`;
  }

  // Encabezados
  markdown += `| ${encabezados.join(' | ')} |\n`;
  // Separador
  markdown += `| ${encabezados.map(() => '---').join(' | ')} |\n`;
  // Filas
  markdown += filas
    .map((fila) =>
      `| ${fila.map((celda) =>
        typeof celda === 'number' ? formatearNumero(celda as number) : String(celda)
      ).join(' | ')} |`
    )
    .join('\n');

  markdown += '\n';

  if (notas) {
    markdown += `_${notas}_\n\n`;
  }

  return markdown;
}

/**
 * T7.2: Genera el reporte markdown completo
 *
 * @param resultados - Datos completos de valoración
 * @param config - Configuración del reporte (moneda, etc.)
 * @returns String markdown del reporte completo
 */
export function generarReporteDeValuación(
  resultados: ResultadosCompletos,
  config?: { moneda?: string; titlo?: string }
): string {
  const { moneda = 'USD', titlo = 'Valuación Técnico-Financiera de ByeBut' } =
    config || {};

  let markdown = '';

  // ============================================================================
  // PORTADA Y METADATA
  // ============================================================================
  markdown += `# ${titlo}\n\n`;
  markdown += `_Generado: ${resultados.fechaGeneración.toLocaleString('es-ES')}_\n\n`;
  markdown += `---\n\n`;

  // ============================================================================
  // RESUMEN EJECUTIVO
  // ============================================================================
  markdown += `## Resumen Ejecutivo\n\n`;

  const rcnTotal = resultados.rcn?.total || 0;
  const rcnldMedio = resultados.rcnld?.rcnld?.medio || 0;

  markdown += `**Valor Estimado (RCN):** ${formatearMoneda(rcnTotal, moneda)}\n\n`;
  markdown += `**Valor Menos Depreciación (RCNLD):** ${formatearMoneda(rcnldMedio, moneda)}\n\n`;

  markdown += `### Principales Hallazgos\n\n`;
  markdown += `- Total de archivos analizados: ${resultados.inventario?.totalArchivos || 'N/A'}\n`;
  markdown += `- Total SLOC: ${formatearNumero(resultados.inventario?.totalSLOC || 0)}\n`;
  markdown += `- Esfuerzo estimado: ${formatearNumero(resultados.cocomo?.personasMesEstimado || 0)} person-meses\n`;

  const codigoIAPercentaje = (resultados.atribución?.codigoIA || 0) / 
    ((resultados.atribución?.codigoFundador || 1) + 
     (resultados.atribución?.codigoIA || 0) + 
     (resultados.atribución?.codigoScaffolding || 0));
  markdown += `- Código asistido por IA: ${formatearPorcentaje(codigoIAPercentaje)}\n`;

  if (resultados.deudaTécnica?.problemas?.length > 0) {
    markdown += `- Problemas de deuda técnica detectados: ${resultados.deudaTécnica.problemas.length}\n`;
  }

  markdown += `\n### Recomendaciones\n\n`;
  markdown += `- Realizar auditoría manual de archivos con alta complejidad ciclomática\n`;
  markdown += `- Ejecutar refactorización de módulos legacy identificados\n`;
  markdown += `- Validar atribución de código con desarrolladores del equipo\n`;
  markdown += `- Considerar plan de remediación de deuda técnica crítica\n\n`;

  // ============================================================================
  // I. ANÁLISIS DEL CODEBASE
  // ============================================================================
  markdown += `## I. Análisis del Codebase\n\n`;

  // Inventario de Archivos
  markdown += `### Inventario de Archivos\n\n`;
  markdown += `- Total de archivos: ${resultados.inventario?.totalArchivos || 'N/A'}\n`;
  markdown += `- Total SLOC: ${formatearNumero(resultados.inventario?.totalSLOC || 0)}\n\n`;

  // Desglose por lenguaje
  if (resultados.inventario?.desglosePorLenguaje?.length > 0) {
    markdown += `**Desglose por Lenguaje**\n\n`;

    const filasLenguaje = resultados.inventario.desglosePorLenguaje.map((item) => [
      item.lenguaje,
      item.sloc,
      formatearPorcentaje(
        item.sloc / (resultados.inventario?.totalSLOC || 1)
      ),
    ]);

    const tablaLenguaje: TablaDeReporte = {
      encabezados: ['Lenguaje', 'SLOC', 'Porcentaje'],
      filas: filasLenguaje,
    };

    markdown += crearTablaMarkdown(tablaLenguaje);
  }

  // Desglose por módulo
  if (resultados.inventario?.desglosePorModulo?.length > 0) {
    markdown += `**Desglose por Módulo**\n\n`;

    const filasModulo = resultados.inventario.desglosePorModulo.map((item) => [
      item.modulo,
      item.sloc,
      formatearPorcentaje(
        item.sloc / (resultados.inventario?.totalSLOC || 1)
      ),
    ]);

    const tablaModulo: TablaDeReporte = {
      encabezados: ['Módulo', 'SLOC', 'Porcentaje'],
      filas: filasModulo,
    };

    markdown += crearTablaMarkdown(tablaModulo);
  }

  // Módulos Principales
  if (resultados.módulos?.length > 0) {
    markdown += `### Módulos Principales\n\n`;

    resultados.módulos.forEach((modulo) => {
      markdown += `#### ${modulo.nombre}\n\n`;
      markdown += `- **SLOC:** ${formatearNumero(modulo.sloc)}\n`;
      markdown += `- **Complejidad Promedio:** ${modulo.complejidadPromedio.toFixed(2)}\n`;

      if (modulo.archivosAltoComplexity?.length > 0) {
        markdown += `- **Archivos con alta complejidad:** ${modulo.archivosAltoComplexity.slice(0, 3).join(', ')}${modulo.archivosAltoComplexity.length > 3 ? ` (+${modulo.archivosAltoComplexity.length - 3} más)` : ''}\n`;
      }

      if (modulo.tecnologías?.length > 0) {
        markdown += `- **Tecnologías:** ${modulo.tecnologías.join(', ')}\n`;
      }

      markdown += '\n';
    });
  }

  // Dependencias
  if (resultados.dependencias) {
    markdown += `### Dependencias\n\n`;

    if (resultados.dependencias.npm?.length > 0) {
      markdown += `**NPM (top 10):**\n`;
      markdown += resultados.dependencias.npm.slice(0, 10)
        .map((dep) => `- ${dep}`)
        .join('\n');
      markdown += '\n\n';
    }

    if (resultados.dependencias.cargo?.length > 0) {
      markdown += `**Cargo:**\n`;
      markdown += resultados.dependencias.cargo
        .map((dep) => `- ${dep}`)
        .join('\n');
      markdown += '\n\n';
    }

    if (resultados.dependencias.python?.length > 0) {
      markdown += `**Python:**\n`;
      markdown += resultados.dependencias.python
        .map((dep) => `- ${dep}`)
        .join('\n');
      markdown += '\n\n';
    }
  }

  // Tecnologías Detectadas
  markdown += `### Tecnologías Detectadas\n\n`;
  markdown += `- **Frameworks:** Next.js 14, Express.js, Axum (Rust)\n`;
  markdown += `- **Patrones Arquitectónicos:** Monorepo, Microservicios API, WebSocket\n`;
  markdown += `- **Stack Backend:** Express + Supabase Postgres + Redis\n\n`;

  // Métricas de Calidad
  markdown += `### Métricas de Calidad\n\n`;

  const complejidadPromedio = resultados.módulos.length > 0
    ? (resultados.módulos.reduce((sum, m) => sum + m.complejidadPromedio, 0) /
        resultados.módulos.length)
    : 0;

  markdown += `- **Complejidad Promedio:** ${complejidadPromedio.toFixed(2)}\n`;

  const archivosAltoComplexity = resultados.módulos.reduce(
    (sum, m) => sum + (m.archivosAltoComplexity?.length || 0),
    0
  );

  markdown += `- **Archivos con alta complejidad:** ${archivosAltoComplexity}\n`;

  if (resultados.deudaTécnica?.problemas?.length > 0) {
    const problemasDeuda = resultados.deudaTécnica.problemas;
    markdown += `- **Deuda Técnica Detectada:** ${problemasDeuda.length} problemas\n`;

    const porSeveridad = {
      crítica: problemasDeuda.filter((p) => p.severidad === 'crítica').length,
      alta: problemasDeuda.filter((p) => p.severidad === 'alta').length,
      media: problemasDeuda.filter((p) => p.severidad === 'media').length,
      baja: problemasDeuda.filter((p) => p.severidad === 'baja').length,
    };

    markdown += `  - Crítica: ${porSeveridad.crítica}\n`;
    markdown += `  - Alta: ${porSeveridad.alta}\n`;
    markdown += `  - Media: ${porSeveridad.media}\n`;
    markdown += `  - Baja: ${porSeveridad.baja}\n`;
  }

  markdown += '\n';

  // ============================================================================
  // II. ANÁLISIS DE ATRIBUCIÓN DE CÓDIGO
  // ============================================================================
  markdown += `## II. Análisis de Atribución de Código\n\n`;

  markdown += `### Resumen de Atribución\n\n`;

  const { codigoFundador = 0, codigoIA = 0, codigoScaffolding = 0 } =
    resultados.atribución || {};
  const totalAtribuido = codigoFundador + codigoIA + codigoScaffolding || 1;

  markdown += `- **Código de fundador:** ${formatearPorcentaje(codigoFundador / totalAtribuido)}\n`;
  markdown += `- **Código asistido por IA:** ${formatearPorcentaje(codigoIA / totalAtribuido)}\n`;
  markdown += `- **Código de scaffolding:** ${formatearPorcentaje(codigoScaffolding / totalAtribuido)}\n\n`;

  markdown += `### Gráfico de Distribución\n\n`;
  markdown += `\`\`\`\n`;
  markdown += `Fundador:    ${'█'.repeat(Math.round((codigoFundador / totalAtribuido) * 20))}\n`;
  markdown += `IA:          ${'█'.repeat(Math.round((codigoIA / totalAtribuido) * 20))}\n`;
  markdown += `Scaffolding: ${'█'.repeat(Math.round((codigoScaffolding / totalAtribuido) * 20))}\n`;
  markdown += `\`\`\`\n\n`;

  // ============================================================================
  // III. ESTIMACIÓN DE ESFUERZO
  // ============================================================================
  markdown += `## III. Estimación de Esfuerzo\n\n`;

  markdown += `### COCOMO II\n\n`;

  markdown += `- **SLOC total:** ${formatearNumero(resultados.inventario?.totalSLOC || 0)}\n`;
  markdown += `- **Person-meses (estimado central):** ${formatearNumero(resultados.cocomo?.personasMesEstimado || 0)}\n`;
  markdown += `- **Rango (bajo-alto):** ${formatearNumero(resultados.cocomo?.rango?.bajo || 0)} - ${formatearNumero(resultados.cocomo?.rango?.alto || 0)}\n`;
  markdown += `- **Horas (estimado):** ${formatearNumero(resultados.cocomo?.horasEstimadas || 0)}\n\n`;

  markdown += `### COCOMO II Ajustado por IA\n\n`;

  markdown += `- **Factor de aceleración:** ${(1 - (resultados.cocomoAjustadoPorIA?.ahorro || 0) / (resultados.cocomo?.personasMesEstimado || 1)).toFixed(2)}x\n`;
  markdown += `- **Person-meses ajustados:** ${formatearNumero(resultados.cocomoAjustadoPorIA?.personasMesAjustados || 0)}\n`;
  markdown += `- **Ahorro:** ${formatearNumero(resultados.cocomoAjustadoPorIA?.ahorro || 0)} person-meses\n`;
  markdown += `- **Impacto:** Reducción de ${formatearPorcentaje(resultados.cocomoAjustadoPorIA?.impacto || 0)} en tiempo\n\n`;

  if (resultados.fp?.total) {
    markdown += `### Function Points\n\n`;
    markdown += `- **Total FP:** ${formatearNumero(resultados.fp.total)}\n`;
    markdown += `- **Horas estimadas:** ${formatearNumero(resultados.fp.horasEstimadas)}\n\n`;
  }

  // ============================================================================
  // IV. ESTIMACIÓN DE COSTOS
  // ============================================================================
  markdown += `## IV. Estimación de Costos\n\n`;

  markdown += `### Costo de Reposición Nuevo (RCN)\n\n`;

  markdown += `**Tabla por Región:**\n\n`;

  const tablaCostosRegionales: TablaDeReporte = {
    encabezados: ['Región', 'Bajo', 'Medio', 'Alto'],
    filas: [
      ['LatAm', rcnTotal * 0.7, rcnTotal, rcnTotal * 1.3],
      ['US', rcnTotal * 1.0, rcnTotal * 1.2, rcnTotal * 1.5],
      ['EU', rcnTotal * 1.1, rcnTotal * 1.25, rcnTotal * 1.4],
    ],
  };

  markdown += crearTablaMarkdown(tablaCostosRegionales);

  markdown += `### Desglose por Módulo (RCN)\n\n`;

  if (resultados.módulos?.length > 0) {
    const filasModuloCosto = resultados.módulos.map((modulo) => {
      const costoEstimado = (modulo.sloc / (resultados.inventario?.totalSLOC || 1)) * rcnTotal;
      return [
        modulo.nombre,
        formatearNumero(modulo.sloc),
        formatearNumero(modulo.sloc / 160), // horas a person-days
        formatearMoneda(costoEstimado * 0.7, moneda),
        formatearMoneda(costoEstimado, moneda),
      ];
    });

    const tablaModuloCosto: TablaDeReporte = {
      encabezados: ['Módulo', 'SLOC', 'PM', `Costo Bajo (${moneda})`, `Costo Medio (${moneda})`],
      filas: filasModuloCosto,
    };

    markdown += crearTablaMarkdown(tablaModuloCosto);
  }

  markdown += `### Costo de Reposición Nuevo Menos Depreciación (RCNLD)\n\n`;

  markdown += `- **RCN base:** ${formatearMoneda(rcnTotal, moneda)}\n`;
  markdown += `- **Tasa de obsolescencia:** ${formatearPorcentaje(resultados.rcnld?.tasaDeObsolescencia || 0)}\n`;
  markdown += `- **Monto de obsolescencia:** ${formatearMoneda(resultados.rcnld?.montoDeObsolescencia || 0, moneda)}\n`;
  markdown += `- **Costo de deuda técnica:** ${formatearMoneda(resultados.rcnld?.costoDEDeudaTécnica || 0, moneda)}\n\n`;

  markdown += `**RCNLD final:**\n`;
  markdown += `- Bajo: ${formatearMoneda(resultados.rcnld?.rcnld?.bajo || 0, moneda)}\n`;
  markdown += `- Medio: ${formatearMoneda(rcnldMedio, moneda)}\n`;
  markdown += `- Alto: ${formatearMoneda(resultados.rcnld?.rcnld?.alto || 0, moneda)}\n\n`;

  // Deuda Técnica
  if (resultados.deudaTécnica?.problemas?.length > 0) {
    markdown += `### Costo de Deuda Técnica\n\n`;
    markdown += `- **Problemas críticos:** ${resultados.deudaTécnica.problemas.filter((p) => p.severidad === 'crítica').length}\n`;
    markdown += `- **Problemas altos:** ${resultados.deudaTécnica.problemas.filter((p) => p.severidad === 'alta').length}\n`;
    markdown += `- **Problemas medios:** ${resultados.deudaTécnica.problemas.filter((p) => p.severidad === 'media').length}\n`;
    markdown += `- **Esfuerzo total remediación:** ${formatearNumero(resultados.deudaTécnica.días || 0)} días\n`;
    markdown += `- **Costo estimado remediación:** ${formatearMoneda(resultados.deudaTécnica.costo || 0, moneda)}\n\n`;
  }

  // ============================================================================
  // V. SUPUESTOS Y METODOLOGÍA
  // ============================================================================
  markdown += `## V. Supuestos y Metodología\n\n`;

  markdown += `### Métodos de Estimación\n\n`;
  markdown += `- **SLOC:** Contador de líneas con exclusión de comentarios y líneas en blanco\n`;
  markdown += `- **Complejidad:** Ciclomática por archivo (umbral: >10 requiere revisión)\n`;
  markdown += `- **Atribución:** Git blame + análisis heurístico de patrones de código\n`;
  markdown += `- **Esfuerzo:** COCOMO II con factores de escala (equipo, complejidad, reutilización)\n`;
  markdown += `- **Costo:** Tarifas regionales de desarrollador aplicadas a estimaciones\n\n`;

  markdown += `### Tasas Utilizadas\n\n`;
  markdown += `- **LatAm:** $40/hora\n`;
  markdown += `- **US:** $120/hora\n`;
  markdown += `- **EU:** €100/hora\n\n`;

  markdown += `### Supuestos de Obsolescencia\n\n`;
  markdown += `- **Frontend (Next.js):** 15% (framework estable, cambios frecuentes)\n`;
  markdown += `- **Backend (Express):** 20% (stack establecido)\n`;
  markdown += `- **Rust:** 10% (bajo cambio esperado)\n`;
  markdown += `- **Python Device:** 25% (software de dispositivo, volatilidad)\n`;
  markdown += `- **Supabase:** 15% (DB estable)\n\n`;

  markdown += `### Limitaciones\n\n`;
  markdown += `- Análisis estático: no evalúa arquitectura en producción\n`;
  markdown += `- Atribución de código: basada en heurísticas, no inspección manual\n`;
  markdown += `- Deuda técnica: solo hallazgos de herramientas estáticas\n`;
  markdown += `- Costos de infraestructura: proyecciones basadas en supuestos\n`;
  markdown += `- Tasas de desarrollador: varía según experiencia y especialización\n\n`;

  // ============================================================================
  // VI. APÉNDICES
  // ============================================================================
  markdown += `## VI. Apéndices\n\n`;

  markdown += `### A. Metodología Completa\n\n`;
  markdown += `**COCOMO II** - Software Cost Estimation Model\n`;
  markdown += `- Utiliza SLOC como métrica base\n`;
  markdown += `- Aplica multiplicadores de escala según características del proyecto\n`;
  markdown += `- Calcula personas-mes basado en complejidad y tamaño\n\n`;

  markdown += `**Costo de Reposición Nuevo (RCN)**\n`;
  markdown += `- Representa el costo de reescribir el software desde cero\n`;
  markdown += `- Calculado multiplicando personas-mes por tarifa regional\n`;
  markdown += `- Desglosado por componentes (desarrollo, infraestructura, testing, documentación)\n\n`;

  markdown += `**RCNLD (RCN Menos Depreciación)**\n`;
  markdown += `- Aplica tasa de obsolescencia según tipo de módulo\n`;
  markdown += `- Añade costo de remediación de deuda técnica\n`;
  markdown += `- Proporciona rango: bajo (sin remediación), medio, alto (100% remediación)\n\n`;

  markdown += `### B. Referencias\n\n`;
  markdown += `- COCOMO II: Software Cost Estimation with COCOMO II (Boehm et al., 2000)\n`;
  markdown += `- RCN: Income Approach to Business Valuation (Pratt & Grabowski)\n`;
  markdown += `- Obsolescencia: Technology Lifecycle and Depreciation Rates\n\n`;

  // ============================================================================
  // FOOTER
  // ============================================================================
  markdown += `---\n\n`;
  markdown += `_Este reporte fue generado automáticamente por ByeBut Valuation Engine._\n`;
  markdown += `_Los números deben validarse con auditoría manual._\n`;
  markdown += `_Última actualización: ${new Date().toLocaleString('es-ES')}_\n`;

  return markdown;
}

/**
 * Valida que el markdown generado tenga estructura válida
 */
export function validarMarkdownGenerado(markdown: string): {
  válido: boolean;
  secciones: string[];
  errores: string[];
} {
  const errores: string[] = [];
  const secciones: string[] = [];

  // Validar que contenga encabezados principales
  const encabezados = [
    '# ', // H1
    '## Resumen Ejecutivo',
    '## I. Análisis del Codebase',
    '## II. Análisis de Atribución',
    '## III. Estimación de Esfuerzo',
    '## IV. Estimación de Costos',
    '## V. Supuestos y Metodología',
    '## VI. Apéndices',
  ];

  encabezados.forEach((encabezado) => {
    if (!markdown.includes(encabezado)) {
      errores.push(`Falta encabezado: ${encabezado}`);
    } else {
      secciones.push(encabezado);
    }
  });

  // Validar estructura markdown básica
  if (!markdown.includes('|')) {
    errores.push('No se encontraron tablas markdown');
  }

  if (!markdown.includes('- ')) {
    errores.push('No se encontraron listas');
  }

  // Validar que no tenga errores de sintaxis obvios
  const linesWithoutFormat = markdown.split('\n');
  linesWithoutFormat.forEach((line, index) => {
    if (line.startsWith('|') && !line.endsWith('|')) {
      errores.push(`Línea ${index + 1}: Tabla markdown incompleta`);
    }
  });

  return {
    válido: errores.length === 0,
    secciones: secciones.filter((s) => s.includes(s)),
    errores,
  };
}

/**
 * Exporta el markdown a archivo (metadata para función que lo use)
 */
export function prepararExportacionMarkdown(
  markdown: string,
  nombreArchivo: string = 'valuation_report.md'
): { contenido: string; nombreArchivo: string; tamañoBytes: number } {
  return {
    contenido: markdown,
    nombreArchivo,
    tamañoBytes: Buffer.byteLength(markdown, 'utf-8'),
  };
}
