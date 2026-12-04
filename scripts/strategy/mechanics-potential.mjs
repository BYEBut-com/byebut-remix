#!/usr/bin/env node
// mechanics-potential.mjs — Consulta al swarm+predictor: cómo potenciar la
// mecánica propose→apply→learn (velocidad, cuellos de botella, capacidad,
// innovación). SIN LLM — solo agentes deterministas.
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = `reports/mechanics-potential-${TS}.md`;
const POLL_MS = 3000;
const TIMEOUT_MS = 15 * 60 * 1000;

try { process.loadEnvFile('.env'); } catch {}
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const WORKFLOW = {
  name: `mechanics-potential-${TS}`,
  background: true,
  phases: [
    {
      name: 'speed-bottlenecks', parallel: true,
      steps: [
        { agent_name: 'WorkflowAgent', task_type: 'workflow_analysis', parameters: { focus: 'subagents workflow orchestrator proposal-loop auto-apply' } },
        { agent_name: 'PredictionsAgent', task_type: 'predict', parameters: { domain: 'agent_performance' } },
        { agent_name: 'UptimeSentryAgent', task_type: 'uptime', parameters: {} },
        { agent_name: 'ObservabilityAgent', task_type: 'observability', parameters: {} },
      ],
    },
    {
      name: 'innovation-backlog', parallel: true, depends_on: ['speed-bottlenecks'],
      steps: [
        { agent_name: 'ImprovementDiscoveryAgent', task_type: 'improvement', parameters: { mode: 'scan', max_files: 300, max_proposals: 15, include_reports: true } },
        { agent_name: 'GapAnalyzerAgent', task_type: 'gap_analysis', parameters: { target_dir: 'scripts/strategy', max_files: 100 } },
        { agent_name: 'InsightsAgent', task_type: 'insight', parameters: { context: 'mecanica propose-apply-learn autonoma sin LLM: como potenciar desarrollo innovacion y velocidad del swarm' } },
        { agent_name: 'ContextBrokerAgent', task_type: 'broker', parameters: { query: 'potenciar swarm autonomia velocidad innovacion proposal loop apply learn pendientes roadmap', k: 4, web: false } },
      ],
    },
    {
      name: 'verify-claims', parallel: true, depends_on: ['innovation-backlog'],
      steps: [
        { agent_name: 'RepoInspectorAgent', task_type: 'repo_inspect', parameters: { pattern: 'auto-apply-loop|proposal-loop|repo-e2e-sweep|autonomy-audit', paths: ['scripts/strategy'], regex_mode: true, max_results: 30 } },
        { agent_name: 'DocsVerifierAgent', task_type: 'doc_verify', parameters: { claims: [
          'scripts/strategy/auto-apply-loop.mjs aplica patches DIANA via PatchAgent con verify y rollback',
          'rust-shared-modules DIANA excluye regiones de test del scan de anti-patrones',
        ] } },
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
  const started = await api('/api/v1/subagents/workflow', { method: 'POST', body: JSON.stringify(WORKFLOW) });
  const taskId = started.task_id || started.id || started.task?.id;
  if (!taskId) { console.error('sin task_id', JSON.stringify(started).slice(0, 400)); process.exit(1); }
  console.log(`workflow ${taskId}`);

  let task;
  while (Date.now() - t0 < TIMEOUT_MS) {
    await sleep(POLL_MS);
    try { task = await api(`/api/v1/subagents/tasks/${taskId}`); }
    catch (e) { if (/ECONNRESET|fetch failed/.test(String(e))) continue; throw e; }
    const st = task.status || task.state;
    if (['completed', 'succeeded', 'failed', 'error'].includes(st)) break;
  }
  const wall = Date.now() - t0;
  const results = task?.response?.result?.results || task?.steps || [];
  const ok = results.filter(r => r.success === true || r.status === 'completed' || r.status === 'succeeded');

  mkdirSync('reports', { recursive: true });
  const lines = [`# Mechanics Potential — swarm query (SIN LLM)`, ``, `- ${new Date().toISOString()}`, `- task ${taskId} status ${task?.status}`, `- ${ok.length}/${results.length} steps — wall ${wall}ms`, ``, `## Steps`, ``];
  for (const s of results) {
    const name = s.agent_name || '?';
    const succ = s.success === true;
    const ms = s.execution_time_ms ?? '?';
    lines.push(`- **${succ ? 'OK' : 'FAIL'}** ${name} (${ms}ms)`);
  }
  lines.push('', '## Raw', '', '```json', JSON.stringify(task?.response?.result || task, null, 2).slice(0, 80000), '```');
  writeFileSync(OUT, lines.join('\n'));
  writeFileSync(OUT.replace(/\.md$/, '-raw.json'), JSON.stringify(task, null, 2));
  console.log(`${ok.length}/${results.length} OK — wall ${wall}ms → ${OUT}`);
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
