/**
 * Square Alerts — diff de findings entre sweeps → alerts.jsonl.
 *
 * La Escuadra es read-only: mide y reporta. Esto NO cambia eso — solo
 * convierte el reporte en una serie de eventos: un finding critical nuevo,
 * una caída de squareness o un empeoramiento de banda quedan registrados
 * en `.agents/data/square/alerts.jsonl` (append-only, cap 1000 líneas) y
 * se exponen vía `GET /api/v1/square/alerts`.
 *
 * Dedup: un finding critical alerta UNA vez — la clave es
 * `check.id + finding.id` (los ids son slugs estables; el título puede
 * llevar contadores que cambian y NO debe re-disparar la alerta).
 * Si el finding desaparece y vuelve, alerta de nuevo (es un evento nuevo).
 */

import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../batteryStats.js';
import type { SquareFinding, SquareState } from './types.js';

export type SquareAlertKind = 'critical_finding' | 'squareness_drop' | 'status_worsened';

export interface SquareAlert {
  at: string;
  kind: SquareAlertKind;
  severity: 'warning' | 'critical';
  title: string;
  detail: string;
  evidence?: string;
  squareness: number;
  prev_squareness: number | null;
  check_id?: string;
}

const ALERTS_FILE = () => path.join(repoRoot(), '.agents', 'data', 'square', 'alerts.jsonl');
const KEEP_LINES = 1000;
/** Caída mínima de squareness (puntos) que dispara alerta. */
const DROP_THRESHOLD = 5;

const STATUS_RANK: Record<SquareState['status'], number> = {
  square: 0,
  minor_deviation: 1,
  crooked: 2,
  critical: 3,
};

function findingKey(checkId: string, f: SquareFinding): string {
  // f.id es slug estable; fallback al título solo si el check no lo tiene.
  return `${checkId}:${f.id || f.title}`;
}

/**
 * Diff puro prev→next. `prev=null` (primer sweep del proceso/boot) solo
 * emite critical_finding — sin baseline no hay "nuevo" ni caída que medir.
 */
export function diffAlerts(prev: SquareState | null, next: SquareState): SquareAlert[] {
  const at = next.generated_at;
  const alerts: SquareAlert[] = [];

  const prevCritical = new Set<string>();
  if (prev) {
    for (const c of prev.checks) {
      for (const f of c.findings) {
        if (f.severity === 'critical') prevCritical.add(findingKey(c.id, f));
      }
    }
  }

  for (const c of next.checks) {
    for (const f of c.findings) {
      if (f.severity !== 'critical') continue;
      if (prevCritical.has(findingKey(c.id, f))) continue;
      alerts.push({
        at,
        kind: 'critical_finding',
        severity: 'critical',
        title: `${c.label}: ${f.title}`,
        detail: f.detail,
        evidence: f.evidence || undefined,
        squareness: next.squareness,
        prev_squareness: prev?.squareness ?? null,
        check_id: c.id,
      });
    }
  }

  if (prev) {
    const drop = prev.squareness - next.squareness;
    if (drop >= DROP_THRESHOLD) {
      alerts.push({
        at,
        kind: 'squareness_drop',
        severity: 'warning',
        title: `Squareness cayó ${drop} puntos (${prev.squareness} → ${next.squareness})`,
        detail: `El score global bajó más de ${DROP_THRESHOLD} puntos entre sweeps.`,
        squareness: next.squareness,
        prev_squareness: prev.squareness,
      });
    }
    if (STATUS_RANK[next.status] > STATUS_RANK[prev.status]) {
      alerts.push({
        at,
        kind: 'status_worsened',
        severity: 'warning',
        title: `Estado Escuadra empeoró: ${prev.status} → ${next.status}`,
        detail: `La banda de conformidad bajó de ${prev.status} a ${next.status} en este sweep.`,
        squareness: next.squareness,
        prev_squareness: prev.squareness,
      });
    }
  }

  return alerts;
}

/** Append a alerts.jsonl con cap de líneas (mismo patrón que history.jsonl). */
export function recordAlerts(alerts: SquareAlert[], file: string = ALERTS_FILE()): void {
  if (!alerts.length) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const lines = alerts.map((a) => JSON.stringify(a)).join('\n') + '\n';
    fs.appendFileSync(file, lines);
    const st = fs.statSync(file);
    if (st.size > 500_000) {
      const raw = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      fs.writeFileSync(file, raw.slice(-KEEP_LINES).join('\n') + '\n');
    }
  } catch {
    /* alertas son best-effort — nunca rompen el sweep */
  }
}

export interface GetAlertsOpts {
  limit?: number;
  severity?: 'info' | 'warning' | 'critical';
  kind?: SquareAlertKind;
}

/** Lee las últimas N alertas (más nuevas primero). */
export function getAlerts(opts: GetAlertsOpts = {}, file: string = ALERTS_FILE()): SquareAlert[] {
  try {
    if (!fs.existsSync(file)) return [];
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 500);
    const lines = fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .slice(-limit * 4); // sobre-leer por si el filtro descarta varias
    const out: SquareAlert[] = [];
    for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
      const line = lines[i];
      if (!line) continue;
      try {
        const a = JSON.parse(line) as SquareAlert;
        if (opts.severity && a.severity !== opts.severity) continue;
        if (opts.kind && a.kind !== opts.kind) continue;
        out.push(a);
      } catch {
        /* línea corrupta — skip */
      }
    }
    return out;
  } catch {
    return [];
  }
}

/** Cantidad de alertas critical en las últimas `hours` (default 24). */
export function recentCriticalCount(hours = 24, file: string = ALERTS_FILE()): number {
  const cutoff = Date.now() - hours * 3_600_000;
  try {
    if (!fs.existsSync(file)) return 0;
    let n = 0;
    for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!l) continue;
      try {
        const a = JSON.parse(l) as SquareAlert;
        if (a.severity === 'critical' && Date.parse(a.at) >= cutoff) n++;
      } catch {
        /* skip */
      }
    }
    return n;
  } catch {
    return 0;
  }
}
