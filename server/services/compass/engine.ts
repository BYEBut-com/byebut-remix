/**
 * Compass Engine — orquestador del sweep.
 *
 * Pipeline por ciclo:
 *   1. getNetworkSnapshot()  → data plane (todos los probes)
 *   2. scoreSnapshot()       → 4 campos + gaps (determinista)
 *   3. buildStrategyAlignment() → portfolio × realidad
 *   4. heading               → rumbo cardinal derivado de los scores
 *   5. deriveActions()       → acciones candidatas desde gaps
 *   6. executeAction()       → según BYEBUT_COMPASS_MODE
 *   7. persist               → state-latest.json + history.jsonl
 *
 * Estado en `.agents/data/compass/` — sobrevive reinicios del Express.
 */

import fs from 'node:fs';
import path from 'node:path';
import { getNetworkSnapshot } from './network.js';
import { scoreSnapshot } from './scoring.js';
import { buildStrategyAlignment } from './strategy.js';
import { compassMode, deriveActions, executeAction, approveAndExecute } from './actions.js';
import { forecastSummaryWithSidecar } from './predictions.js';
import { suggestDuos, duoPairsCatalog } from './duo.js';
import { collectDomains } from './domains.js';
import { recordOutcomes, learningSummary } from './outcomes.js';
import type { CompassAction, CompassState, CompassMode } from './types.js';
import { repoRoot } from '../batteryStats.js';

const COMPASS_DIR = () => path.join(repoRoot(), '.agents', 'data', 'compass');
const STATE_FILE = () => path.join(COMPASS_DIR(), 'state-latest.json');
const HISTORY_FILE = () => path.join(COMPASS_DIR(), 'history.jsonl');
const ACTIONS_FILE = () => path.join(COMPASS_DIR(), 'actions.json');

const HISTORY_KEEP = 1000;
const ACTIONS_KEEP = 500;

function ensureDir() {
  fs.mkdirSync(COMPASS_DIR(), { recursive: true });
}

// ─── Heading (rumbo cardinal) ──────────────────────────────────────────
// Deriva la dirección del compás desde los 4 scores.
// Norte = conectar+innovar fuertes; Sur = community+coproduce débiles, etc.

function computeHeading(fields: CompassState['fields']): CompassState['heading'] {
  const get = (id: string) => fields.find((f) => f.id === id)?.score ?? 0;
  const connect = get('connect');
  const community = get('community');
  const coproduce = get('coproduce');
  const innovate = get('innovate');

  // Vector: E = connect, N = innovate, W = community, S = coproduce
  // (convención compass: N arriba)
  const x = connect - community; // E positivo
  const y = innovate - coproduce; // N positivo

  const angle = (Math.atan2(y, x) * 180) / Math.PI; // -180..180, 0=E, 90=N
  const dirs: CompassState['heading']['direction'][] = [
    'east',
    'northeast',
    'north',
    'northwest',
    'west',
    'southwest',
    'south',
    'southeast',
  ];
  // atan2: 0=E, 90=N, 180=W, -90=S → map a 8 direcciones
  const idx = Math.round(((angle + 360) % 360) / 45) % 8;
  const direction = dirs[idx] ?? 'north';

  const weakest = [...fields].sort((a, b) => a.score - b.score)[0];
  const strongest = [...fields].sort((a, b) => b.score - a.score)[0];
  if (!weakest || !strongest) {
    return { direction: 'north', label: 'NORTH', rationale: 'Sin datos de campos.' };
  }

  return {
    direction,
    label: direction.toUpperCase(),
    rationale: `E=${connect} W=${community} N=${innovate} S=${coproduce} — ${weakest.label} es el campo más débil (${weakest.score}/100), ${strongest.label} el más fuerte (${strongest.score}/100).`,
  };
}

// ─── Persistencia ──────────────────────────────────────────────────────

function persistState(state: CompassState) {
  ensureDir();
  fs.writeFileSync(STATE_FILE(), JSON.stringify(state, null, 2));

  // History: append JSONL, cap por rewrite si excede
  try {
    const line = JSON.stringify({
      at: state.generated_at,
      mode: state.mode,
      heading: state.heading.direction,
      fields: Object.fromEntries(state.fields.map((f) => [f.id, f.score])),
      gaps: state.gaps.length,
      actions: state.actions.length,
    });
    fs.appendFileSync(HISTORY_FILE(), line + '\n');
    const st = fs.statSync(HISTORY_FILE());
    if (st.size > 2_000_000) {
      // ~2MB → reescribir últimas HISTORY_KEEP líneas
      const raw = fs.readFileSync(HISTORY_FILE(), 'utf8').split('\n').filter(Boolean);
      const keep = raw.slice(-HISTORY_KEEP);
      fs.writeFileSync(HISTORY_FILE(), keep.join('\n') + '\n');
    }
  } catch {
    /* history es best-effort */
  }
}

function loadActions(): CompassAction[] {
  try {
    if (!fs.existsSync(ACTIONS_FILE())) return [];
    const arr = JSON.parse(fs.readFileSync(ACTIONS_FILE(), 'utf8')) as CompassAction[];
    return Array.isArray(arr) ? arr.slice(-ACTIONS_KEEP) : [];
  } catch {
    return [];
  }
}

function persistActions(actions: CompassAction[]) {
  ensureDir();
  fs.writeFileSync(ACTIONS_FILE(), JSON.stringify(actions.slice(-ACTIONS_KEEP), null, 2));
}

function loadState(): CompassState | null {
  try {
    if (!fs.existsSync(STATE_FILE())) return null;
    return JSON.parse(fs.readFileSync(STATE_FILE(), 'utf8')) as CompassState;
  } catch {
    return null;
  }
}

// ─── Sweep ─────────────────────────────────────────────────────────────

let sweepInFlight: Promise<CompassState> | null = null;

export async function runSweep(force = false): Promise<CompassState> {
  if (sweepInFlight) return sweepInFlight;

  sweepInFlight = (async () => {
    const started = Date.now();
    // Estado previo ANTES del sweep — base para outcomes del loop cerrado
    // y para no pisar state-latest hasta el final.
    const prevState = loadState();
    const snap = await getNetworkSnapshot(force);
    const { fields, gaps } = scoreSnapshot(snap);
    const strategy = buildStrategyAlignment(snap);
    const heading = computeHeading(fields);
    const duoSuggestions = suggestDuos(snap, fields);
    const domains = collectDomains(snap);

    // Acciones: merge con las persistidas (no perder pending_approval)
    const prevActions = loadActions();
    const derived = deriveActions(snap, strategy, duoSuggestions);

    const sameTarget = (d: CompassAction, a: CompassAction) =>
      d.kind === a.kind &&
      (d.params?.service ?? '') === (a.params?.service ?? '') &&
      (d.params?.mission ?? '') === (a.params?.mission ?? '') &&
      (d.params?.pair ?? '') === (a.params?.pair ?? '');

    // Fingerprint de dedup más fino que sameTarget: incluye task_type y
    // opportunity_id para no colapsar acciones distintas del mismo kind.
    const fpKey = (a: CompassAction) =>
      [
        a.kind,
        a.params?.service ?? '',
        a.params?.mission ?? '',
        a.params?.pair ?? '',
        a.params?.task_type ?? '',
        a.params?.opportunity_id ?? '',
      ].join('|');

    // - pending_approval/failed: siempre se conservan (decisión humana),
    //   salvo pending read_only — nunca debieron pedir aprobación (bug
    //   viejo de executeAction) y se regeneran como 'suggested'.
    // - suggested: se regeneran en cada sweep → las viejas se descartan
    //   (si no, una acción stale queda sugerida para siempre).
    // - executed/auto_executed: historial — se conservan salvo que el
    //   mismo kind+target se re-derive (lo reemplaza la acción fresca).
    const kept = prevActions.filter((a) => {
      if (a.status === 'failed') return true;
      if (a.status === 'pending_approval') return a.risk !== 'read_only';
      if (a.status === 'suggested') return false;
      return !derived.some((d) => sameTarget(d, a));
    });

    // Una pending_approval ya representa a toda acción derivada con el
    // mismo fingerprint — sin este filtro cada sweep sumaba una sugerida
    // nueva que volvía a pending_approval ("27 por aprobar" duplicados).
    const pendingFps = new Set(kept.filter((a) => a.status === 'pending_approval').map(fpKey));
    const freshDerived = derived.filter((d) => !pendingFps.has(fpKey(d)));

    let merged = [...kept, ...freshDerived].slice(-ACTIONS_KEEP);

    // Dedup de pendings históricas: mismo fingerprint → queda la más
    // reciente (las viejas nunca se ejecutaron, eran ruido de sweeps
    // anteriores antes del dedup).
    const pendingByFp = new Map<string, CompassAction>();
    for (const a of merged) {
      if (a.status !== 'pending_approval') continue;
      const k = fpKey(a);
      const prev = pendingByFp.get(k);
      if (!prev || String(a.created_at) > String(prev.created_at)) {
        pendingByFp.set(k, a);
      }
    }
    merged = merged.filter(
      (a) => a.status !== 'pending_approval' || pendingByFp.get(fpKey(a)) === a
    );

    persistActions(merged);

    // Ejecutar según modo
    const mode = compassMode();
    const executed: CompassAction[] = [];
    const finalActions: CompassAction[] = [];

    for (const a of merged) {
      if (a.status === 'pending_approval' || a.status === 'executed' || a.status === 'failed') {
        finalActions.push(a);
        continue;
      }
      if (mode === 'observe') {
        finalActions.push({ ...a, status: 'suggested' });
        continue;
      }
      // recommend/propose/act → ejecutar las auto
      const result = await executeAction(a);
      executed.push(result);
      finalActions.push(result);
    }

    persistActions(finalActions);

    // Loop cerrado: medir outcomes de acciones ejecutadas desde el
    // sweep anterior (correlación honesta, no causalidad).
    recordOutcomes(prevState, fields, finalActions);

    const verdict = (snap.swarm_dev as Record<string, any>)?.verdict as
      Record<string, unknown> | undefined;

    const state: CompassState = {
      generated_at: new Date().toISOString(),
      mode,
      sweep_duration_ms: Date.now() - started,
      sources: {
        ok: snap.services.filter((s) => s.state === 'active').length,
        total: snap.services.length,
      },
      verdict: verdict
        ? {
            verdict: verdict.verdict as string | undefined,
            reasons: verdict.reasons as string[] | undefined,
            pending_approvals: verdict.pending_approvals as number | undefined,
            power_mode: (snap.swarm_dev as any)?.power?.mode,
          }
        : null,
      fields,
      forecasts: await forecastSummaryWithSidecar(fields),
      heading,
      strategy,
      duo: {
        suggestions: duoSuggestions,
        pairs_available: duoPairsCatalog(snap).length,
      },
      domains,
      learning: learningSummary(),
      actions: finalActions,
      gaps,
      services: snap.services,
      history_points: 0, // se calcula en GET
    };

    persistState(state);
    return state;
  })().finally(() => {
    sweepInFlight = null;
  });

  return sweepInFlight;
}

// ─── Getters para routes ───────────────────────────────────────────────

export function getLatestState(): CompassState | null {
  return loadState();
}

export async function getStateOrSweep(force = false): Promise<CompassState> {
  const latest = loadState();
  // force=1 (query param del GET /state) salta el cache de 60s — lo usa
  // el panel tras approve/mode/sweep para no mostrar state stale.
  if (!force && latest) {
    const age = Date.now() - Date.parse(latest.generated_at);
    if (age < 60_000) return latest;
  }
  return runSweep(true);
}

export function getHistory(limit = 100): unknown[] {
  try {
    if (!fs.existsSync(HISTORY_FILE())) return [];
    const lines = fs.readFileSync(HISTORY_FILE(), 'utf8').split('\n').filter(Boolean);
    return lines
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

export function getActions(): CompassAction[] {
  return loadActions();
}

export async function approveAction(id: string): Promise<CompassAction | null> {
  const actions = loadActions();
  const idx = actions.findIndex((a) => a.id === id);
  const action = idx === -1 ? undefined : actions[idx];
  if (!action) return null;
  const updated = await approveAndExecute(action);
  actions[idx] = updated;
  persistActions(actions);

  // Refrescar state para que el dashboard lo vea
  await runSweep(true).catch(() => {});
  return updated;
}

export function setMode(mode: CompassMode): void {
  // Mode vive en env; para cambiarlo en runtime escribimos un override file
  ensureDir();
  fs.writeFileSync(
    path.join(COMPASS_DIR(), 'mode.json'),
    JSON.stringify({ mode, at: new Date().toISOString() })
  );
}

export function getModeOverride(): CompassMode | null {
  try {
    const f = path.join(COMPASS_DIR(), 'mode.json');
    if (!fs.existsSync(f)) return null;
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    return j.mode as CompassMode;
  } catch {
    return null;
  }
}
