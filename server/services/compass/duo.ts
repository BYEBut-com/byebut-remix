/**
 * Duo Suggestions — co-producción adaptativa del Compass.
 *
 * `DUO_PAIRS` en agent_contracts.rs es estático (7 pares). El Compass
 * lo vuelve dinámico: según qué campo del compás está débil, sugiere
 * QUÉ par proposer↔verifier conviene correr para fortalecerlo.
 *
 * Fuentes (todas ya colectadas por network.ts — sin probes extra):
 *  - `snap.swarm_dev.duo`        → /duo/stats (runs/converged por par)
 *  - `snap.swarm_dev.duo_pairs`  → /duo/pairs (catálogo con scopes)
 *
 * Ranking determinista por campo débil:
 *  - diversidad: pares con pocas corridas suman (la red aprende pares nuevos)
 *  - convergencia: pares con approve-rate bajo necesitan práctica
 *  - nunca inventa un par: solo nombres que existen en el catálogo vivo
 */

import type { CompassField, FieldId, NetworkSnapshot } from './types.js';

export interface DuoPairInfo {
  name: string;
  task_types: string[];
  proposer: string;
  max_rounds: number;
  notes?: string;
}

export interface DuoSuggestion {
  field: FieldId;
  pair: string;
  /** task_type canónico para invocar el par (duo_*). */
  task_type: string;
  proposer: string;
  rationale: string;
  stats: { runs: number; converged: number; converge_rate: number | null } | null;
}

// Qué pares pueden fortalecer cada campo. connect = infra pura → sin duo.
const FIELD_CANDIDATES: Partial<Record<FieldId, string[]>> = {
  community: ['docs-duo', 'facts-duo'],
  coproduce: ['plan-verify', 'patch-verify', 'analysis-duo'],
  innovate: ['analysis-duo', 'facts-duo'],
};

function isErr(v: unknown): boolean {
  return (
    typeof v === 'object' &&
    v !== null &&
    'error' in (v as Record<string, unknown>) &&
    !(v as Record<string, unknown>).ok
  );
}

/** Catálogo vivo de pares desde :8084 /duo/pairs. */
export function duoPairsCatalog(snap: NetworkSnapshot): DuoPairInfo[] {
  const dev = snap.swarm_dev as Record<string, any>;
  const report = dev.duo_pairs as Record<string, any> | undefined;
  if (!report || isErr(report)) return [];
  const pairs = Array.isArray(report.pairs) ? report.pairs : [];
  return pairs
    .map((p: any) => ({
      name: String(p.name ?? ''),
      task_types: Array.isArray(p.task_types) ? p.task_types.map(String) : [],
      proposer: String(p.proposer?.agent ?? ''),
      max_rounds: Number(p.max_rounds ?? 2),
      notes: p.notes ? String(p.notes) : undefined,
    }))
    .filter((p: DuoPairInfo) => p.name && p.task_types.length > 0);
}

/** Stats por par desde /duo/stats → by_pair. */
function pairStats(snap: NetworkSnapshot): Map<string, { runs: number; converged: number }> {
  const map = new Map<string, { runs: number; converged: number }>();
  const dev = snap.swarm_dev as Record<string, any>;
  const duo = dev.duo as Record<string, any> | undefined;
  if (!duo || isErr(duo)) return map;
  const byPair = duo.by_pair as Record<string, { runs?: number; converged?: number }> | undefined;
  if (!byPair || typeof byPair !== 'object') return map;
  for (const [name, s] of Object.entries(byPair)) {
    map.set(name, { runs: s.runs ?? 0, converged: s.converged ?? 0 });
  }
  return map;
}

/**
 * Sugiere el mejor par duo por campo débil (degraded|critical).
 * Devuelve a lo sumo una sugerencia por campo, ordenadas por score asc.
 */
export function suggestDuos(snap: NetworkSnapshot, fields: CompassField[]): DuoSuggestion[] {
  const catalog = duoPairsCatalog(snap);
  if (catalog.length === 0) return [];
  const byName = new Map(catalog.map((p) => [p.name, p]));
  const stats = pairStats(snap);

  const weak = [...fields]
    .filter((f) => f.status === 'degraded' || f.status === 'critical')
    .sort((a, b) => a.score - b.score);

  const out: DuoSuggestion[] = [];
  for (const f of weak) {
    const candidates = (FIELD_CANDIDATES[f.id] ?? [])
      .map((name) => byName.get(name))
      .filter((p): p is DuoPairInfo => !!p);
    if (candidates.length === 0) continue;

    // Score: diversidad (menos runs = mejor) + necesidad (campo más débil).
    const best = candidates
      .map((p) => {
        const st = stats.get(p.name);
        const runs = st?.runs ?? 0;
        const diversity = Math.max(0, 100 - runs * 10); // 0 runs → 100
        const convRate = st && st.runs > 0 ? (st.converged / st.runs) * 100 : null;
        // Convergencia baja → +20 (necesita práctica); nunca corrida → +10
        const practice = convRate === null ? 10 : convRate < 50 ? 20 : 0;
        return { p, st, score: diversity + practice + (100 - f.score) };
      })
      .sort((a, b) => b.score - a.score)[0];
    if (!best) continue;

    const st = best.st ?? null;
    out.push({
      field: f.id,
      pair: best.p.name,
      task_type: best.p.task_types.find((t) => t.startsWith('duo_')) ?? best.p.task_types[0] ?? '',
      proposer: best.p.proposer,
      rationale:
        `Campo "${f.label}" en ${f.score}/100 — el par ${best.p.name} ` +
        `(${best.p.proposer} ↔ verifiers) suma co-producción ${
          st ? `· ${st.runs} corridas, ${st.converged} convergidas` : '· sin corridas registradas'
        }.`,
      stats: st
        ? {
            runs: st.runs,
            converged: st.converged,
            converge_rate: st.runs > 0 ? Math.round((st.converged / st.runs) * 100) / 100 : null,
          }
        : null,
    });
  }
  return out;
}
