#!/usr/bin/env node
// autonomy-audit.mjs — Consulta al swarm + predictor: conexiones, herramientas,
// métricas, capacidad, velocidad e innovación para autonomía SIN LLM.
// Workflow de 3 fases vía :8084 /api/v1/subagents/workflow. SIN LLM.
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = `reports/autonomy-audit-${TS}.md`;
const POLL_MS = 3000;
const TIMEOUT_MS = 15 * 60 * 1000;

try { process.loadEnvFile('.env'); } catch {}
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const WORKFLOW = {
  name: `autonomy-audit-${TS}`,
  background: true,
  phases: [
    {
      name: 'predictor-metrics', parallel: true,
      steps: [
        { agent_name: 'PredictionsAgent', task_type: 'predict', parameters: { domain: 'general' } },
        { agent_name: 'PredictionValidationAgent', task_type: 'validate_predictors', parameters: {} },
        { agent_name: 'ObservabilityAgent', task_type: 'observability', parameters: {} },
        { agent_name: 'UptimeSentryAgent', task_type: 'uptime', parameters: {} },
      ],
    },
    {
      name: 'connections-gaps', parallel: true, depends_on: ['predictor-metrics'],
      steps: [
        { agent_name: 'WiringAuditAgent', task_type: 'wiring_audit', parameters: { section: 'summary' } },
        { agent_name: 'EnvMeshAgent', task_type: 'env_mesh', parameters: {} },
        { agent_name: 'GapAnalyzerAgent', task_type: 'gap_analysis', parameters: { target_dir: '.', max_files: 300 } },
        { agent_name: 'ImprovementDiscoveryAgent', task_type: 'improvement', parameters: { mode: 'scan', max_files: 250, max_proposals: 12, include_reports: true } },
      ],
    },
    {
      name: 'innovation-verify', parallel: true, depends_on: ['connections-gaps'],
      steps: [
        { agent_name: 'InsightsAgent', task_type: 'insight', parameters: { context: 'autonomia sin LLM: capacidad velocidad conexiones metricas e innovacion del swarm determinista' } },
        { agent_name: 'DocsVerifierAgent', task_type: 'doc_verify', parameters: { claims: [
          'rust-autonomous-sidecar expone POST /api/v1/acp y /api/v1/subagents/workflow',
          'scripts/strategy/proposal-loop.mjs encadena scan-propose-execute-learn sin LLM',
          'El registry de subagentes tiene 53 agentes',
        ] } },
        { agent_name: 'ContextBrokerAgent', task_type: 'broker', parameters: { query: 'autonomia velocidad capacidad innovacion gaps pendientes swarm', k: 3, web: false } },
      ],
    },
  ],
};

async function api(path, opts = {}) {
  const r = await fetch(`${BASE}${path}`, { ...opts, headers: H });
  if (!r.ok) throw new Error(`${path} → HTTP ${r.status}`);
  return r.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const t0 = Date.now();
  const started = await api('/api/v1/subagents/workflow', {
    method: 'POST', body: JSON.stringify(WORKFLOW),
  });
  const taskId = started.task_id || started.id || started.task?.id;
  if (!taskId) { console.error('sin task_id', JSON.stringify(started).slice(0, 500)); process.exit(1); }
  console.log(`workflow ${taskId} lanzado`);

  let task;
  while (Date.now() - t0 < TIMEOUT_MS) {
    await sleep(POLL_MS);
    try {
      task = await api(`/api/v1/subagents/tasks/${taskId}`);
    } catch (e) {
      if (String(e).includes('ECONNRESET') || String(e).includes('fetch failed')) continue;
      throw e;
    }
    const st = task.status || task.state;
    if (['completed', 'succeeded', 'failed', 'error'].includes(st)) break;
  }
  const wall = Date.now() - t0;
  const steps = task?.steps || task?.results || [];
  const ok = steps.filter((s) => s.success === true || s.status === 'completed' || s.status === 'succeeded');

  mkdirSync('reports', { recursive: true });
  const lines = [
    `# Autonomy Audit — swarm + predictor (SIN LLM)`,
    ``,
    `- Fecha: ${new Date().toISOString()}`,
    `- Workflow: ${taskId} — status ${task?.status || task?.state}`,
    `- Steps: ${ok.length}/${steps.length} exitosos — wall ${wall}ms`,
    ``,
    `## Steps`,
    ``,
  ];
  for (const s of steps) {
    const name = s.agent_name || s.step_name || s.name || '?';
    const succ = s.success === true || s.status === 'completed' || s.status === 'succeeded';
    const ms = s.duration_ms ?? s.wall_ms ?? s.elapsed_ms ?? '?';
    const res = s.result || s.output || {};
    const brief = JSON.stringify(res).slice(0, 400).replace(/\n/g, ' ');
    lines.push(`- **${succ ? 'OK' : 'FAIL'}** ${name} (${ms}ms): ${brief}`);
  }
  lines.push(``, `## Raw`, ``, '```json', JSON.stringify(task, null, 2).slice(0, 60000), '```');
  writeFileSync(OUT, lines.join('\n'));
  writeFileSync(OUT.replace(/\.md$/, '-raw.json'), JSON.stringify(task, null, 2));
  console.log(`\n${ok.length}/${steps.length} steps OK — wall ${wall}ms`);
  console.log(`reporte: ${OUT}`);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
