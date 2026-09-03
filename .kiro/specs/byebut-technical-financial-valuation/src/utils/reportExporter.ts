/**
 * Report Exporter — Markdown and Excel generation
 *
 * Responsibilities:
 * - Full Markdown report with all valuation sections
 * - Excel workbook with multiple sheets (via exceljs)
 * - Data-real vs estimated differentiation
 * - Multi-currency formatting
 *
 * UPDATED 2026-09-02: Ahora incluye metadata headers/footers
 *
 * Validates: T7.2, T7.3, T7.7, T7.8 (markdown + Excel + risk flags + real vs estimated)
 */

import * as path from 'path';
import * as fs from 'fs';
import type { FlujoDeCajaDescontado } from '../types/valuation';
import type { ConfigDEValoración } from '../config/schema';
import type { ReportMetadata } from './reportMetadata';
import { generarMarkdownHeader, generarMarkdownFooter } from './reportMetadata';
import {
  renderBarChart,
  renderSensitivityMatrix,
  renderValuationSummary,
  BarItem,
} from './asciiCharts';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ValuationData {
  /** Workspace path analyzed */
  rutaWorkspace: string;
  /** Total SLOC counted */
  slocTotal: number;
  /** SLOC per language */
  slocPorLenguaje: Record<string, number>;
  /** Cost base (COCOMO central, LatAm) in USD */
  costoBase: number;
  /** RCN in USD */
  rcn: number;
  /** RCNLD in USD */
  rcnld: number;
  /** DCF result */
  dcf?: FlujoDeCajaDescontado;
  /** Berkus total in USD */
  berkus?: number;
  /** Scorecard LatAm in USD */
  scorecard?: number;
  /** Comparables adjusted median in USD */
  comparables?: number;
  /** Strategic best-case in USD */
  estratégico?: number;
  /** Aggregated range */
  valoración: { bajo: number; medio: number; alto: number };
  /** Active config */
  config: ConfigDEValoración;
  /** Warnings accumulated during pipeline */
  advertencias: string[];
  /** Generation timestamp */
  generadoEn: Date;
  /** Report metadata (optional) */
  metadata?: ReportMetadata;
}

export interface ExportOptions {
  /** Output directory (default: ./reports) */
  outDir?: string;
  /** Whether to write files (default: true) */
  write?: boolean;
  /** USD, EUR, UYU — affects formatting labels only */
  moneda?: string;
}

export interface ExportResult {
  markdownPath?: string;
  markdownContent: string;
  excelPath?: string;
  /** Paths of all written files */
  archivos: string[];
}

// ─── Markdown Generator ───────────────────────────────────────────────────────

/**
 * Generate a full Markdown valuation report.
 */
export function generarMarkdown(data: ValuationData, opts: ExportOptions = {}): string {
  const fecha   = data.generadoEn.toISOString().split('T')[0];
  const moneda  = opts.moneda ?? 'USD';
  const config  = data.config;

  // ASCII summary chart
  const barItems: BarItem[] = [
    { label: 'RCN',          value: data.rcn,                   displayValue: fUSD(data.rcn) },
    { label: 'RCNLD',        value: data.rcnld,                 displayValue: fUSD(data.rcnld) },
    ...(data.dcf        ? [{ label: 'DCF',        value: data.dcf.valorEmpresa,       displayValue: fUSD(data.dcf.valorEmpresa) }] : []),
    ...(data.berkus     ? [{ label: 'Berkus',     value: data.berkus,                 displayValue: fUSD(data.berkus) }] : []),
    ...(data.scorecard  ? [{ label: 'Scorecard',  value: data.scorecard,              displayValue: fUSD(data.scorecard) }] : []),
    ...(data.comparables ? [{ label: 'Comparables', value: data.comparables,          displayValue: fUSD(data.comparables) }] : []),
    ...(data.estratégico ? [{ label: 'Estratégico', value: data.estratégico,          displayValue: fUSD(data.estratégico) }] : []),
  ];

  const asciiBar = renderBarChart(barItems, {
    title: `Valoración por Metodología (${moneda})`,
    color: false,  // Markdown doesn't support ANSI
    width: 58,
    prefix: '$',
  });

  const summaryBox = renderValuationSummary(
    data.valoración.bajo, data.valoración.medio, data.valoración.alto,
    { color: false },
  );

  // Sensitivity matrix (if DCF present)
  let sensitivitySection = '';
  if (data.dcf) {
    const mx = data.dcf.matrizDeSensibilidad;
    const matrixAscii = renderSensitivityMatrix(mx.waccValues, mx.growthValues, mx.grid, { color: false });
    sensitivitySection = `
## 8. Análisis de Sensibilidad DCF

\`\`\`
${matrixAscii}
\`\`\`

- Variaciones de WACC: ${mx.waccValues.map((w) => `${(w * 100).toFixed(0)}%`).join(', ')}
- Variaciones de crecimiento: ${mx.growthValues.map((g) => `${(g * 100).toFixed(0)}%`).join(', ')}
`;
  }

  // DCF projections table (if present)
  let dcfTable = '';
  if (data.dcf) {
    const rows = data.dcf.proyecciones.map((p) =>
      `| Año ${p.año} | ${fUSD(p.ingresos)} | ${(p.tasaDeCrecimiento * 100).toFixed(0)}% | ${fUSD(p.ebitda)} | ${fUSD(p.flujoDeCajaLibre)} | ${fUSD(p.valorPresente)} |`,
    ).join('\n');
    dcfTable = `
| Año | Ingresos | Crecimiento | EBITDA | FCL | VP |
|-----|----------|-------------|--------|-----|-----|
${rows}

**VPN Flujos:** ${fUSD(data.dcf.vpnFlujos)}  
**Valor Terminal:** ${fUSD(data.dcf.valorTerminal)} → **VP Terminal:** ${fUSD(data.dcf.vpTerminal)}  
**Valor Empresa (DCF):** ${fUSD(data.dcf.valorEmpresa)}
`;
  }

  // Warnings section
  const advertenciasSection = data.advertencias.length > 0
    ? `\n## ⚠ Advertencias\n\n${data.advertencias.map((a) => `- ${a}`).join('\n')}\n`
    : '';

  // SLOC table
  const slocRows = Object.entries(data.slocPorLenguaje)
    .filter(([, v]) => v > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([lang, sloc]) => {
      const pct = data.slocTotal > 0 ? ((sloc / data.slocTotal) * 100).toFixed(1) : '0.0';
      return `| ${lang} | ${sloc.toLocaleString()} | ${pct}% |`;
    })
    .join('\n');

  const mainContent = `# Reporte de Valoración Técnico-Financiera — ByeBut

**Fecha:** ${fecha}  
**Workspace:** \`${data.rutaWorkspace}\`  
**Moneda base:** ${moneda}  
**WACC LatAm (central):** ${(config.rangoDeWACC.latAm.medio * 100).toFixed(0)}%  

---

## 1. Resumen Ejecutivo

\`\`\`
${summaryBox}
\`\`\`

---

## 2. Métricas de Código

| Lenguaje | SLOC | % |
|----------|------|---|
${slocRows || '| — | — | — |'}

**SLOC Total:** ${data.slocTotal.toLocaleString()}

---

## 3. Costos de Desarrollo (COCOMO II)

| Métrica | Valor |
|---------|-------|
| Costo base LatAm (central) | ${fUSD(data.costoBase)} |
| Tarifa LatAm/h | ${fUSD(config.tasasDEDesarrollador.latAm.medio)}/h |
| EAF (producto multiplicadores) | 0.756 |
| Parámetro A | ${config.parámetrosDECOCOMO.a} |
| Parámetro B | ${config.parámetrosDECOCOMO.b} |

---

## 4. Metodologías de Valoración

\`\`\`
${asciiBar}
\`\`\`

| Metodología | Valor (${moneda}) | Tipo |
|-------------|----------------|------|
| RCN | ${fUSD(data.rcn)} | Costo — real/estimado |
| RCNLD | ${fUSD(data.rcnld)} | Costo depreciado — estimado |
${data.dcf        ? `| DCF | ${fUSD(data.dcf.valorEmpresa)} | Ingresos — **supuesto** |\n` : ''}${data.berkus     ? `| Berkus | ${fUSD(data.berkus)} | VC — estimado |\n` : ''}${data.scorecard  ? `| Scorecard | ${fUSD(data.scorecard)} | VC — estimado |\n` : ''}${data.comparables ? `| Comparables | ${fUSD(data.comparables)} | Mercado — datos 2026 |\n` : ''}${data.estratégico ? `| Estratégico | ${fUSD(data.estratégico)} | M&A — supuesto |\n` : ''}

> **Nota:** Filas marcadas como _supuesto_ dependen de ARR real no verificado.

---

## 5. DCF — Proyecciones a ${data.dcf?.supuestos.años ?? 5} Años

${dcfTable || '_DCF no calculado (ARR = 0 o no configurado)_'}

---

## 6. Deuda Técnica e Infraestructura

- Depreciación aplicada a RCNLD: **20%** (tasa media de obsolescencia)
- Deuda técnica: ⚠ _Requiere análisis ESLint/Pylint para cuantificación exacta_
- Costos infraestructura: ⚠ _Configurar en \`datosDelMercado\` del YAML_

---

## 7. Supuestos Clave

| Parámetro | Valor | Fuente | Confianza |
|-----------|-------|--------|-----------|
| WACC LatAm | ${(config.rangoDeWACC.latAm.medio * 100).toFixed(0)}% | Benchmark VC LatAm | Media |
| EAF COCOMO | 0.756 | Multiplicadores documentados | Alta |
| Descuento LatAm comparables | 30% | Bessemer / Meritech 2026 | Media |
| Tarifa LatAm/h | ${fUSD(config.tasasDEDesarrollador.latAm.medio)} | Rates.dev + Glassdoor 2026 | Alta |
| Factor IA acceleration | 2–4× | OpenAI / GitHub Copilot benchmarks | Baja–Media |

${sensitivitySection}

${advertenciasSection}

---

## 9. Brechas de Datos

Las siguientes métricas mejorarían la precisión:

1. **ARR real** — requerido para DCF y Comparables
2. **Churn mensual** — afecta proyecciones DCF
3. **Número de clientes activos** — Scorecard tracción
4. **Contratos en pipeline** — Berkus factor ventas
5. **Costos infra mensuales reales** — Railway, Vercel, Supabase

---

> _Generado automáticamente por ByeBut Valuation System — ${data.generadoEn.toISOString()}_  
> _Este reporte es orientativo. Cifras de ARR y crecimiento son estimadas hasta disponer de datos reales._
`;

  // Add metadata header and footer if available
  if (data.metadata) {
    const header = generarMarkdownHeader(data.metadata);
    const footer = generarMarkdownFooter(data.metadata);
    return header + mainContent + footer;
  }
  
  return mainContent;
}

// ─── Excel Workbook ───────────────────────────────────────────────────────────

/**
 * Generate an Excel workbook with multiple sheets.
 * Uses exceljs — returns Buffer for writing or streaming.
 */
export async function generarExcel(
  data: ValuationData,
  _opts: ExportOptions = {},
): Promise<Buffer> {
  // Dynamic import to keep startup fast when Excel isn't needed
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ByeBut Valuation System';
  wb.created = data.generadoEn;

  // ── Sheet 1: Resumen Ejecutivo ────────────────────────────────────────────
  const wsResumen = wb.addWorksheet('Resumen Ejecutivo');
  addHeader(wsResumen, 'Valoración ByeBut — Resumen Ejecutivo');
  wsResumen.addRow([]);
  wsResumen.addRow(['Workspace', data.rutaWorkspace]);
  wsResumen.addRow(['Fecha', data.generadoEn.toISOString().split('T')[0]]);
  wsResumen.addRow(['WACC LatAm', `${(data.config.rangoDeWACC.latAm.medio * 100).toFixed(0)}%`]);
  wsResumen.addRow([]);
  wsResumen.addRow(['', 'Valor (USD)']);
  wsResumen.addRow(['🔽 Bajo',  data.valoración.bajo]);
  wsResumen.addRow(['◆ Medio', data.valoración.medio]);
  wsResumen.addRow(['🔼 Alto',  data.valoración.alto]);
  formatCurrencyRows(wsResumen, [7, 8, 9], 2);
  autoWidth(wsResumen);

  // ── Sheet 2: Metodologías ─────────────────────────────────────────────────
  const wsMet = wb.addWorksheet('Metodologías');
  addHeader(wsMet, 'Valoración por Metodología');
  wsMet.addRow([]);
  wsMet.addRow(['Metodología', 'Valor (USD)', 'Tipo']);
  wsMet.addRow(['RCN',    data.rcn,    'Costo directo']);
  wsMet.addRow(['RCNLD',  data.rcnld,  'Costo depreciado']);
  if (data.dcf)        wsMet.addRow(['DCF',         data.dcf.valorEmpresa, 'Flujos descontados']);
  if (data.berkus)     wsMet.addRow(['Berkus',      data.berkus,           'VC method']);
  if (data.scorecard)  wsMet.addRow(['Scorecard',   data.scorecard,        'VC method']);
  if (data.comparables) wsMet.addRow(['Comparables', data.comparables,     'Mercado']);
  if (data.estratégico) wsMet.addRow(['Estratégico', data.estratégico,     'M&A']);
  // Currency format for col B starting row 4
  for (let r = 4; r <= wsMet.rowCount; r++) {
    const cell = wsMet.getRow(r).getCell(2);
    if (typeof cell.value === 'number') {
      cell.numFmt = '"$"#,##0';
    }
  }
  autoWidth(wsMet);

  // ── Sheet 3: DCF Proyecciones ─────────────────────────────────────────────
  if (data.dcf) {
    const wsDCF = wb.addWorksheet('DCF');
    addHeader(wsDCF, 'DCF — Proyecciones a 5 Años');
    wsDCF.addRow([]);
    wsDCF.addRow(['Año', 'Ingresos', 'Crecimiento', 'EBITDA', 'Capex', 'FCL', 'Valor Presente']);
    data.dcf.proyecciones.forEach((p) => {
      wsDCF.addRow([
        `Año ${p.año}`,
        p.ingresos,
        p.tasaDeCrecimiento,
        p.ebitda,
        p.capex,
        p.flujoDeCajaLibre,
        p.valorPresente,
      ]);
    });
    wsDCF.addRow([]);
    wsDCF.addRow(['VPN Flujos', data.dcf.vpnFlujos]);
    wsDCF.addRow(['Valor Terminal', data.dcf.valorTerminal]);
    wsDCF.addRow(['VP Terminal', data.dcf.vpTerminal]);
    wsDCF.addRow(['Valor Empresa', data.dcf.valorEmpresa]);
    autoWidth(wsDCF);
  }

  // ── Sheet 4: Sensibilidad DCF ─────────────────────────────────────────────
  if (data.dcf) {
    const wsSens = wb.addWorksheet('Sensibilidad DCF');
    const mx = data.dcf.matrizDeSensibilidad;
    addHeader(wsSens, 'Sensibilidad DCF — Valor Empresa');
    wsSens.addRow([]);
    // Header row: WACC \ Growth, then growth values
    const headerRow = ['WACC \\ Growth', ...mx.growthValues.map((g) => `${(g * 100).toFixed(0)}%`)];
    wsSens.addRow(headerRow);
    mx.grid.forEach((row, i) => {
      const label = `${(mx.waccValues[i] * 100).toFixed(0)}%`;
      wsSens.addRow([label, ...row]);
    });
    autoWidth(wsSens);
  }

  // ── Sheet 5: Supuestos ────────────────────────────────────────────────────
  const wsSupuestos = wb.addWorksheet('Supuestos');
  addHeader(wsSupuestos, 'Supuestos y Parámetros');
  wsSupuestos.addRow([]);
  wsSupuestos.addRow(['Parámetro', 'Valor', 'Unidad', 'Fuente']);
  wsSupuestos.addRow(['WACC LatAm', data.config.rangoDeWACC.latAm.medio, '%', 'Benchmark VC LatAm']);
  wsSupuestos.addRow(['Tasa LatAm/h', data.config.tasasDEDesarrollador.latAm.medio, 'USD/h', 'Rates.dev 2026']);
  wsSupuestos.addRow(['COCOMO A', data.config.parámetrosDECOCOMO.a, '', 'COCOMO II 2000']);
  wsSupuestos.addRow(['COCOMO B', data.config.parámetrosDECOCOMO.b, '', 'COCOMO II 2000']);
  wsSupuestos.addRow(['EAF', 0.756, '', 'Producto multiplicadores']);
  wsSupuestos.addRow(['Descuento LatAm', 0.30, '%', 'Bessemer/Meritech 2026']);
  wsSupuestos.addRow(['Horas/persona-mes', 152, 'h', 'Estándar COCOMO']);
  if (data.advertencias.length > 0) {
    wsSupuestos.addRow([]);
    wsSupuestos.addRow(['⚠ Advertencias', '', '', '']);
    data.advertencias.forEach((a) => wsSupuestos.addRow(['', a, '', '']));
  }
  autoWidth(wsSupuestos);

  // ── Sheet 6: SLOC ─────────────────────────────────────────────────────────
  const wsSloc = wb.addWorksheet('SLOC');
  addHeader(wsSloc, 'Distribución SLOC');
  wsSloc.addRow([]);
  wsSloc.addRow(['Lenguaje', 'SLOC', '% del Total']);
  Object.entries(data.slocPorLenguaje)
    .filter(([, v]) => v > 0)
    .sort(([, a], [, b]) => b - a)
    .forEach(([lang, sloc]) => {
      const pct = data.slocTotal > 0 ? sloc / data.slocTotal : 0;
      wsSloc.addRow([lang, sloc, pct]);
    });
  wsSloc.addRow(['TOTAL', data.slocTotal, 1]);
  autoWidth(wsSloc);

  // ── Sheet 7: Metadata ─────────────────────────────────────────────────────
  if (data.metadata) {
    const wsMeta = wb.addWorksheet('Metadata');
    addHeader(wsMeta, 'Report Metadata');
    wsMeta.addRow([]);
    wsMeta.addRow(['Campo', 'Valor']);
    wsMeta.addRow(['Report ID', data.metadata.reportId]);
    wsMeta.addRow(['Generated At', data.metadata.generatedAt.toISOString()]);
    wsMeta.addRow(['Config Hash', data.metadata.configHash]);
    wsMeta.addRow(['Tool Version', data.metadata.toolVersion]);
    wsMeta.addRow(['Git Commit', data.metadata.codeSnapshot.commitHash || 'N/A']);
    wsMeta.addRow(['Git Branch', data.metadata.codeSnapshot.branch || 'N/A']);
    wsMeta.addRow(['Workspace Dirty', data.metadata.codeSnapshot.isDirty ? 'Yes' : 'No']);
    wsMeta.addRow(['Total SLOC', data.metadata.codeSnapshot.totalSLOC]);
    wsMeta.addRow(['Files Analyzed', data.metadata.codeSnapshot.filesAnalyzed]);
    wsMeta.addRow(['Report Valid', data.metadata.isValid ? 'Yes' : 'No']);
    if (data.metadata.invalidatedBy && data.metadata.invalidatedBy.length > 0) {
      wsMeta.addRow(['Invalidation Reasons', data.metadata.invalidatedBy.join('; ')]);
    }
    autoWidth(wsMeta);
  }

  return wb.xlsx.writeBuffer() as unknown as Promise<Buffer>;
}

// ─── Export orchestrator ──────────────────────────────────────────────────────

/**
 * Write both Markdown and Excel to disk.
 * Returns paths to generated files.
 */
export async function exportarReportes(
  data: ValuationData,
  opts: ExportOptions = {},
): Promise<ExportResult> {
  const outDir  = opts.outDir ?? path.join(process.cwd(), 'reports');
  const write   = opts.write ?? true;
  const archivos: string[] = [];

  const markdownContent = generarMarkdown(data, opts);

  let markdownPath: string | undefined;
  let excelPath:    string | undefined;

  if (write) {
    fs.mkdirSync(outDir, { recursive: true });

    markdownPath = path.join(outDir, 'valuation_report.md');
    fs.writeFileSync(markdownPath, markdownContent, 'utf-8');
    archivos.push(markdownPath);

    try {
      const buf = await generarExcel(data, opts);
      excelPath = path.join(outDir, 'valuation_workbook.xlsx');
      fs.writeFileSync(excelPath, buf);
      archivos.push(excelPath);
    } catch (err) {
      // exceljs may fail in certain environments — non-fatal
      console.warn(`[Export] Excel generation skipped: ${err instanceof Error ? err.message : err}`);
    }
  }

  return { markdownPath, markdownContent, excelPath, archivos };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fUSD(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${Math.round(n / 1_000)}K`;
  return `$${n.toLocaleString('en-US')}`;
}

function addHeader(ws: import('exceljs').Worksheet, title: string): void {
  const row = ws.addRow([title]);
  row.font = { bold: true, size: 14 };
}

function formatCurrencyRows(
  ws: import('exceljs').Worksheet,
  rowNums: number[],
  colNum: number,
): void {
  rowNums.forEach((r) => {
    const cell = ws.getRow(r).getCell(colNum);
    cell.numFmt = '"$"#,##0';
  });
}

function autoWidth(ws: import('exceljs').Worksheet): void {
  ws.columns.forEach((col) => {
    let max = 10;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const len = cell.value ? String(cell.value).length : 0;
      if (len > max) max = len;
    });
    col.width = Math.min(max + 2, 50);
  });
}
