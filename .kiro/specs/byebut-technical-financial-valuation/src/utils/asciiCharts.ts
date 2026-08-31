/**
 * ASCII Charts — CLI visualizations for the Valuation System
 *
 * Renders terminal-friendly charts for:
 * - Bar chart: valuation by methodology
 * - Horizontal bar: SLOC distribution by language
 * - Sensitivity matrix: DCF heatmap
 * - Progress bar: pipeline phase indicator
 *
 * Validates: T7.4, T5.1 (visual output for CLI)
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BarItem {
  label: string;
  value: number;
  /** Optional display value (overrides formatted number) */
  displayValue?: string;
}

export interface ChartOptions {
  /** Width of the chart in characters (default: 60) */
  width?: number;
  /** Currency symbol prefix (default: '') */
  prefix?: string;
  /** Color codes: auto-disabled if NO_COLOR is set */
  color?: boolean;
  /** Title rendered above the chart */
  title?: string;
}

// ─── ANSI colors (gracefully disabled when NO_COLOR is set) ──────────────────

const COLORS = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  dim:    '\x1b[2m',
  cyan:   '\x1b[36m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  blue:   '\x1b[34m',
  magenta: '\x1b[35m',
  red:    '\x1b[31m',
  white:  '\x1b[37m',
  bgBlue: '\x1b[44m',
};

function c(code: string, text: string, useColor: boolean): string {
  if (!useColor || process.env.NO_COLOR) return text;
  return `${code}${text}${COLORS.reset}`;
}

// ─── Horizontal bar chart ─────────────────────────────────────────────────────

/**
 * Render a horizontal bar chart for comparing valuations across methodologies.
 *
 * @example
 * ```
 * ╔════════════════════════════════════╗
 * ║  Valoración por Metodología (USD) ║
 * ╠════════════════════════════════════╣
 * ║ RCN        ████████████  $450,000 ║
 * ║ DCF        ██████        $280,000 ║
 * ║ Berkus     ████████      $350,000 ║
 * ╚════════════════════════════════════╝
 * ```
 */
export function renderBarChart(items: BarItem[], opts: ChartOptions = {}): string {
  const width    = opts.width   ?? 60;
  const useColor = opts.color   ?? true;
  const prefix   = opts.prefix  ?? '';
  const title    = opts.title   ?? 'Comparación de Valores';

  if (items.length === 0) return '(sin datos)';

  const maxValue = Math.max(...items.map((i) => i.value), 1);
  const maxLabel = Math.max(...items.map((i) => i.label.length), 6);
  const barWidth = width - maxLabel - 18; // room for label + value
  const innerWidth = width - 2;

  const sep  = '═'.repeat(innerWidth);
  const top  = `╔${sep}╗`;
  const mid  = `╠${sep}╣`;
  const bot  = `╚${sep}╝`;

  const titleLine = centrar(c(COLORS.bold, title, useColor), innerWidth);

  const rows = items.map((item) => {
    const filled = Math.round((item.value / maxValue) * barWidth);
    const empty  = barWidth - filled;
    const bar    = c(COLORS.cyan, '█'.repeat(Math.max(0, filled)), useColor) +
                   c(COLORS.dim, '░'.repeat(Math.max(0, empty)), useColor);
    const label  = item.label.padEnd(maxLabel);
    const val    = item.displayValue ?? `${prefix}${formatNum(item.value)}`;
    const valPad = val.padStart(12);
    return `║ ${label} ${bar} ${valPad} ║`;
  });

  return [top, `║${titleLine}║`, mid, ...rows, bot].join('\n');
}

// ─── SLOC distribution chart ──────────────────────────────────────────────────

/**
 * Render a percentage bar chart for language distribution.
 *
 * @example
 * ```
 * TypeScript ████████████████████░░░░  68.3%  (12,450 SLOC)
 * Python     ████░░░░░░░░░░░░░░░░░░░  14.2%  ( 2,580 SLOC)
 * Rust       ███░░░░░░░░░░░░░░░░░░░░   9.8%  ( 1,780 SLOC)
 * ```
 */
export function renderSLOCChart(
  slocPorLenguaje: Record<string, number>,
  opts: ChartOptions = {},
): string {
  const width    = opts.width   ?? 50;
  const useColor = opts.color   ?? true;
  const title    = opts.title   ?? 'Distribución SLOC por Lenguaje';

  const total = Object.values(slocPorLenguaje).reduce((s, v) => s + v, 0);
  if (total === 0) return '(sin datos SLOC)';

  const entries = Object.entries(slocPorLenguaje)
    .filter(([, v]) => v > 0)
    .sort(([, a], [, b]) => b - a);

  const maxLabel = Math.max(...entries.map(([k]) => k.length), 8);
  const BAR_W = width;

  const colorPalette = [
    COLORS.cyan, COLORS.green, COLORS.yellow, COLORS.blue,
    COLORS.magenta, COLORS.red, COLORS.white,
  ];

  const lines: string[] = [c(COLORS.bold, `\n  ${title}`, useColor), ''];

  entries.forEach(([lang, sloc], idx) => {
    const pct     = (sloc / total) * 100;
    const filled  = Math.round((pct / 100) * BAR_W);
    const empty   = BAR_W - filled;
    const clr     = colorPalette[idx % colorPalette.length];
    const bar     = c(clr, '█'.repeat(Math.max(0, filled)), useColor) +
                    c(COLORS.dim, '░'.repeat(Math.max(0, empty)), useColor);
    const label   = lang.padEnd(maxLabel);
    const pctStr  = `${pct.toFixed(1)}%`.padStart(6);
    const slocStr = `(${formatNum(sloc)} SLOC)`.padStart(14);
    lines.push(`  ${label} ${bar} ${pctStr}  ${slocStr}`);
  });

  lines.push('');
  lines.push(c(COLORS.dim, `  Total: ${formatNum(total)} SLOC`, useColor));
  return lines.join('\n');
}

// ─── Sensitivity heatmap ──────────────────────────────────────────────────────

/**
 * Render a DCF sensitivity matrix as an ASCII heatmap.
 * Higher values → brighter color.
 *
 * @example
 * ```
 *           Growth →
 *  WACC ↓  -20%    -10%     0%    +10%    +20%
 *    35%  $220K   $310K  $400K   $510K   $640K
 *    40%  $190K   $265K  $340K   $430K   $540K
 *    45%  $160K   $225K  $290K   $360K   $460K
 * ```
 */
export function renderSensitivityMatrix(
  waccValues: number[],
  growthValues: number[],
  grid: number[][],
  opts: ChartOptions = {},
): string {
  const useColor = opts.color ?? true;
  const title    = opts.title ?? 'Sensibilidad DCF — Valor Empresa (USD)';

  const allValues = grid.flat().filter((v) => v > 0);
  const minVal = Math.min(...allValues, 0);
  const maxVal = Math.max(...allValues, 1);

  const colW = 10;
  const labelW = 7;

  const headerCells = growthValues
    .map((g) => `${g >= 0 ? '+' : ''}${(g * 100).toFixed(0)}%`.padStart(colW))
    .join('');

  const lines: string[] = [
    '',
    c(COLORS.bold, `  ${title}`, useColor),
    '',
    `  ${'WACC ↓'.padEnd(labelW)}  Growth → ${headerCells}`,
    '  ' + '─'.repeat(labelW + 2 + headerCells.length + 10),
  ];

  grid.forEach((row, i) => {
    const waccLabel = `${(waccValues[i] * 100).toFixed(0)}%`.padEnd(labelW);
    const cells = row.map((val) => {
      const normalized = maxVal > minVal ? (val - minVal) / (maxVal - minVal) : 0.5;
      const clr = normalized > 0.75 ? COLORS.green
                : normalized > 0.5  ? COLORS.cyan
                : normalized > 0.25 ? COLORS.yellow
                : COLORS.red;
      const txt = formatCompact(val).padStart(colW);
      return c(clr, txt, useColor);
    }).join('');
    lines.push(`  ${waccLabel}  ${cells}`);
  });

  lines.push('');
  return lines.join('\n');
}

// ─── Valuation range summary ──────────────────────────────────────────────────

/**
 * Render a compact valuation range box.
 *
 * @example
 * ```
 * ┌─────────────────────────────────────┐
 * │  Valoración ByeBut (LatAm, USD)     │
 * │  ▼ Bajo:  $280,000                  │
 * │  ◆ Medio: $420,000  ← central       │
 * │  ▲ Alto:  $640,000                  │
 * └─────────────────────────────────────┘
 * ```
 */
export function renderValuationSummary(
  bajo: number,
  medio: number,
  alto: number,
  opts: ChartOptions = {},
): string {
  const useColor = opts.color ?? true;
  const innerW = 41;
  const sep = '─'.repeat(innerW);

  const lines = [
    `┌${sep}┐`,
    `│  ${c(COLORS.bold, 'Valoración ByeBut (LatAm, USD)', useColor).padEnd(innerW - 1)}│`,
    `│  ${c(COLORS.dim,   '▼ Bajo: ', useColor)}${c(COLORS.yellow, formatUSD(bajo),  useColor).padEnd(innerW - 10)}│`,
    `│  ${c(COLORS.cyan,  '◆ Medio:', useColor)} ${c(COLORS.bold + COLORS.green, formatUSD(medio), useColor)} ← central${' '.repeat(Math.max(0, innerW - 24 - formatUSD(medio).length))}│`,
    `│  ${c(COLORS.dim,   '▲ Alto: ', useColor)}${c(COLORS.green, formatUSD(alto),   useColor).padEnd(innerW - 10)}│`,
    `└${sep}┘`,
  ];

  return lines.join('\n');
}

// ─── Progress bar ─────────────────────────────────────────────────────────────

/**
 * Render a single-line progress bar for pipeline phases.
 *
 * @example  [████████████░░░░░░░░]  60%  Análisis de codebase
 */
export function renderProgressBar(
  porcentaje: number,
  mensaje: string,
  width: number = 20,
  useColor: boolean = true,
): string {
  const pct     = Math.max(0, Math.min(100, porcentaje));
  const filled  = Math.round((pct / 100) * width);
  const empty   = width - filled;
  const bar     = c(COLORS.cyan, '█'.repeat(filled), useColor) +
                  c(COLORS.dim, '░'.repeat(empty), useColor);
  const pctStr  = `${pct.toFixed(0)}%`.padStart(4);
  return `[${bar}] ${pctStr}  ${mensaje}`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatNum(n: number): string {
  return n.toLocaleString('en-US');
}

function formatUSD(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n}`;
}

function formatCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n}`;
}

function centrar(text: string, width: number): string {
  // Strip ANSI when measuring visible length
  const visible = text.replace(/\x1b\[[0-9;]*m/g, '');
  const pad = Math.max(0, width - visible.length);
  const left  = Math.floor(pad / 2);
  const right = pad - left;
  return ' '.repeat(left) + text + ' '.repeat(right);
}
