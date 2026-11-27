/**
 * Forecast de la Escuadra — tendencia de squareness y de checks.
 *
 * Fuente: `.agents/data/square/history.jsonl` (serie temporal que el
 * engine ya persiste por sweep). Modelo: regresión lineal simple sobre
 * los últimos N puntos — mismo enfoque determinista que
 * `compass/predictions.ts`, aplicado a conformidad en vez de rumbo.
 *
 * Honestidad (heredada del Compass):
 *  - < MIN_POINTS → status 'insufficient_data' (nunca inventa).
 *  - R² bajo → confidence baja, el forecast se reporta igual.
 *  - Checks con puntos insuficientes quedan fuera de `checks`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../batteryStats.js';

const HISTORY_FILE = () => path.join(repoRoot(), '.agents', 'data', 'square', 'history.jsonl');

const MIN_POINTS = 5;
const WINDOW = 50;
const HORIZON = 24; // "en 24 sweeps" — misma convención que el Compass

export interface MetricForecast {
  /** Valor actual (último sweep). */
  current: number;
  /** Valor predicho dentro de HORIZON sweeps. */
  predicted: number | null;
  delta: number | null;
  /** Pendiente de la recta (score por sweep). */
  trend_per_sweep: number | null;
  /** Confianza 0-1 basada en R² del ajuste. */
  confidence: number | null;
  status: 'ok' | 'insufficient_data' | 'flat' | 'improving' | 'degrading';
  points_used: number;
}

export interface CheckTrend {
  id: string;
  delta: number;
  status: MetricForecast['status'];
}

export interface SquareForecast {
  /** Forecast del squareness global. */
  squareness: MetricForecast;
  /** Checks con tendencia degradante (peor primero). */
  degrading_checks: CheckTrend[];
  /** Checks con tendencia mejora. */
  improving_checks: CheckTrend[];
  /** Forecast por check id (solo los con datos suficientes). */
  checks: Record<string, MetricForecast>;
  status: 'ok' | 'insufficient_data' | 'flat' | 'improving' | 'degrading';
  points_used: number;
  horizon_sweeps: number;
}

interface HistoryPoint {
  at: string;
  squareness?: number;
  checks?: Record<string, number>;
}

function loadHistory(): HistoryPoint[] {
  try {
    const f = HISTORY_FILE();
    if (!fs.existsSync(f)) return [];
    return fs
      .readFileSync(f, 'utf8')
      .split('\n')
      .filter(Boolean)
      .slice(-WINDOW)
      .map((l) => {
        try {
          return JSON.parse(l) as HistoryPoint;
        } catch {
          return null;
        }
      })
      .filter((p): p is HistoryPoint => p !== null);
  } catch {
    return [];
  }
}

/** Regresión lineal y = a + b·x sobre puntos (x = índice temporal). */
function linreg(ys: number[]): { a: number; b: number; r2: number } | null {
  const n = ys.length;
  if (n < 3) return null;
  const xs = ys.map((_, i) => i);
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return { a: my, b: 0, r2: 0 };
  const b = sxy / sxx;
  const a = my - b * mx;
  const r = sxy / Math.sqrt(sxx * syy);
  return { a, b, r2: r * r };
}

function forecastSeries(ys: number[], current: number): MetricForecast {
  const base: MetricForecast = {
    current,
    predicted: null,
    delta: null,
    trend_per_sweep: null,
    confidence: null,
    status: 'insufficient_data',
    points_used: ys.length,
  };
  if (ys.length < MIN_POINTS) return base;

  const reg = linreg(ys);
  if (!reg) return base;

  const predictedRaw = reg.a + reg.b * (ys.length - 1 + HORIZON);
  const predicted = Math.max(0, Math.min(100, Math.round(predictedRaw)));
  const delta = predicted - current;

  let status: MetricForecast['status'];
  if (Math.abs(delta) < 3) status = 'flat';
  else if (delta > 0) status = 'improving';
  else status = 'degrading';

  return {
    ...base,
    predicted,
    delta,
    trend_per_sweep: Math.round(reg.b * 100) / 100,
    confidence: Math.round(reg.r2 * 100) / 100,
    status,
    points_used: ys.length,
  };
}

/**
 * Computa el forecast sobre la historia persistida.
 * `current` = squareness del sweep recién corrido (el punto actual no
 * está aún en history.jsonl — se usa como `current`, no como punto
 * del ajuste, igual que compass/predictions.ts).
 */
export function computeSquareForecast(current: {
  squareness: number;
  checks?: Record<string, number>;
}): SquareForecast {
  const history = loadHistory();

  const sqYs = history.map((p) => p.squareness).filter((v): v is number => typeof v === 'number');
  const squareness = forecastSeries(sqYs, current.squareness);

  // Forecast por check: unir los ids vistos en historia + los actuales.
  const checkIds = new Set<string>(Object.keys(current.checks ?? {}));
  for (const p of history) {
    for (const id of Object.keys(p.checks ?? {})) checkIds.add(id);
  }

  const checks: Record<string, MetricForecast> = {};
  const degrading: CheckTrend[] = [];
  const improving: CheckTrend[] = [];

  for (const id of checkIds) {
    const ys = history.map((p) => p.checks?.[id]).filter((v): v is number => typeof v === 'number');
    const cur = current.checks?.[id] ?? ys[ys.length - 1] ?? 0;
    const f = forecastSeries(ys, cur);
    checks[id] = f;
    if (f.status === 'degrading' && f.delta !== null) {
      degrading.push({ id, delta: f.delta, status: f.status });
    } else if (f.status === 'improving' && f.delta !== null) {
      improving.push({ id, delta: f.delta, status: f.status });
    }
  }

  degrading.sort((a, b) => a.delta - b.delta);
  improving.sort((a, b) => b.delta - a.delta);

  const usable = [squareness, ...Object.values(checks)].filter(
    (f) => f.status !== 'insufficient_data'
  );
  const anyDegrading = squareness.status === 'degrading' || degrading.length > 0;
  const anyImproving = squareness.status === 'improving' || improving.length > 0;

  const status: SquareForecast['status'] =
    usable.length === 0
      ? 'insufficient_data'
      : anyDegrading
        ? 'degrading'
        : anyImproving
          ? 'improving'
          : 'flat';

  return {
    squareness,
    degrading_checks: degrading.slice(0, 10),
    improving_checks: improving.slice(0, 10),
    checks,
    status,
    points_used: squareness.points_used,
    horizon_sweeps: HORIZON,
  };
}
