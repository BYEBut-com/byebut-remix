/**
 * Tipos compartidos del ByeBut Square (Escuadra) — motor de conformidad.
 *
 * El compás mide hacia dónde va el sistema; la escuadra mide si lo
 * construido está "en escuadra": código ↔ contratos ↔ docs ↔ config ↔
 * schema. Cada check reporta su propio estado — nunca se promedian
 * fuentes ausentes como si fueran fallas.
 *
 * 'unknown' = la fuente del check no existe o está demasiado stale para
 * confiar — honesto > inventado (misma regla que el Compass).
 */

export type CheckStatus = 'ok' | 'degraded' | 'down' | 'unknown';

export type SquareStatus = 'square' | 'minor_deviation' | 'crooked' | 'critical';

export interface SquareFinding {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  /** Evidencia concreta: path de reporte, endpoint, métrica. */
  evidence: string;
}

export interface SquareCheck {
  id: string;
  label: string;
  status: CheckStatus;
  /** Score 0-100 del check individual. */
  score: number;
  /** Peso relativo en el squareness global (default 1). */
  weight: number;
  findings: SquareFinding[];
  /** De dónde salió la evidencia (reporte, endpoint, disco). */
  source: string;
  /** Edad del reporte fuente en horas (si aplica). */
  report_age_hours?: number;
  duration_ms?: number;
}

export interface SquareState {
  generated_at: string;
  sweep_duration_ms: number;
  /** Score global 0-100 = media ponderada de checks con status != unknown. */
  squareness: number;
  status: SquareStatus;
  checks: SquareCheck[];
  findings_total: { info: number; warning: number; critical: number };
  /** Cuántos checks reportaron unknown (fuentes ausentes). */
  checks_unknown: number;
  /** Forecast determinista (regresión lineal sobre history.jsonl). */
  forecast?: import('./forecast.js').SquareForecast;
  /** Cuántas alertas emitió este sweep (diff vs anterior → alerts.jsonl). */
  alerts_emitted?: number;
  history_points: number;
}
