/**
 * Square Engine — orquestador del sweep de conformidad.
 *
 * Pipeline por ciclo:
 *   1. runAllChecks()    → todos los checks en paralelo
 *   2. squareness        → media ponderada (unknown no castiga)
 *   3. status            → bandas square/minor_deviation/crooked/critical
 *   4. persist           → state-latest.json + history.jsonl
 *
 * Estado en `.agents/data/square/` — sobrevive reinicios del Express.
 * La escuadra es READ-ONLY: mide y reporta, no actúa (eso es del Compass).
 */

import fs from 'node:fs';
import path from 'node:path';
import { runAllChecks, findCheck } from './checks.js';
import { computeSquareForecast } from './forecast.js';
import { diffAlerts, recordAlerts } from './alerts.js';
import type { SquareCheck, SquareState, SquareStatus } from './types.js';
import { repoRoot } from '../batteryStats.js';

const SQUARE_DIR = () => path.join(repoRoot(), '.agents', 'data', 'square');
const STATE_FILE = () => path.join(SQUARE_DIR(), 'state-latest.json');
const HISTORY_FILE = () => path.join(SQUARE_DIR(), 'history.jsonl');

const HISTORY_KEEP = 500;

function ensureDir() {
  fs.mkdirSync(SQUARE_DIR(), { recursive: true });
}

function statusBand(score: number): SquareStatus {
  if (score >= 90) return 'square';
  if (score >= 70) return 'minor_deviation';
  if (score >= 40) return 'crooked';
  return 'critical';
}

function aggregate(checks: SquareCheck[]): { squareness: number; checksUnknown: number } {
  const scored = checks.filter((c) => c.status !== 'unknown');
  const totalWeight = scored.reduce((s, c) => s + c.weight, 0);
  const squareness =
    totalWeight > 0
      ? Math.round(scored.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight)
      : 0;
  return { squareness, checksUnknown: checks.length - scored.length };
}

// ─── Persistencia ─────────────────────────────────────────────────────

function persistState(state: SquareState) {
  ensureDir();
  fs.writeFileSync(STATE_FILE(), JSON.stringify(state, null, 2));

  try {
    const line = JSON.stringify({
      at: state.generated_at,
      squareness: state.squareness,
      status: state.status,
      checks: Object.fromEntries(state.checks.map((c) => [c.id, c.score])),
      critical_findings: state.findings_total.critical,
    });
    fs.appendFileSync(HISTORY_FILE(), line + '\n');
    const st = fs.statSync(HISTORY_FILE());
    if (st.size > 1_000_000) {
      const raw = fs.readFileSync(HISTORY_FILE(), 'utf8').split('\n').filter(Boolean);
      fs.writeFileSync(HISTORY_FILE(), raw.slice(-HISTORY_KEEP).join('\n') + '\n');
    }
  } catch {
    /* history es best-effort */
  }
}

function loadState(): SquareState | null {
  try {
    if (!fs.existsSync(STATE_FILE())) return null;
    return JSON.parse(fs.readFileSync(STATE_FILE(), 'utf8')) as SquareState;
  } catch {
    return null;
  }
}

// ─── Sweep ────────────────────────────────────────────────────────────

let sweepInFlight: Promise<SquareState> | null = null;

export async function runSweep(): Promise<SquareState> {
  if (sweepInFlight) return sweepInFlight;

  sweepInFlight = (async () => {
    const started = Date.now();
    const prev = loadState();
    const checks = await runAllChecks();
    const { squareness, checksUnknown } = aggregate(checks);

    const findings_total = { info: 0, warning: 0, critical: 0 };
    for (const c of checks) {
      for (const f of c.findings) findings_total[f.severity]++;
    }

    const state: SquareState = {
      generated_at: new Date().toISOString(),
      sweep_duration_ms: Date.now() - started,
      squareness,
      status: statusBand(squareness),
      checks,
      findings_total,
      checks_unknown: checksUnknown,
      forecast: computeSquareForecast({
        squareness,
        checks: Object.fromEntries(checks.map((c) => [c.id, c.score])),
      }),
      history_points: 0,
    };

    // Alertas: diff vs sweep anterior → alerts.jsonl (best-effort, nunca
    // rompe el sweep). Un critical nuevo o una caída de squareness quedan
    // registrados como evento — el canal de aviso es GET /square/alerts.
    const emitted = diffAlerts(prev, state);
    if (emitted.length) {
      recordAlerts(emitted);
      state.alerts_emitted = emitted.length;
    }

    persistState(state);
    return state;
  })().finally(() => {
    sweepInFlight = null;
  });

  return sweepInFlight;
}

// ─── Getters para routes ──────────────────────────────────────────────

export function getLatestState(): SquareState | null {
  return loadState();
}

export async function getStateOrSweep(): Promise<SquareState> {
  const latest = loadState();
  if (latest) {
    const age = Date.now() - Date.parse(latest.generated_at);
    if (age < 60_000) return latest;
  }
  return runSweep();
}

export function getHistory(limit = 100): unknown[] {
  try {
    if (!fs.existsSync(HISTORY_FILE())) return [];
    return fs
      .readFileSync(HISTORY_FILE(), 'utf8')
      .split('\n')
      .filter(Boolean)
      .slice(-limit)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Ejecuta UN solo check (para GET /checks/:id sin pagar el sweep entero).
 * No persiste — es una lectura puntual.
 */
export async function runSingleCheck(id: string): Promise<SquareCheck | null> {
  const runner = findCheck(id);
  if (!runner) return null;
  const started = Date.now();
  const check = await runner.run();
  check.duration_ms = Date.now() - started;
  return check;
}
