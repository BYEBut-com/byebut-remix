/**
 * Outcomes — loop cerrado del Compass.
 *
 * El ciclo completo:
 *   gap → acción → ejecución → ESTO: medir el delta del campo afectado
 *   en el próximo sweep → registrar intervención → aprendizaje.
 *
 * Persistencia: `.agents/data/compass/interventions.jsonl` (append-only).
 *
 * Honestidad estadística: el delta de UN sweep es correlación, no
 * causalidad — un servicio pudo caer por otra razón. Por eso cada
 * registro guarda score_before/after + el veredicto del campo, y el
 * resumen expone la tasa de mejora SIN afirmar que la acción la causó.
 * Con N acumulado, patterns reales emergen.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { CompassAction, CompassField, CompassState, FieldId } from './types.js';
import { repoRoot } from '../batteryStats.js';

const INTERVENTIONS_FILE = () =>
  path.join(repoRoot(), '.agents', 'data', 'compass', 'interventions.jsonl');

const KEEP_LINES = 2000;

export interface InterventionRecord {
  at: string;
  action_id: string;
  kind: CompassAction['kind'];
  field: FieldId;
  score_before: number | null;
  score_after: number | null;
  delta: number | null;
  /** improved ≥ +3 · worsened ≤ -3 · flat el resto · null sin previo. */
  verdict: 'improved' | 'flat' | 'worsened' | 'no_baseline';
}

export interface LearningSummary {
  interventions_total: number;
  last_24h: number;
  improved: number;
  flat: number;
  worsened: number;
  no_baseline: number;
  /** % de intervenciones con verdict improved (excluye no_baseline). */
  improve_rate: number | null;
  avg_delta: number | null;
  recent: InterventionRecord[];
  note: string;
}

function ensureDir() {
  fs.mkdirSync(path.dirname(INTERVENTIONS_FILE()), { recursive: true });
}

function append(record: InterventionRecord) {
  try {
    ensureDir();
    fs.appendFileSync(INTERVENTIONS_FILE(), JSON.stringify(record) + '\n');
    // Cap por tamaño (~2000 líneas ≈ 400KB)
    const st = fs.statSync(INTERVENTIONS_FILE());
    if (st.size > 400_000) {
      const raw = fs.readFileSync(INTERVENTIONS_FILE(), 'utf8').split('\n').filter(Boolean);
      fs.writeFileSync(INTERVENTIONS_FILE(), raw.slice(-KEEP_LINES).join('\n') + '\n');
    }
  } catch {
    /* best-effort */
  }
}

function loadAll(): InterventionRecord[] {
  try {
    if (!fs.existsSync(INTERVENTIONS_FILE())) return [];
    return fs
      .readFileSync(INTERVENTIONS_FILE(), 'utf8')
      .split('\n')
      .filter(Boolean)
      .slice(-KEEP_LINES)
      .map((l) => {
        try {
          return JSON.parse(l) as InterventionRecord;
        } catch {
          return null;
        }
      })
      .filter((r): r is InterventionRecord => r !== null);
  } catch {
    return [];
  }
}

/**
 * Registra el outcome de acciones ejecutadas desde el sweep anterior.
 * `prev` = CompassState previo (null en el primer sweep → no_baseline).
 * Llamar ANTES de persistState (que pisa state-latest.json).
 */
export function recordOutcomes(
  prev: CompassState | null,
  fields: CompassField[],
  actions: CompassAction[]
): InterventionRecord[] {
  if (!prev) return [];

  const prevScore = (id: FieldId) => prev.fields.find((f) => f.id === id)?.score ?? null;
  const now = new Date().toISOString();
  const prevAt = Date.parse(prev.generated_at);

  const records: InterventionRecord[] = [];
  for (const a of actions) {
    // Solo acciones que efectivamente corrieron desde el sweep previo.
    if (a.status !== 'executed' && a.status !== 'auto_executed') continue;
    if (!a.decided_at) continue;
    if (Date.parse(a.decided_at) < prevAt - 60_000) continue; // ya registrada antes

    const before = prevScore(a.field);
    const after = fields.find((f) => f.id === a.field)?.score ?? null;
    const delta = before !== null && after !== null ? after - before : null;

    const verdict: InterventionRecord['verdict'] =
      delta === null ? 'no_baseline' : delta >= 3 ? 'improved' : delta <= -3 ? 'worsened' : 'flat';

    const rec: InterventionRecord = {
      at: now,
      action_id: a.id,
      kind: a.kind,
      field: a.field,
      score_before: before,
      score_after: after,
      delta,
      verdict,
    };
    append(rec);
    records.push(rec);
  }
  return records;
}

/** Resumen del loop para exponer en CompassState.learning. */
export function learningSummary(): LearningSummary {
  const all = loadAll();
  const dayAgo = Date.now() - 24 * 3_600_000;
  const recent24 = all.filter((r) => Date.parse(r.at) > dayAgo);
  const scored = all.filter((r) => r.verdict !== 'no_baseline');
  const improved = scored.filter((r) => r.verdict === 'improved').length;
  const worsened = scored.filter((r) => r.verdict === 'worsened').length;
  const flat = scored.filter((r) => r.verdict === 'flat').length;
  const deltas = scored.map((r) => r.delta ?? 0);

  return {
    interventions_total: all.length,
    last_24h: recent24.length,
    improved,
    flat,
    worsened,
    no_baseline: all.length - scored.length,
    improve_rate: scored.length > 0 ? Math.round((improved / scored.length) * 100) / 100 : null,
    avg_delta:
      deltas.length > 0
        ? Math.round((deltas.reduce((s, v) => s + v, 0) / deltas.length) * 100) / 100
        : null,
    recent: all.slice(-5).reverse(),
    note: 'Delta por sweep = correlación, no causalidad. Patrones reales emergen con N acumulado.',
  };
}
