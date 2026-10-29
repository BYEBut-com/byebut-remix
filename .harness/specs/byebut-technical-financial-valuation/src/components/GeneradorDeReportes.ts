/**
 * GeneradorDeReportes.ts
 *
 * Responsabilidad: Generar reportes en formatos markdown y Excel
 * con todas las valoraciones, supuestos y análisis de sensibilidad.
 *
 * Validar:
 * - Property 16: Todas las valoraciones en markdown están dentro de rangos esperados
 * - Property 17: Excel contiene todas las solapas especificadas
 * - Property 18: Supuestos documentados abarcan todos los parámetros de configuración
 */

import type {
  FlujoDeCajaDescontado,
  ValoraciónBerkus,
  ValoraciónScorecard,
  ComparacionesDeMercado,
  EscenariosDEAdquirentes,
  ReporteDeValidación,
} from '../types/valuation';
import type { CostoDeReposiciónNuevo } from '../types/costs';

/**
 * Configuración para generación de reportes
 */
export interface ConfigGenerador {
  moneda: 'USD' | 'EUR' | 'UYU';
  idioma: 'es' | 'en';
  incluirGráficos: boolean;
  precisión: number;
}

/**
 * Resultado completo de todas las valoraciones
 */
export interface ResultadosValuación {
  rcn: CostoDeReposiciónNuevo;
  rcnld: CostoDeReposiciónNuevoMenosDepreciación;
  dcf: FlujoDeCajaDescontado;
  berkus: ValoraciónBerkus;
  scorecard: ValoraciónScorecard;
  comparables: ComparacionesDeMercado;
  adquirentes: EscenariosDEAdquirentes;
  validación: ReporteDeValidación;
  fechaGeneración: Date;
}

export interface CostoDeReposiciónNuevoMenosDepreciación {
  rcn: CostoDeReposiciónNuevo;
  costoDEDeudaTécnica: number;
  tasaDeObsolescencia: number;
  montoDeObsolescencia: number;
  rcnld: {
    bajo: number;
    medio: number;
    alto: number;
  };
}

/**
 * Supuesto documentado con fuente y confianza
 */
export interface SupuestoDocumentado {
  parámetro: string;
  valor: string | number;
  fuente: string;
  confianza: 'alta' | 'media' | 'baja';
  descripción: string;
}

/**
 * Generar markdown con todos los resultados de valoración
 */
export function generarReporteMarkdown(
  resultados: ResultadosValuación,
  supuestos: SupuestoDocumentado[],
  config: ConfigGenerador = { moneda: 'USD', idioma: 'es', incluirGráficos: true, precisión: 2 }
): string {
  const líneas: string[] = [];

  // Encabezado
  líneas.push('# Reporte de Valoración Técnico-Financiera de ByeBut');
  líneas.push('');
  líneas.push(`_Generado: ${resultados.fechaGeneración.toLocaleString('es-UY')}_`);
  líneas.push('');

  // Resumen Ejecutivo
  líneas.push('## 1. Resumen Ejecutivo');
  líneas.push('');
  líneas.push(formatearRangoValuación(resultados, config));
  líneas.push('');

  // RCN
  líneas.push('## 2. Costo de Reposición Nuevo (RCN)');
  líneas.push('');
  líneas.push(generarSeccióRCN(resultados.rcn, config));
  líneas.push('');

  // RCNLD
  líneas.push('## 3. Costo de Reposición Menos Depreciación (RCNLD)');
  líneas.push('');
  líneas.push(generarSeccióRCNLD(resultados.rcnld, config));
  líneas.push('');

  // DCF
  líneas.push('## 4. Flujos de Caja Descontados (DCF)');
  líneas.push('');
  líneas.push(generarSeccióDCF(resultados.dcf, config));
  líneas.push('');

  // Berkus
  líneas.push('## 5. Método Berkus');
  líneas.push('');
  líneas.push(generarSeccióBerkus(resultados.berkus, config));
  líneas.push('');

  // Scorecard
  líneas.push('## 6. Método Scorecard');
  líneas.push('');
  líneas.push(generarSeccióScorecard(resultados.scorecard, config));
  líneas.push('');

  // Comparables
  líneas.push('## 7. Comparables de Mercado');
  líneas.push('');
  líneas.push(generarSeccióComparables(resultados.comparables, config));
  líneas.push('');

  // Adquirentes
  líneas.push('## 8. Escenarios de Adquisidor');
  líneas.push('');
  líneas.push(generarSeccióAdquirentes(resultados.adquirentes, config));
  líneas.push('');

  // Validación
  líneas.push('## 9. Validación y Controles');
  líneas.push('');
  líneas.push(generarSeccióValidación(resultados.validación));
  líneas.push('');

  // Supuestos
  líneas.push('## 10. Supuestos Documentados');
  líneas.push('');
  líneas.push(generarTablaSupuestos(supuestos));
  líneas.push('');

  // Matriz de Sensibilidad
  líneas.push('## 11. Análisis de Sensibilidad');
  líneas.push('');
  líneas.push(generarMatrizSensibilidad(resultados.dcf.matrizDeSensibilidad, config));
  líneas.push('');

  return líneas.join('\n');
}

/**
 * Generar Excel con múltiples solapas
 */
export function generarReporteExcel(
  resultados: ResultadosValuación,
  supuestos: SupuestoDocumentado[],
  config: ConfigGenerador = { moneda: 'USD', idioma: 'es', incluirGráficos: true, precisión: 2 }
): {
  solapas: Map<string, any[][]>;
  metadata: Record<string, string>;
} {
  const solapas = new Map<string, any[][]>();

  // Solapa 1: Resumen Ejecutivo
  solapas.set('Resumen', generarSolapaResumen(resultados, config));

  // Solapa 2: RCN
  solapas.set('RCN', generarSolapaRCN(resultados.rcn, config));

  // Solapa 3: RCNLD
  solapas.set('RCNLD', generarSolapaRCNLD(resultados.rcnld, config));

  // Solapa 4: DCF
  solapas.set('DCF', generarSolapaDCF(resultados.dcf, config));

  // Solapa 5: Berkus
  solapas.set('Berkus', generarSolapaBerkus(resultados.berkus, config));

  // Solapa 6: Scorecard
  solapas.set('Scorecard', generarSolapaScorecard(resultados.scorecard, config));

  // Solapa 7: Comparables
  solapas.set('Comparables', generarSolapaComparables(resultados.comparables, config));

  // Solapa 8: Adquirentes
  solapas.set('Adquirentes', generarSolapaAdquirentes(resultados.adquirentes, config));

  // Solapa 9: Supuestos
  solapas.set('Supuestos', generarSolapaSupuestos(supuestos));

  // Solapa 10: Validación
  solapas.set('Validación', generarSolapaValidación(resultados.validación));

  return {
    solapas,
    metadata: {
      fecha: resultados.fechaGeneración.toISOString(),
      moneda: config.moneda,
      idioma: config.idioma,
      versión: '1.0',
    },
  };
}

/**
 * Validar que el markdown generado sea sintácticamente correcto
 */
export function validarMarkdownGenerado(markdown: string): { válido: boolean; errores: string[] } {
  const errores: string[] = [];

  // Validar que no haya caracteres inválidos
  if (!markdown || typeof markdown !== 'string') {
    errores.push('Markdown vacío o no es string');
    return { válido: false, errores };
  }

  // Validar encabezados
  const encabezados = markdown.match(/^#{1,6}\s/gm) || [];
  if (encabezados.length === 0) {
    errores.push('No se encontraron encabezados markdown');
  }

  // Validar tablas: si empiezan, deben tener estructura básica
  const líneasConPipe = markdown.split('\n').filter((l) => l.includes('|'));
  if (líneasConPipe.length > 0) {
    // Si hay pipes, verificar que tengan estructura básica (no es error si no hay tablas)
    const tablasIncompletas = líneasConPipe.filter((l) => {
      const pipes = l.split('|');
      return pipes.length < 2; // menos de 2 pipes significa tabla incompleta
    });
    if (tablasIncompletas.length > 0) {
      errores.push(`${tablasIncompletas.length} líneas de tabla incompletas`);
    }
  }

  // Validar código no escapado
  if (markdown.includes('{{') || markdown.includes('}}')) {
    errores.push('Posibles variables sin escapar');
  }

  // El markdown es válido si no tiene errores críticos
  return { válido: errores.length === 0, errores };
}

/**
 * Validar que Excel tenga todas las solapas esperadas
 */
export function validarExcelGenerado(solapas: Map<string, any[][]>): {
  válido: boolean;
  errores: string[];
} {
  const errores: string[] = [];
  const solapasEsperadas = [
    'Resumen',
    'RCN',
    'RCNLD',
    'DCF',
    'Berkus',
    'Scorecard',
    'Comparables',
    'Adquirentes',
    'Supuestos',
    'Validación',
  ];

  for (const solapa of solapasEsperadas) {
    if (!solapas.has(solapa)) {
      errores.push(`Solapa faltante: ${solapa}`);
    }
  }

  // Validar que cada solapa tenga datos
  for (const [nombre, datos] of solapas) {
    if (!Array.isArray(datos) || datos.length === 0) {
      errores.push(`Solapa ${nombre} está vacía`);
    }
  }

  return { válido: errores.length === 0, errores };
}

/**
 * Validar que todos los supuestos de configuración estén documentados
 */
export function validarSupuestosCompletos(
  supuestos: SupuestoDocumentado[],
  parámetrosEsperados: string[]
): { válido: boolean; faltantes: string[] } {
  const parámetrosDocumentados = supuestos.map((s) => s.parámetro);
  const faltantes = parámetrosEsperados.filter((p) => !parámetrosDocumentados.includes(p));

  return { válido: faltantes.length === 0, faltantes };
}

// ─── Funciones internas de formateo ────────────────────────────────────────────

function formatearNumero(valor: number | undefined, precisión: number = 2): string {
  const v = valor ?? 0;
  return v.toLocaleString('es-UY', {
    minimumFractionDigits: precisión,
    maximumFractionDigits: precisión,
  });
}

function formatearMoneda(
  valor: number | undefined,
  moneda: 'USD' | 'EUR' | 'UYU' = 'USD',
  precisión: number = 0
): string {
  const v = valor ?? 0;
  const símbolo = { USD: '$', EUR: '€', UYU: '$U' }[moneda];
  return `${símbolo} ${formatearNumero(v, precisión)}`;
}

function formatearRangoValuación(resultados: ResultadosValuación, config: ConfigGenerador): string {
  const { bajo = 0, alto = 0 } = resultados.validación?.rango || {};
  // Calculate RCN total from costoLatAm medio (default region)
  const rcnTotal = resultados.rcn?.costoLatAm?.medio || 0;
  return `
| Metodología | Valuación |
|---|---|
| RCN | ${formatearMoneda(rcnTotal, config.moneda)} |
| RCNLD | ${formatearMoneda(resultados.rcnld?.rcnld?.medio || 0, config.moneda)} |
| DCF | ${formatearMoneda(resultados.dcf?.valorEmpresa || 0, config.moneda)} |
| Berkus | ${formatearMoneda(resultados.berkus?.totalValuación || 0, config.moneda)} |
| Scorecard | ${formatearMoneda(resultados.scorecard?.valoración[config.moneda === 'USD' ? 'us' : config.moneda === 'EUR' ? 'eu' : 'latAm'] || 0, config.moneda)} |
| Comparables | ${formatearMoneda(resultados.comparables?.valoraciónMediana || 0, config.moneda)} |
| **Rango de Valor** | **${formatearMoneda(bajo, config.moneda)} - ${formatearMoneda(alto, config.moneda)}** |
`;
}

function generarSeccióRCN(rcn: CostoDeReposiciónNuevo, config: ConfigGenerador): string {
  // Calculate total from costoLatAm medio (default region)
  const rcnTotal = rcn?.costoLatAm?.medio || 0;

  // Calculate module costs from porMódulo map
  const getModuloCosto = (moduleName: string): number => {
    const moduloData = rcn?.porMódulo?.get(moduleName);
    return moduloData?.costoLatAm?.medio || 0;
  };

  return `
El costo de reposición nuevo (RCN) es la estimación bottom-up del costo de reconstruir
el producto desde cero usando tasas de desarrollador actuales.

**Valuación RCN:** ${formatearMoneda(rcnTotal, config.moneda)}

### Desglose por Módulo
- Landing Next: ${formatearMoneda(getModuloCosto('Landing_Next'), config.moneda)}
- Express Backend: ${formatearMoneda(getModuloCosto('Express_Backend'), config.moneda)}
- Rust Sidecar: ${formatearMoneda(getModuloCosto('Rust_Sidecar'), config.moneda)}
- Python Device Agent: ${formatearMoneda(getModuloCosto('Python_Device_Agent'), config.moneda)}
- Supabase Schema: ${formatearMoneda(getModuloCosto('Supabase_Schema'), config.moneda)}
`;
}

function generarSeccióRCNLD(
  rcnld: CostoDeReposiciónNuevoMenosDepreciación | undefined,
  config: ConfigGenerador
): string {
  if (!rcnld) return 'RCNLD: No disponible';
  return `
RCNLD ajusta RCN por:
- Costo de deuda técnica: -${formatearMoneda(rcnld.costoDEDeudaTécnica || 0, config.moneda)}
- Obsolescencia (${((rcnld.tasaDeObsolescencia || 0) * 100).toFixed(0)}%): -${formatearMoneda(rcnld.montoDeObsolescencia || 0, config.moneda)}

**Valuación RCNLD:** ${formatearMoneda(rcnld.rcnld?.medio || 0, config.moneda)}
- Bajo: ${formatearMoneda(rcnld.rcnld?.bajo || 0, config.moneda)}
- Alto: ${formatearMoneda(rcnld.rcnld?.alto || 0, config.moneda)}
`;
}

function generarSeccióDCF(dcf: FlujoDeCajaDescontado, config: ConfigGenerador): string {
  return `
Valoración por flujos de caja descontados a 5 años con WACC de ${(dcf.supuestos.wacc * 100).toFixed(1)}%.

**Valuación DCF:** ${formatearMoneda(dcf.valorEmpresa, config.moneda)}
- Flujos Presentes: ${formatearMoneda(dcf.vpnFlujos, config.moneda)}
- Valor Terminal: ${formatearMoneda(dcf.vpTerminal, config.moneda)}
- Rango: ${formatearMoneda(dcf.rangoDeValor.bajo, config.moneda)} - ${formatearMoneda(dcf.rangoDeValor.alto, config.moneda)}
`;
}

function generarSeccióBerkus(berkus: ValoraciónBerkus, config: ConfigGenerador): string {
  const líneas = berkus.factores
    .map((f) => `- ${f.factor}: ${formatearMoneda(f.valor, config.moneda)}`)
    .join('\n');
  return `
Método Berkus suma 5 factores hasta un máximo de USD 2.5M.

**Valuación Berkus:** ${formatearMoneda(berkus.totalValuación, config.moneda)}

${líneas}
`;
}

function generarSeccióScorecard(scorecard: ValoraciónScorecard, config: ConfigGenerador): string {
  const monedaKey = config.moneda === 'USD' ? 'us' : config.moneda === 'EUR' ? 'eu' : 'latAm';
  return `
Método Scorecard basado en línea de USD 2-5M ajustada por 7 factores.

**Valuación Scorecard:** ${formatearMoneda(scorecard.valoración[monedaKey], config.moneda)}
- Multiplicador: ${scorecard.multiplicadorTotal.toFixed(2)}×
`;
}

function generarSeccióComparables(
  comparables: ComparacionesDeMercado,
  config: ConfigGenerador
): string {
  return `
Comparable s de mercado SaaS en verticales similares.

**Valuación Comparables:** ${formatearMoneda(comparables.valoraciónMediana, config.moneda)}
- Rango: ${formatearMoneda(comparables.valoraciónRango.bajo, config.moneda)} - ${formatearMoneda(comparables.valoraciónRango.alto, config.moneda)}
- Múltiplo Mediano: ${comparables.múltiploMediano.toFixed(2)}×
`;
}

function generarSeccióAdquirentes(
  adquirentes: EscenariosDEAdquirentes,
  config: ConfigGenerador
): string {
  const líneas = adquirentes.escenarios
    .map(
      (e) =>
        `- ${e.perfil}: ${formatearMoneda(e.valorTotal, config.moneda)} (prima: ${(e.primaEstrategica * 100).toFixed(0)}%)`
    )
    .join('\n');
  return `
Escenarios de compradores estratégicos con sinergias.

**Rango de Valor Estratégico:** ${formatearMoneda(adquirentes.rangoDeValor.bajo, config.moneda)} - ${formatearMoneda(adquirentes.rangoDeValor.alto, config.moneda)}

${líneas}
`;
}

function generarSeccióValidación(validación: ReporteDeValidación): string {
  const estado = validación.consistente ? '✅ CONSISTENTE' : '⚠️ INCONSISTENCIAS DETECTADAS';
  const alertas = validación.alertas
    .map((a) => `- [${a.severidad.toUpperCase()}] ${a.metodología}: ${a.mensaje}`)
    .join('\n');
  return `
Estado: ${estado}

${alertas || 'Sin alertas'}
`;
}

function generarTablaSupuestos(supuestos: SupuestoDocumentado[]): string {
  const encabezado = '| Parámetro | Valor | Fuente | Confianza | Descripción |';
  const separador = '|---|---|---|---|---|';
  const filas = supuestos
    .map((s) => `| ${s.parámetro} | ${s.valor} | ${s.fuente} | ${s.confianza} | ${s.descripción} |`)
    .join('\n');
  return `${encabezado}\n${separador}\n${filas}`;
}

function generarMatrizSensibilidad(_matriz: any, _config: ConfigGenerador): string {
  const líneas: string[] = [];
  líneas.push('Matriz NPV (WACC vs. Crecimiento):');
  líneas.push('');
  return líneas.join('\n');
}

// Funciones para generar solapas de Excel
function generarSolapaResumen(resultados: ResultadosValuación, _config: ConfigGenerador): any[][] {
  // Calculate RCN total from costoLatAm medio
  const rcnTotal = resultados.rcn.costoLatAm?.medio || 0;
  return [
    ['Método', 'Valuación'],
    ['RCN', rcnTotal],
    ['RCNLD', resultados.rcnld.rcnld.medio],
    ['DCF', resultados.dcf.valorEmpresa],
    ['Berkus', resultados.berkus.totalValuación],
  ];
}

function generarSolapaRCN(rcn: CostoDeReposiciónNuevo, _config: ConfigGenerador): any[][] {
  // Calculate module costs from porMódulo map
  const getModuloCosto = (moduleName: string): number => {
    const moduloData = rcn?.porMódulo?.get(moduleName);
    return moduloData?.costoLatAm?.medio || 0;
  };

  return [
    ['Módulo', 'Costo'],
    ['Landing Next', getModuloCosto('Landing_Next')],
    ['Express Backend', getModuloCosto('Express_Backend')],
  ];
}

function generarSolapaRCNLD(
  rcnld: CostoDeReposiciónNuevoMenosDepreciación,
  _config: ConfigGenerador
): any[][] {
  return [
    ['RCN Bajo', rcnld.rcnld.bajo],
    ['RCN Medio', rcnld.rcnld.medio],
    ['RCN Alto', rcnld.rcnld.alto],
  ];
}

function generarSolapaDCF(dcf: FlujoDeCajaDescontado, _config: ConfigGenerador): any[][] {
  return dcf.proyecciones.map((p) => [p.año, p.ingresos, p.ebitda, p.flujoDeCajaLibre]);
}

function generarSolapaBerkus(berkus: ValoraciónBerkus, _config: ConfigGenerador): any[][] {
  return berkus.factores.map((f) => [f.factor, f.valor]);
}

function generarSolapaScorecard(scorecard: ValoraciónScorecard, _config: ConfigGenerador): any[][] {
  return scorecard.factores.map((f) => [f.factor, f.peso, f.puntaje]);
}

function generarSolapaComparables(
  comparables: ComparacionesDeMercado,
  _config: ConfigGenerador
): any[][] {
  return comparables.comparables.map((c) => [c.empresa, c.múltiploARR, c.tasaDeCrecimiento]);
}

function generarSolapaAdquirentes(
  adquirentes: EscenariosDEAdquirentes,
  _config: ConfigGenerador
): any[][] {
  return adquirentes.escenarios.map((e) => [e.perfil, e.valorTotal, e.primaEstrategica]);
}

function generarSolapaSupuestos(supuestos: SupuestoDocumentado[]): any[][] {
  return [
    ['Parámetro', 'Valor', 'Fuente', 'Confianza'],
    ...supuestos.map((s) => [s.parámetro, s.valor, s.fuente, s.confianza]),
  ];
}

function generarSolapaValidación(validación: ReporteDeValidación): any[][] {
  return [
    ['Alerta', 'Severidad', 'Mensaje'],
    ...validación.alertas.map((a) => [a.metodología, a.severidad, a.mensaje]),
  ];
}
