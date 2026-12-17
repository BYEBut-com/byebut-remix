/**
 * Compass Actions — derivación y ejecución de acciones desde gaps.
 *
 * Modos (BYEBUT_COMPASS_MODE, default 'observe'):
 *   observe    → solo reporta, no ejecuta nada
 *   recommend  → ejecuta acciones `auto` seguras (power_ensure, run_smoke)
 *   propose    → idem + crea proposals en evolution ledger (requieren aprobación)
 *   act        → reservado para autonomía mayor (aún no implementado → = propose)
 *
 * Jerarquía de riesgo:
 *   read_only       → nunca se "ejecuta" (son GETs)
 *   safe_write      → power_ensure, power_sleep, run_smoke, touch — reversibles
 *   process_control → mutations de agentes/proposals — SIEMPRE pending_approval
 */

import fs from 'node:fs';
import path from 'node:path';
import type { CompassAction, FieldId, NetworkSnapshot } from './types.js';
import type { DuoSuggestion } from './duo.js';
import { repoRoot } from '../batteryStats.js';
import { agentVcHeaders } from '../agentVc.js';
import { resolveAutonomousSidecarUrl } from '../activeSidecar.js';

// Blue-green: resolver por llamada — el slot activo puede ser :9084.
const AUTONOMOUS_URL = () => resolveAutonomousSidecarUrl();
const SIDECAR_KEY = process.env.SIDECAR_API_KEY?.trim() || undefined;
const AGENT_VC = agentVcHeaders();

export function compassMode(): 'observe' | 'recommend' | 'propose' | 'act' {
  // Override runtime en .agents/data/compass/mode.json (escrito por
  // POST /api/v1/compass/mode) tiene prioridad sobre el env.
  try {
    const f = path.join(repoRoot(), '.agents', 'data', 'compass', 'mode.json');
    if (fs.existsSync(f)) {
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (['observe', 'recommend', 'propose', 'act'].includes(j.mode)) return j.mode;
    }
  } catch {
    /* fallback env */
  }
  const m = (process.env.BYEBUT_COMPASS_MODE ?? 'observe').toLowerCase();
  return m === 'recommend' || m === 'propose' || m === 'act' ? m : 'observe';
}

// ─── Derivación: gaps + campos → acciones candidatas ───────────────────

export function deriveActions(
  snap: NetworkSnapshot,
  strategy?: {
    opportunities_ranked?: {
      id: string;
      title: string;
      status: string;
      score: number;
      overdue: boolean;
    }[];
    trigger_candidates?: { hint: string; evidence: string }[];
    replan_proposals?: { type: string; title: string }[];
  } | null,
  duoSuggestions: DuoSuggestion[] = []
): CompassAction[] {
  const actions: CompassAction[] = [];
  const now = new Date().toISOString();
  const dev = snap.swarm_dev as Record<string, any>;
  const verdict = dev.verdict as Record<string, any> | undefined;
  let seq = 0;
  const nid = (p: string) => `${p}-${Date.now().toString(36)}-${seq++}`;

  // 1. Servicios dormibles caídos → power_ensure (auto en recommend+)
  for (const s of snap.services) {
    if (s.state === 'down' && s.dormible) {
      actions.push({
        id: nid('ensure'),
        kind: 'power_ensure',
        title: `Despertar ${s.service}`,
        rationale: `Servicio dormible caído en :${s.port} — governor no lo registra asleep.`,
        field: 'connect',
        risk: 'safe_write',
        status: 'suggested',
        auto: true,
        params: { service: s.service, port: s.port },
        created_at: now,
      });
    }
  }

  // 2. Smoke stale o con fallos → run_smoke
  const smoke = dev.smoke as Record<string, any> | undefined;
  if (smoke && !('error' in smoke)) {
    const failed = smoke.failed ?? 0;
    const lastRun = smoke.finished_at ?? smoke.started_at ?? smoke.at;
    const ageMin = lastRun ? (Date.now() - Date.parse(String(lastRun))) / 60_000 : Infinity;
    if (failed > 0 || ageMin > 60) {
      actions.push({
        id: nid('smoke'),
        kind: 'run_smoke',
        title: failed > 0 ? `Re-correr smoke (${failed} fallos)` : 'Re-correr smoke (stale)',
        rationale:
          failed > 0
            ? `${failed} sondas fallaron en último smoke.`
            : `Último smoke hace ${Number.isFinite(ageMin) ? Math.round(ageMin) : '?'}min — frescura <60min deseable.`,
        field: 'innovate',
        risk: 'safe_write',
        status: 'suggested',
        auto: true,
        params: {},
        created_at: now,
      });
    }
  } else {
    actions.push({
      id: nid('smoke'),
      kind: 'run_smoke',
      title: 'Correr smoke inicial',
      rationale: 'Sin resultado de smoke disponible.',
      field: 'innovate',
      risk: 'safe_write',
      status: 'suggested',
      auto: true,
      params: {},
      created_at: now,
    });
  }

  // 3. Aprobaciones pendientes → suggest (el humano decide; no auto)
  if (verdict && !('error' in verdict) && (verdict.pending_approvals ?? 0) > 0) {
    actions.push({
      id: nid('approvals'),
      kind: 'suggest',
      title: `Revisar ${verdict.pending_approvals} aprobaciones pendientes`,
      rationale: 'repair_policy requiere decisión humana — el compás las hace visibles.',
      field: 'community',
      risk: 'read_only',
      status: 'suggested',
      auto: false,
      params: {},
      created_at: now,
    });
  }

  // 4. Battery stale → suggest mission (no auto — gasta cómputo)
  const repo = snap.repo as Record<string, any>;
  const battery = repo.battery as Record<string, any> | undefined;
  if (battery && !battery.error && battery.newest_mtime) {
    const ageH = (Date.now() - Date.parse(String(battery.newest_mtime))) / 3_600_000;
    if (ageH > 48) {
      actions.push({
        id: nid('battery'),
        kind: 'trigger_mission',
        title: 'Disparar misión de destilación',
        rationale: `Battery sin writes en ${Math.round(ageH)}h — la comunidad de aprendizaje está quieta.`,
        field: 'community',
        risk: 'safe_write',
        status: 'suggested',
        auto: false,
        params: { mission: 'battery-refresh' },
        created_at: now,
      });
    }
  }

  // 5. Oportunidad top overdue → suggest proposal
  //    (la decisión de crear proposals queda en propose mode + aprobación)
  const topOpp = strategy?.opportunities_ranked?.find(
    (o) => o.status !== 'done' && o.status !== 'rejected'
  );
  if (topOpp?.overdue) {
    actions.push({
      id: nid('proposal'),
      kind: 'create_proposal',
      title: `Proponer: ${topOpp.title}`,
      rationale: `Oportunidad top (score ${topOpp.score}) venció su revisión — candidate a evolution proposal.`,
      field: 'innovate',
      risk: 'process_control',
      status: 'suggested',
      auto: false,
      params: { opportunity_id: topOpp.id, title: topOpp.title },
      created_at: now,
    });
  }

  // 6. Duo dinámico: el campo más débil sugiere un par proposer↔verifier.
  //    Correr un dúo gasta cómputo real → process_control, siempre
  //    pending_approval (el humano decide si la co-producción vale la pena).
  const topDuo = duoSuggestions[0];
  if (topDuo) {
    actions.push({
      id: nid('duo'),
      kind: 'run_duo',
      title: `Dúo ${topDuo.pair} para ${topDuo.field}`,
      rationale: topDuo.rationale,
      field: topDuo.field as FieldId,
      risk: 'process_control',
      status: 'suggested',
      auto: false,
      params: { pair: topDuo.pair, task_type: topDuo.task_type },
      created_at: now,
    });
  }

  // 7. Replan triggers activos → visibilidad como acción suggested
  //    (la decisión de re-planificar es humana; queda en la bandeja).
  if ((strategy?.trigger_candidates?.length ?? 0) > 0) {
    actions.push({
      id: nid('replan'),
      kind: 'suggest',
      title: `${strategy!.trigger_candidates!.length} trigger(s) de replan activos`,
      rationale:
        'decision_policy.replan_triggers se cumple — revisar replan_proposals en la estrategia.',
      field: 'innovate',
      risk: 'read_only',
      status: 'suggested',
      auto: false,
      params: {},
      created_at: now,
    });
  }

  return actions;
}

// ─── Ejecución ─────────────────────────────────────────────────────────

async function post(path: string, body: Record<string, unknown>, timeoutMs = 15_000) {
  const res = await fetch(`${AUTONOMOUS_URL()}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : {}),
      ...AGENT_VC,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(data).slice(0, 200)}`);
  return data;
}

/**
 * Ejecuta una acción. Devuelve la acción actualizada.
 * Solo las `auto` se ejecutan solas (en mode>=recommend); el resto quedan
 * pending_approval hasta que un admin las apruebe vía /actions/:id/approve.
 */
export async function executeAction(action: CompassAction): Promise<CompassAction> {
  const mode = compassMode();

  // Acciones informativas (read_only / kind 'suggest'): no mutan nada —
  // "aprobarlas" no ejecuta trabajo real. Antes caían en pending_approval
  // en modos recommend/propose y se acumulaban como falsos pendientes.
  if (action.risk === 'read_only' || action.kind === 'suggest') {
    return {
      ...action,
      status: 'executed',
      result: { note: 'suggest — no ejecutable' },
      decided_at: new Date().toISOString(),
    };
  }

  const canAuto = mode !== 'observe' && action.auto && action.risk !== 'process_control';

  if (!canAuto && action.risk !== 'process_control') {
    return { ...action, status: 'pending_approval', decided_at: new Date().toISOString() };
  }

  // Las process_control SIEMPRE requieren aprobación humana explícita.
  if (action.status !== 'pending_approval' && action.risk === 'process_control') {
    return { ...action, status: 'pending_approval', decided_at: new Date().toISOString() };
  }

  try {
    let result: unknown;
    switch (action.kind) {
      case 'power_ensure':
        result = await post('/api/v1/power/ensure', { service: action.params?.service });
        break;
      case 'power_sleep':
        result = await post('/api/v1/power/sleep', { service: action.params?.service });
        break;
      case 'run_smoke':
        // El smoke corre todas las sondas en paralelo con timeout interno
        // de 50s por sonda (rust-autonomous-sidecar run_smoke_report) —
        // 15s default siempre abortaba → 17 acciones 'failed' por timeout.
        result = await post('/api/v1/subagents/smoke', {}, 120_000);
        break;
      case 'trigger_mission':
        result = await post(
          `/api/v1/subagents/mission/${encodeURIComponent(String(action.params?.mission ?? ''))}`,
          {}
        );
        break;
      case 'create_proposal': {
        // Evolution ledger (:8084) — ruta real /evolution/proposals
        // (plural). kind debe ser uno de EVOLUTION_KINDS; la oportunidad
        // del portfolio es una mejora de harness/routing → code_improvement.
        result = await post('/api/v1/subagents/evolution/proposals', {
          kind: 'code_improvement',
          title: action.params?.title,
          rationale: action.rationale,
          evidence: [action.params?.opportunity_id ? String(action.params.opportunity_id) : ''],
          proposed_by: 'compass',
        });
        break;
      }
      case 'run_duo': {
        // DuoOrchestrator :8084 — proposer↔verifiers con debate real.
        // background:true → 202 + task async; la traza queda en
        // .agents/data/duo/{task_id}.json + duo_traces.jsonl.
        // task_type namespaced (duo_*) + goal real: sin contenido el
        // proposer debate sobre la nada y nunca converge.
        result = await post('/api/v1/subagents/duo', {
          duo: { pair: action.params?.pair },
          task_type:
            typeof action.params?.task_type === 'string' && action.params.task_type
              ? action.params.task_type
              : 'duo',
          background: true,
          parameters: {
            goal: `${action.title} — ${action.rationale}`.slice(0, 500),
            compass_field: action.field,
          },
        });
        break;
      }
      default:
        return {
          ...action,
          status: 'executed',
          result: { note: 'kind sin executor — no ejecutable' },
        };
    }
    return {
      ...action,
      status: 'executed',
      result,
      decided_at: new Date().toISOString(),
    };
  } catch (e) {
    return {
      ...action,
      status: 'failed',
      result: { error: e instanceof Error ? e.message : String(e) },
      decided_at: new Date().toISOString(),
    };
  }
}

/** Aprueba y ejecuta una acción pending_approval (endpoint admin). */
export async function approveAndExecute(action: CompassAction): Promise<CompassAction> {
  return executeAction({ ...action, status: 'pending_approval' });
}
