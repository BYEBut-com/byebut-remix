/**
 * subagentMetrics — agregador de métricas de ejecución del swarm.
 *
 * Fuente primaria: `.agents/data/agent_bins.json` — bins de performance por
 * agente mantenidos por rust-autonomous-sidecar (tasks_ok / tasks_fail /
 * tasks_infra / total_ms / ewma_fail / senescent). Es el libro de contable
 * que el propio sidecar actualiza en cada ejecución; leerlo desde disco es
 * más barato y más honesto que re-agregar agent_audit.jsonl (30MB) por request.
 *
 * Complementos:
 *  - `.agents/loop/queue.jsonl` → queue_depth (items pending/running del
 *    improvement-loop, la cola real de trabajo del swarm).
 *  - `.harness/facts.json` → registered_subagents (registry generado desde
 *    disco por `npm run docs:gen`; fallback: keys de agent_bins).
 *
 * Cache en memoria TTL=60s con single-flight: el archivo se reescribe seguido
 * y un request no debe pagar el parse completo.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BINS_PATH = path.join(ROOT, '.agents', 'data', 'agent_bins.json');
const QUEUE_PATH = path.join(ROOT, '.agents', 'loop', 'queue.jsonl');
const FACTS_PATH = path.join(ROOT, '.harness', 'facts.json');

const TTL_MS = 60_000;

interface AgentBin {
  tasks_ok: number;
  tasks_fail: number;
  tasks_infra: number;
  total_ms: number;
  ewma_fail?: number;
  senescent?: boolean;
}

interface MetricsSnapshot {
  registered_subagents: number;
  queue_depth: number;
  total_tasks_processed: number;
  successful_tasks: number;
  failed_tasks: number;
  success_rate: number;
  average_latency_ms: number;
  latency_by_subagent: Record<string, number>;
  agents_with_data: number;
  senescent_agents: number;
  bins_updated_at: string | null;
  computed_at: string;
}

let cache: { at: number; value: MetricsSnapshot } | null = null;
let inflight: Promise<MetricsSnapshot> | null = null;

async function readJsonSafe<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

async function queueDepth(): Promise<number> {
  try {
    const raw = await readFile(QUEUE_PATH, 'utf8');
    let depth = 0;
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const item = JSON.parse(line) as { status?: string };
        if (item.status === 'pending' || item.status === 'running' || item.status === 'scheduled') {
          depth++;
        }
      } catch {
        // línea corrupta: no cuenta
      }
    }
    return depth;
  } catch {
    return 0;
  }
}

async function computeSnapshot(): Promise<MetricsSnapshot> {
  const [bins, facts, depth] = await Promise.all([
    readJsonSafe<{ agents?: Record<string, AgentBin>; updated_at?: string }>(BINS_PATH),
    readJsonSafe<{ agents?: string[] }>(FACTS_PATH),
    queueDepth(),
  ]);

  const agents = bins?.agents ?? {};
  const names = Object.keys(agents);

  let ok = 0;
  let fail = 0;
  let infra = 0;
  let msSum = 0;
  let msN = 0;
  let senescent = 0;
  const latencyBySubagent: Record<string, number> = {};

  for (const [name, b] of Object.entries(agents)) {
    const tasks = (b.tasks_ok ?? 0) + (b.tasks_fail ?? 0) + (b.tasks_infra ?? 0);
    ok += b.tasks_ok ?? 0;
    fail += b.tasks_fail ?? 0;
    infra += b.tasks_infra ?? 0;
    msSum += b.total_ms ?? 0;
    msN += tasks;
    if (b.senescent) senescent++;
    if (tasks > 0 && (b.total_ms ?? 0) > 0) {
      latencyBySubagent[name] = (b.total_ms ?? 0) / tasks;
    }
  }

  const processed = ok + fail + infra;
  const registered =
    Array.isArray(facts?.agents) && facts.agents.length > 0 ? facts.agents.length : names.length;

  return {
    registered_subagents: registered,
    queue_depth: depth,
    total_tasks_processed: processed,
    successful_tasks: ok,
    failed_tasks: fail + infra,
    success_rate: processed > 0 ? ok / processed : 0,
    average_latency_ms: msN > 0 ? msSum / msN : 0,
    latency_by_subagent: latencyBySubagent,
    agents_with_data: names.length,
    senescent_agents: senescent,
    bins_updated_at: bins?.updated_at ?? null,
    computed_at: new Date().toISOString(),
  };
}

/** Snapshot de métricas con cache TTL + single-flight. */
export async function getSubagentMetricsSnapshot(): Promise<MetricsSnapshot> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
  if (!inflight) {
    inflight = computeSnapshot()
      .then((value) => {
        cache = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Vista agregada para /executor/metrics: totales + peores agentes + bins meta. */
export async function getExecutorMetrics() {
  const snapshot = await getSubagentMetricsSnapshot();
  const bins = await readJsonSafe<{
    agents?: Record<string, AgentBin>;
    version?: number;
    updated_at?: string;
  }>(BINS_PATH);
  const agents = bins?.agents ?? {};

  const byFailures = Object.entries(agents)
    .map(([name, b]) => ({
      agent: name,
      tasks_ok: b.tasks_ok ?? 0,
      tasks_fail: b.tasks_fail ?? 0,
      tasks_infra: b.tasks_infra ?? 0,
      ewma_fail: b.ewma_fail ?? 0,
      senescent: !!b.senescent,
    }))
    .filter((a) => a.tasks_fail + a.tasks_infra > 0)
    .sort((a, b) => b.tasks_fail + b.tasks_infra - (a.tasks_fail + a.tasks_infra))
    .slice(0, 15);

  const byLatency = Object.entries(snapshot.latency_by_subagent)
    .map(([agent, avg_ms]) => ({ agent, avg_ms: Math.round(avg_ms) }))
    .sort((a, b) => b.avg_ms - a.avg_ms)
    .slice(0, 15);

  return {
    success: true,
    source: 'agent_bins.json',
    bins_version: bins?.version ?? null,
    bins_updated_at: bins?.updated_at ?? null,
    computed_at: snapshot.computed_at,
    queue_depth: snapshot.queue_depth,
    registered_subagents: snapshot.registered_subagents,
    agents_with_data: snapshot.agents_with_data,
    totals: {
      tasks_processed: snapshot.total_tasks_processed,
      successful: snapshot.successful_tasks,
      failed: snapshot.failed_tasks,
      success_rate: snapshot.success_rate,
      average_latency_ms: Math.round(snapshot.average_latency_ms),
    },
    senescent_agents: snapshot.senescent_agents,
    worst_by_failures: byFailures,
    slowest_by_avg_latency: byLatency,
  };
}
