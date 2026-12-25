/**
 * Producers — regeneración de los reportes que alimentan los checks
 * estáticos de la Escuadra.
 *
 * Cada check estático lee `reports/<nombre>`; si el reporte falta o
 * está stale, el check reporta `unknown`/`degraded` honesto pero el
 * dato no mejora solo. Este módulo mapea check → productor:
 *
 *  - kind 'script': `node <script> <args>` con cwd=repoRoot, se espera
 *    el exit code (timeout por productor).
 *  - kind 'agent':  POST :8084 /api/v1/subagents/execute con
 *    background:true — el agente escribe su reporte de forma async;
 *    el refresh devuelve el task_id y el resultado llega en el
 *    próximo sweep (honesto: no esperamos al agente).
 *
 * `after`: dependencia de orden — wiring_contract necesita un
 * wiring-audit fresco para construir el contrato.
 * `heavy`: productores que agregan muchas fuentes (ground-truth) —
 * solo corren si se piden explícitamente.
 */

import { spawn } from 'node:child_process';
import path from 'node:path';
import { repoRoot } from '../batteryStats.js';
import { agentVcHeaders } from '../agentVc.js';
import { resolveAutonomousSidecarUrl } from '../activeSidecar.js';

export interface ProducerDef {
  check_id: string;
  label: string;
  kind: 'script' | 'agent';
  script?: string;
  args?: string[];
  agent?: string;
  timeout_ms: number;
  after?: string;
  heavy?: boolean;
}

export const PRODUCERS: ProducerDef[] = [
  {
    check_id: 'wiring_audit',
    label: 'Wiring audit',
    kind: 'script',
    script: 'scripts/wiring-audit/audit-wiring.mjs',
    args: ['--json'],
    timeout_ms: 180_000,
  },
  {
    check_id: 'wiring_contract',
    label: 'Wiring contract',
    kind: 'script',
    script: 'scripts/wiring-contract/build-contract.mjs',
    timeout_ms: 60_000,
    after: 'wiring_audit',
  },
  {
    check_id: 'mock_audit',
    label: 'Mock audit',
    kind: 'script',
    script: 'scripts/mock-audit/audit-mocks.mjs',
    // --warn: el script sale con exit 1 si hay criticals; el reporte se
    // escribe igual y el check es quien puntúa — no es falla del runner.
    args: ['--json', '--warn'],
    timeout_ms: 120_000,
  },
  {
    check_id: 'envmesh',
    label: 'EnvMesh',
    kind: 'agent',
    agent: 'EnvMeshAgent',
    timeout_ms: 30_000,
  },
  {
    check_id: 'doc_freshness',
    label: 'Doc freshness',
    kind: 'agent',
    agent: 'DocFreshnessAgent',
    timeout_ms: 30_000,
  },
  {
    check_id: 'ground_truth',
    label: 'Ground truth',
    kind: 'script',
    script: 'scripts/ground-truth/collect.mjs',
    args: ['--json'],
    timeout_ms: 300_000,
    heavy: true,
  },
  {
    check_id: 'distill_loop',
    label: 'Distillation loop',
    kind: 'script',
    script: 'scripts/research/distill-metrics-producer.mjs',
    timeout_ms: 30_000,
  },
];

export interface ProducerResult {
  check_id: string;
  label: string;
  kind: 'script' | 'agent';
  status: 'ran' | 'dispatched' | 'failed' | 'skipped';
  detail: string;
  duration_ms: number;
  task_id?: string;
}

function tail(s: string, n = 400): string {
  const t = s.trim();
  return t.length > n ? `…${t.slice(-n)}` : t;
}

function runScript(def: ProducerDef): Promise<ProducerResult> {
  const started = Date.now();
  const scriptAbs = path.join(repoRoot(), def.script!);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [scriptAbs, ...(def.args ?? [])], {
      cwd: repoRoot(),
      timeout: def.timeout_ms,
      windowsHide: true,
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) =>
      resolve({
        check_id: def.check_id,
        label: def.label,
        kind: 'script',
        status: 'failed',
        detail: `spawn error: ${e.message}`,
        duration_ms: Date.now() - started,
      })
    );
    child.on('close', (code) => {
      const ok = code === 0;
      resolve({
        check_id: def.check_id,
        label: def.label,
        kind: 'script',
        status: ok ? 'ran' : 'failed',
        detail: ok ? tail(out) || 'ok' : `exit ${code}: ${tail(err || out)}`,
        duration_ms: Date.now() - started,
      });
    });
  });
}

async function runAgent(def: ProducerDef): Promise<ProducerResult> {
  const started = Date.now();
  // Blue-green: slot activo puede ser :9084 tras un rebuild.
  const base = resolveAutonomousSidecarUrl();
  const key = process.env.SIDECAR_API_KEY?.trim();
  try {
    const res = await fetch(`${base}/api/v1/subagents/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(key ? { 'x-sidecar-key': key } : {}),
        ...agentVcHeaders(),
      },
      body: JSON.stringify({
        agent_name: def.agent,
        task: `refresh report for square check ${def.check_id}`,
        background: true,
      }),
      signal: AbortSignal.timeout(def.timeout_ms),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        check_id: def.check_id,
        label: def.label,
        kind: 'agent',
        status: 'failed',
        detail: `HTTP ${res.status}: ${tail(JSON.stringify(data))}`,
        duration_ms: Date.now() - started,
      };
    }
    return {
      check_id: def.check_id,
      label: def.label,
      kind: 'agent',
      status: 'dispatched',
      detail: `task ${data.task_id ?? '?'} — el reporte aterriza async`,
      duration_ms: Date.now() - started,
      task_id: typeof data.task_id === 'string' ? data.task_id : undefined,
    };
  } catch (e) {
    return {
      check_id: def.check_id,
      label: def.label,
      kind: 'agent',
      status: 'failed',
      detail: e instanceof Error ? e.message : String(e),
      duration_ms: Date.now() - started,
    };
  }
}

/**
 * Ejecuta los productores pedidos (o todos los no-heavy por defecto).
 * Secuencial a propósito: wiring_contract depende de wiring_audit y
 * los scripts son CPU-bound — en paralelo solo se pisarían.
 */
export async function refreshReports(opts: {
  checks?: string[];
  includeHeavy?: boolean;
}): Promise<ProducerResult[]> {
  let defs = PRODUCERS;
  if (opts.checks?.length) {
    const wanted = new Set(opts.checks);
    defs = defs.filter((d) => wanted.has(d.check_id));
  } else if (!opts.includeHeavy) {
    defs = defs.filter((d) => !d.heavy);
  }
  if (!defs.length) return [];

  // Ordenar por dependencia `after` (wiring_contract va después de
  // wiring_audit). Topológico simple: los que tienen `after` al final.
  const ordered = [...defs.filter((d) => !d.after), ...defs.filter((d) => d.after)];

  const results: ProducerResult[] = [];
  for (const def of ordered) {
    // Si el `after` pedido falló, el dependiente igual corre — el
    // script tiene su propio fallback (build-contract usa el último
    // audit disponible, no necesariamente el de este run).
    results.push(def.kind === 'script' ? await runScript(def) : await runAgent(def));
  }
  return results;
}
