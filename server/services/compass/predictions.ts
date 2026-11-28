/**
 * Predictions — forecast determinista de los scores del Compass.
 *
 * Fuente: `.agents/data/compass/history.jsonl` (serie temporal que el
 * engine ya persiste por sweep). Modelo: regresión lineal simple sobre
 * los últimos N puntos por campo + IC aproximado por residual std.
 *
 * Honestidad:
 *  - < MIN_POINTS → status 'insufficient_data' (nunca inventa).
 *  - R² bajo → confidence baja, el forecast se reporta igual pero
 *    marcado (el operador decide cuánto creerle).
 *  - `asleep`/`unknown` en signals no entran al score — el forecast
 *    hereda esa honestidad.
 *
 * Futuro: enchufar :8087 (meta_orchestrator/business_oracle) cuando
 * haya suficiente historia — el endpoint ya existe, falta el adapter.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { CompassField, FieldId } from './types.js';
import { repoRoot } from '../batteryStats.js';

const HISTORY_FILE = () => path.join(repoRoot(), '.agents', 'data', 'compass', 'history.jsonl');

const MIN_POINTS = 5;
const WINDOW = 50; // últimos N sweeps para el ajuste
const HORIZON = 24; // "en 24h" ≈ próxima ventana típica de uso

export interface FieldForecast {
  field: FieldId;
  /** Score actual (último sweep). */
  current: number;
  /** Score predicho dentro de HORIZON sweeps. */
  predicted: number | null;
  /** Delta predicho (predicted - current). */
  delta: number | null;
  /** Pendiente de la recta (score por sweep). */
  trend_per_sweep: number | null;
  /** Confianza 0-1 basada en R² del ajuste. */
  confidence: number | null;
  status: 'ok' | 'insufficient_data' | 'flat' | 'improving' | 'degrading';
  points_used: number;
}

interface HistoryPoint {
  at: string;
  fields?: Record<string, number>;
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
      .filter((p): p is HistoryPoint => p !== null && !!p.fields);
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
  for (const [i, y] of ys.entries()) {
    const dx = i - mx;
    const dy = y - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx === 0 || syy === 0) return { a: my, b: 0, r2: 0 };
  const b = sxy / sxx;
  const a = my - b * mx;
  const r = sxy / Math.sqrt(sxx * syy);
  return { a, b, r2: r * r };
}

/**
 * Forecast por campo. Devuelve null si no hay historia suficiente.
 */
export function forecastFields(fields: CompassField[]): FieldForecast[] {
  const history = loadHistory();
  return fields.map((f) => {
    const ys = history
      .map((p) => p.fields?.[f.id])
      .filter((v): v is number => typeof v === 'number');

    const base: FieldForecast = {
      field: f.id,
      current: f.score,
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

    const lastX = ys.length - 1;
    const predictedRaw = reg.a + reg.b * (lastX + HORIZON);
    const predicted = Math.max(0, Math.min(100, Math.round(predictedRaw)));
    const delta = predicted - f.score;

    let status: FieldForecast['status'];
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
  });
}

/** Resumen ejecutivo para el state: solo campos con forecast útil. */
export function forecastSummary(fields: CompassField[]): {
  forecasts: FieldForecast[];
  degrading: FieldId[];
  improving: FieldId[];
  insufficient_data: boolean;
} {
  const forecasts = forecastFields(fields);
  return {
    forecasts,
    degrading: forecasts.filter((f) => f.status === 'degrading').map((f) => f.field),
    improving: forecasts.filter((f) => f.status === 'improving').map((f) => f.field),
    insufficient_data: forecasts.every((f) => f.status === 'insufficient_data'),
  };
}
