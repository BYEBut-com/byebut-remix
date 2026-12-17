/**
 * Oracle Flow — agregador del flujo oráculo → predictor → duo → ejecución →
 * feedback → evolución para la vista interna `/admin/internal/oracle-flow`.
 *
 * Lee las fuentes JSONL/APÉNDICE-only que ya produce el sistema (agent_audit,
 * duo_traces, evolution_traces, speed_ledger, repair_approvals,
 * prediction_feedback) y las normaliza a eventos por etapa. Nada se escribe:
 * es una vista de solo lectura sobre datos que ya existen.
 *
 * Los stages `oracle` y `predictor` no tienen feed por evento (solo métricas
 * agregadas en :8087) — la página los cubre con los endpoints vivos.
 */

import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './batteryStats.js';

export type FlowStage = 'duo' | 'execution' | 'feedback' | 'evolution' | 'governance' | 'infra';

export interface FlowEvent {
  ts: string;
  stage: FlowStage;
  kind: string;
  summary: string;
  agent?: string;
  task_type?: string;
  success?: boolean | null;
  meta?: Record<string, unknown>;
}

export interface StageStats {
  stage: FlowStage;
  events: number;
  coverage_from?: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Lectura tail de JSONL — los archivos grandes (agent_audit ~14MB,
// prediction_feedback ~65MB) se leen desde el final.
// ---------------------------------------------------------------------------

const DEFAULT_TAIL_BYTES = 4 * 1024 * 1024;
const MAX_TAIL_BYTES = 16 * 1024 * 1024;

function tailBudget(name: string): number {
  // agent_audit crece rápido; 8MB cubre bastante más de 24h en uso normal.
  if (name === 'agent_audit.jsonl') return 8 * 1024 * 1024;
  if (name === 'prediction_feedback.jsonl') return 8 * 1024 * 1024;
  return DEFAULT_TAIL_BYTES;
}

function readTailLines(file: string, maxBytes?: number): string[] {
  let fd: number;
  try {
    fd = fs.openSync(file, 'r');
  } catch {
    return [];
  }
  try {
    const size = fs.fstatSync(fd).size;
    const budget = Math.min(maxBytes ?? tailBudget(path.basename(file)), MAX_TAIL_BYTES);
    const start = Math.max(0, size - budget);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    let text = buf.toString('utf8');
    // Si arrancamos a mitad de línea, descartar el primer fragmento.
    if (start > 0) {
      const nl = text.indexOf('\n');
      if (nl >= 0) text = text.slice(nl + 1);
    }
    return text.split('\n').filter((l) => l.trim().length > 0);
  } finally {
    fs.closeSync(fd);
  }
}

function* iterJsonl(file: string, maxBytes?: number): Generator<Record<string, unknown>> {
  for (const line of readTailLines(file, maxBytes)) {
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed === 'object') yield parsed as Record<string, unknown>;
    } catch {
      /* línea corrupta — se saltea */
    }
  }
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function truncate(s: string, n = 160): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function parseTs(v: unknown): string | undefined {
  const s = str(v);
  if (!s) return undefined;
  const t = Date.parse(s);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

// ---------------------------------------------------------------------------
// Normalización por fuente
// ---------------------------------------------------------------------------

function* agentAuditEvents(file: string): Generator<FlowEvent> {
  for (const r of iterJsonl(file)) {
    const ts = parseTs(r.ts);
    if (!ts) continue;
    const agent = str(r.agent) ?? 'agent';
    const taskType = str(r.task_type);
    const success = typeof r.success === 'boolean' ? r.success : null;
    const wallMs = num(r.wall_ms) ?? num(r.execution_time_ms);
    const error = str(r.error);
    yield {
      ts,
      stage: 'execution',
      kind: str(r.kind) ?? 'agent_execute',
      agent,
      task_type: taskType,
      success,
      summary: truncate(
        `${agent}${taskType ? ` · ${taskType}` : ''} → ${success === false ? `FAIL${error ? `: ${error}` : ''}` : 'ok'}${wallMs != null ? ` (${Math.round(wallMs)}ms)` : ''}`
      ),
      meta: { wall_ms: wallMs, attempts: num(r.attempts), retries: num(r.retries) },
    };
  }
}

function* duoEvents(file: string): Generator<FlowEvent> {
  for (const r of iterJsonl(file)) {
    const ts = parseTs(r.ts);
    if (!ts) continue;
    const pair = str(r.pair) ?? 'custom';
    const verdict = str(r.final_verdict) ?? 'unknown';
    const converged = r.converged === true;
    const rounds = num(r.rounds);
    yield {
      ts,
      stage: 'duo',
      kind: 'duo_debate',
      agent: str(r.proposer),
      task_type: str(r.task_type),
      success: converged,
      summary: truncate(
        `duo ${pair} (${str(r.proposer) ?? '?'}) → ${verdict}${rounds != null ? ` · ${rounds}r` : ''}${converged ? ' · converged' : ''}`
      ),
      meta: {
        pair,
        verdict,
        converged,
        rounds,
        auto: r.auto === true,
        verifiers: Array.isArray(r.verifiers) ? r.verifiers : undefined,
      },
    };
  }
}

function* evolutionEvents(file: string): Generator<FlowEvent> {
  for (const r of iterJsonl(file)) {
    const ts = parseTs(r.at);
    if (!ts) continue;
    const event = str(r.event) ?? 'event';
    const title = str(r.title);
    yield {
      ts,
      stage: 'evolution',
      kind: `evolution_${event}`,
      summary: truncate(
        `${event}${str(r.kind) ? ` · ${str(r.kind)}` : ''}${title ? `: ${title}` : ''}`
      ),
      meta: {
        event,
        proposal_id: str(r.proposal_id),
        proposed_by: str(r.proposed_by),
        kind: str(r.kind),
      },
    };
  }
}

function* feedbackEvents(file: string): Generator<FlowEvent> {
  for (const r of iterJsonl(file)) {
    const meta = (r.metadata ?? {}) as Record<string, unknown>;
    const ts = parseTs(meta.recorded_at) ?? parseTs(r.ts);
    if (!ts) continue;
    const domain = str(r.domain) ?? 'unknown';
    const engine = str(meta.engine);
    const confidence = num(r.confidence);
    const expected = (r.expected_output ?? {}) as Record<string, unknown>;
    const accuracy = num(expected.feedback_accuracy) ?? num(expected.accuracy_pct);
    yield {
      ts,
      stage: 'feedback',
      kind: 'prediction_feedback',
      task_type: domain,
      summary: truncate(
        `feedback ${domain}${engine ? ` · ${engine}` : ''}${confidence != null ? ` · conf ${(confidence * 100).toFixed(0)}%` : ''}${accuracy != null ? ` · acc ${accuracy.toFixed(0)}%` : ''}`
      ),
      meta: { domain, engine, confidence, accuracy },
    };
  }
}

function* infraEvents(file: string): Generator<FlowEvent> {
  for (const r of iterJsonl(file)) {
    const ts = parseTs(r.ts);
    if (!ts) continue;
    const kind = str(r.kind) ?? 'probe';
    const id = str(r.id) ?? '';
    const ok = r.ok === true;
    const msMed = num(r.ms_med);
    const violation = r.violation === true;
    yield {
      ts,
      stage: 'infra',
      kind: `speed_${kind}`,
      success: ok && !violation,
      summary: truncate(
        `speed:${kind} ${id} → ${ok ? 'ok' : 'fail'}${msMed != null ? ` (${Math.round(msMed)}ms med)` : ''}${violation ? ' · SLO violation' : ''}`
      ),
      meta: { probe: id, ms_med: msMed, slo_ms: num(r.slo_ms), violation },
    };
  }
}

function* governanceEvents(dir: string): Generator<FlowEvent> {
  const file = path.join(dir, 'repair_approvals.json');
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return;
  }
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as Record<string, unknown>)?.approvals)
      ? ((raw as Record<string, unknown>).approvals as unknown[])
      : [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const status = str(r.status);
    const decidedAt = parseTs(r.decided_at);
    const requestedAt = parseTs(r.requested_at);
    const ts = decidedAt ?? requestedAt;
    if (!ts) continue;
    // Solo eventos "de decisión" para el timeline; pending se muestra en stages.
    if (!decidedAt) continue;
    const agent = str(r.agent) ?? '?';
    const action = str(r.action) ?? '?';
    yield {
      ts,
      stage: 'governance',
      kind: `approval_${status ?? 'unknown'}`,
      agent,
      success: status === 'approved',
      summary: truncate(`approval ${agent}/${action} → ${status ?? '?'}`),
      meta: { approval_id: str(r.id), risk: str(r.risk), status },
    };
  }
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

function dataDir(): string {
  return path.join(repoRoot(), '.agents', 'data');
}

function feedbackFile(): string {
  return path.join(
    repoRoot(),
    '.agents',
    'training',
    'canonical',
    'self_generated',
    'prediction_feedback.jsonl'
  );
}

/**
 * Timeline unificado de eventos del flujo, más nuevos primero.
 * `limit` acota el resultado final (post-merge de todas las fuentes).
 */
export function getFlowTimeline(limit = 60): {
  events: FlowEvent[];
  sources: Record<string, number>;
} {
  const dir = dataDir();
  const sources: Array<[string, () => Generator<FlowEvent>]> = [
    ['agent_audit', () => agentAuditEvents(path.join(dir, 'agent_audit.jsonl'))],
    ['duo_traces', () => duoEvents(path.join(dir, 'duo_traces.jsonl'))],
    ['evolution_traces', () => evolutionEvents(path.join(dir, 'evolution_traces.jsonl'))],
    ['speed_ledger', () => infraEvents(path.join(dir, 'speed_ledger.jsonl'))],
    ['governance', () => governanceEvents(dir)],
    ['prediction_feedback', () => feedbackEvents(feedbackFile())],
  ];

  const events: FlowEvent[] = [];
  const counts: Record<string, number> = {};
  for (const [name, gen] of sources) {
    let n = 0;
    for (const ev of gen()) {
      events.push(ev);
      n++;
    }
    counts[name] = n;
  }

  events.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));

  // Balance por etapa: prediction_feedback llega en ráfagas (self-play) y
  // sin cuota monopolizaría el timeline. Primera pasada: cuota equitativa
  // por etapa presente; segunda pasada: rellena por recencia sin límite.
  const limitClamped = Math.min(Math.max(limit, 1), 500);
  const stagesPresent = new Set(events.map((e) => e.stage));
  const quota = Math.max(2, Math.ceil(limitClamped / Math.max(stagesPresent.size, 1)));
  const taken = new Set<FlowEvent>();
  const picked: FlowEvent[] = [];
  const perStage = new Map<string, number>();
  for (const ev of events) {
    if (picked.length >= limitClamped) break;
    const n = perStage.get(ev.stage) ?? 0;
    if (n < quota) {
      perStage.set(ev.stage, n + 1);
      taken.add(ev);
      picked.push(ev);
    }
  }
  for (const ev of events) {
    if (picked.length >= limitClamped) break;
    if (!taken.has(ev)) {
      taken.add(ev);
      picked.push(ev);
    }
  }
  picked.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  return { events: picked, sources: counts };
}

/**
 * Stats por etapa en una ventana de horas. La cobertura real depende del
 * tail leído de cada fuente — se expone `coverage_from` para honestidad.
 */
export function getStageStats(hours = 24): { stages: StageStats[]; window_hours: number } {
  const since = Date.now() - hours * 3600_000;
  const dir = dataDir();

  const collect = (gen: () => Generator<FlowEvent>) => {
    const inWindow: FlowEvent[] = [];
    let oldest: string | undefined;
    for (const ev of gen()) {
      const t = Date.parse(ev.ts);
      if (!oldest || t < Date.parse(oldest)) oldest = ev.ts;
      if (t >= since) inWindow.push(ev);
    }
    return { inWindow, oldest };
  };

  const stages: StageStats[] = [];

  // execution
  {
    const { inWindow, oldest } = collect(() =>
      agentAuditEvents(path.join(dir, 'agent_audit.jsonl'))
    );
    const ok = inWindow.filter((e) => e.success === true).length;
    const fail = inWindow.filter((e) => e.success === false).length;
    const walls = inWindow.map((e) => num(e.meta?.wall_ms)).filter((v): v is number => v != null);
    walls.sort((a, b) => a - b);
    const byTask: Record<string, { ok: number; fail: number }> = {};
    for (const e of inWindow) {
      const k = e.task_type ?? e.agent ?? 'unknown';
      byTask[k] ??= { ok: 0, fail: 0 };
      if (e.success === true) byTask[k].ok++;
      else if (e.success === false) byTask[k].fail++;
    }
    const topFailing = Object.entries(byTask)
      .map(([task_type, c]) => ({
        task_type,
        ...c,
        success_rate: c.ok + c.fail > 0 ? c.ok / (c.ok + c.fail) : null,
      }))
      .filter((t) => (t.fail ?? 0) > 0)
      .sort((a, b) => (b.fail ?? 0) - (a.fail ?? 0))
      .slice(0, 5);
    stages.push({
      stage: 'execution',
      events: inWindow.length,
      coverage_from: oldest,
      succeeded: ok,
      failed: fail,
      success_rate: ok + fail > 0 ? ok / (ok + fail) : null,
      wall_ms_p50: walls.length ? walls[Math.floor(walls.length / 2)] : null,
      top_failing: topFailing,
    });
  }

  // duo
  {
    const { inWindow, oldest } = collect(() => duoEvents(path.join(dir, 'duo_traces.jsonl')));
    const converged = inWindow.filter((e) => e.meta?.converged === true).length;
    const verdicts: Record<string, number> = {};
    for (const e of inWindow) {
      const v = str(e.meta?.verdict) ?? 'unknown';
      verdicts[v] = (verdicts[v] ?? 0) + 1;
    }
    stages.push({
      stage: 'duo',
      events: inWindow.length,
      coverage_from: oldest,
      converged,
      convergence_rate: inWindow.length > 0 ? converged / inWindow.length : null,
      verdicts,
    });
  }

  // feedback
  {
    const { inWindow, oldest } = collect(() => feedbackEvents(feedbackFile()));
    stages.push({
      stage: 'feedback',
      events: inWindow.length,
      coverage_from: oldest,
    });
  }

  // evolution
  {
    const { inWindow, oldest } = collect(() =>
      evolutionEvents(path.join(dir, 'evolution_traces.jsonl'))
    );
    stages.push({ stage: 'evolution', events: inWindow.length, coverage_from: oldest });
  }

  // governance — repair_approvals.json completo (cap 200)
  {
    const file = path.join(dir, 'repair_approvals.json');
    let pending = 0;
    let decided = 0;
    let oldest: string | undefined;
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray((raw as Record<string, unknown>)?.approvals)
          ? ((raw as Record<string, unknown>).approvals as unknown[])
          : [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const ts = parseTs(r.decided_at) ?? parseTs(r.requested_at);
        if (ts && (!oldest || ts < oldest)) oldest = ts;
        if (r.status === 'pending') pending++;
        else if (str(r.decided_at)) {
          const t = Date.parse(str(r.decided_at)!);
          if (t >= since) decided++;
        }
      }
    } catch {
      /* sin archivo */
    }
    stages.push({
      stage: 'governance',
      events: decided,
      coverage_from: oldest,
      pending_approvals: pending,
      decided_in_window: decided,
    });
  }

  // infra
  {
    const { inWindow, oldest } = collect(() => infraEvents(path.join(dir, 'speed_ledger.jsonl')));
    const violations = inWindow.filter((e) => e.meta?.violation === true).length;
    stages.push({
      stage: 'infra',
      events: inWindow.length,
      coverage_from: oldest,
      slo_violations: violations,
    });
  }

  return { stages, window_hours: hours };
}
