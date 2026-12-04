#!/usr/bin/env node
// repo-e2e-sweep.mjs — Barrido E2E del repo delegado 100% al swarm determinista.
// Lanza un workflow (:8084 /api/v1/subagents/workflow) con fases recon→deep→verify,
// pollea la task y consolida métricas (wall_ms por fase/step, success, hallazgos)
// en reports/repo-e2e-sweep-<ts>.md. SIN LLM: solo agentes deterministas.
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = `reports/repo-e2e-sweep-${TS}.md`;
const POLL_MS = 3000;
const TIMEOUT_MS = 15 * 60 * 1000;

try { process.loadEnvFile('.env'); } catch {}
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const ri = (pattern, paths, extra = {}) => ({
  agent_name: 'RepoInspectorAgent', task_type: 'repo_inspect',
  parameters: { pattern, paths, max_results: 50, ...extra },
});

const WORKFLOW = {
  name: `repo-e2e-sweep-${TS}`, // nombre único por corrida → bust de cache del orquestador
  background: true,
  phases: [
    {
      name: 'recon', parallel: true,
      steps: [
        ri('pub mod |mod ', ['rust-autonomous-sidecar/src'], { regex_mode: true, max_results: 60 }),
        ri('router\\.(get|post|put|delete|patch)', ['server/routes'], { regex_mode: true, max_results: 60 }),
        ri('export default function|export const dynamic', ['landing-next/src/app'], { regex_mode: true, file_glob: '**/page.tsx', max_results: 80 }),
        ri('TODO|FIXME|HACK|XXX|DEPRECATED', ['rust-autonomous-sidecar/src', 'server', 'landing-next/src'], { regex_mode: true, max_results: 40 }),
      ],
    },
    {
      name: 'deep', parallel: true, depends_on: ['recon'],
      steps: [
        { agent_name: 'WiringAuditAgent', task_type: 'wiring_audit', parameters: { section: 'summary' } },
        { agent_name: 'ImprovementDiscoveryAgent', task_type: 'improvement', parameters: { mode: 'scan', max_files: 250, max_proposals: 12, include_reports: true } },
        { agent_name: 'UptimeSentryAgent', task_type: 'uptime', parameters: {} },
        { agent_name: 'PredictionsAgent', task_type: 'predict', parameters: { domain: 'general' } },
        { agent_name: 'ContextBrokerAgent', task_type: 'broker', parameters: { query: 'brechas pendientes follow-ups ACP browser pack PENDIENTES', k: 3, web: false } },
      ],
    },
    {
      name: 'verify', parallel: true, depends_on: ['deep'],
      steps: [
        {
          agent_name: 'DocsVerifierAgent', task_type: 'doc_verify',
          parameters: {
            claims: [
              'scripts/byebut.mjs es un CLI headless funcional',
              'config/packs/byebut-core/pack.json define el pack byebut-core v1.0.0',
              'rust-autonomous-sidecar expone POST /api/v1/acp y /api/v1/subagents/workflow',
              'docs/SUBAGENT_REGISTRY.md declara 53 agentes',
            ],
            mode: 'fast', max_claims: 4, timeout_secs: 90,
          },
        },
        ri('acp_sessions|session/new|session/prompt', ['rust-autonomous-sidecar/src/main.rs'], { regex_mode: true, max_results: 20 }),
        ri('JitteredInterval|jitter', ['rust-autonomous-sidecar/src'], { regex_mode: true, max_results: 20 }),
      ],
    },
  ],
};

const t0 = Date.now();
const attachIdx = process.argv.indexOf('--task');
let taskId;
if (attachIdx > -1 && process.argv[attachIdx + 1]) {
  taskId = process.argv[attachIdx + 1];
  console.log(`attach a task existente ${taskId}`);
} else {
  const post = await fetch(`${BASE}/api/v1/subagents/workflow`, { method: 'POST', headers: H, body: JSON.stringify(WORKFLOW) });
  const init = await post.json();
  if (!post.ok) { console.error('WORKFLOW REJECTED', post.status, JSON.stringify(init).slice(0, 800)); process.exit(1); }
  taskId = init.task_id || init.task?.task_id;
  console.log(`workflow aceptado task_id=${taskId} — polleando cada ${POLL_MS}ms`);
}

let final = null;
let consecErr = 0;
let taskStart = t0;
let taskStartOverride = false;
while (Date.now() - taskStart < TIMEOUT_MS) {
  await new Promise(r => setTimeout(r, POLL_MS));
  let j;
  try {
    const r = await fetch(`${BASE}/api/v1/subagents/tasks/${taskId}`, { headers: H });
    j = await r.json().catch(() => ({}));
    consecErr = 0;
  } catch (e) {
    consecErr++;
    process.stdout.write(`\r  poll error x${consecErr} (${e.cause?.code || e.message}) — retry`);
    if (consecErr > 20) { console.error('\nPOLL DEAD'); process.exit(2); }
    continue;
  }
  const st = j.status || j.task?.status || j.state;
  if (!taskStartOverride && j.created_at) { taskStart = Date.parse(j.created_at) || taskStart; taskStartOverride = true; }
  if (['succeeded', 'success', 'completed', 'failed', 'error', 'cancelled'].includes(String(st))) { final = j; break; }
  process.stdout.write(`\r  ${Math.round((Date.now() - taskStart) / 1000)}s status=${st}`);
}
const wallTotal = Date.now() - taskStart;
if (!final) { console.error('\nTIMEOUT'); process.exit(2); }
console.log(`\ndone en ${Math.round(wallTotal / 1000)}s`);

mkdirSync('reports', { recursive: true });
writeFileSync(OUT, JSON.stringify({ task_id: taskId, wall_ms: wallTotal, final }, null, 2));

// ── Consolidación de métricas ──────────────────────────────────────────────
const res = final.response?.result || final.response || final.result || final.output || final;
const flat = res.results || res.steps || res.pipeline_results || [];
// results[] viene aplanado en orden de submit → fase por rangos de WORKFLOW.phases
const phaseOf = [];
for (const ph of WORKFLOW.phases) for (let i = 0; i < ph.steps.length; i++) phaseOf.push(ph.name);
const rows = [];
flat.forEach((it, idx) => {
  const agent = it.agent_name || it.agent || '?';
  const ok = it.success === true || (it.success === undefined && !it.error);
  const wall = it.execution_time_ms ?? it.wall_ms ?? it.duration_ms ?? it.output?.wall_ms ?? null;
  const inner = it.result?.output || it.result || it.output || {};
  const findings = inner.match_count ?? inner.files_scanned ?? inner.count ?? inner.proposals?.length ?? inner.checks?.length ?? inner.uptime_results?.length ?? null;
  const verdict = inner.verdict_summary ?? inner.verdict ?? inner.revenue_ready ?? inner.success ?? null;
  rows.push({
    phase: phaseOf[idx] || 'workflow', agent,
    task_type: it.task_type || '', ok, wall_ms: wall, findings,
    verdict: typeof verdict === 'object' ? JSON.stringify(verdict).slice(0, 120) : verdict,
  });
});
const summary = res.summary || {};
const effectiveWall = summary.duration_ms ?? wallTotal;

const md = [];
md.push(`# Repo E2E Sweep — ${TS}`);
md.push(`\nBarrido determinista (SIN LLM) vía workflow engine. Task: \`${taskId}\``);
md.push(`\n## Métricas globales\n`);
md.push(`- Wall total (orquestador): **${(effectiveWall / 1000).toFixed(1)}s**${summary.duration_ms ? '' : ` (poll: ${(wallTotal / 1000).toFixed(1)}s)`}`);
md.push(`- Steps ejecutados: **${rows.length}**`);
md.push(`- Exitosos: **${rows.filter(r => r.ok).length}** / fallidos: **${rows.filter(r => !r.ok).length}**`);
md.push(`- Wall suma steps: **${(rows.reduce((a, r) => a + (r.wall_ms || 0), 0) / 1000).toFixed(1)}s**`);
if (summary.all_succeeded !== undefined) md.push(`- Orchestrator summary: all_succeeded=${summary.all_succeeded}, duration_ms=${summary.duration_ms}`);
md.push(`\n## Por step\n`);
md.push('| fase | agente | task_type | ok | wall_ms | hallazgos | veredicto |');
md.push('|---|---|---|---|---|---|---|');
for (const r of rows) md.push(`| ${r.phase} | ${r.agent} | ${r.task_type} | ${r.ok ? '✓' : '✗'} | ${r.wall_ms ?? '—'} | ${r.findings ?? '—'} | ${r.verdict ?? '—'} |`);
md.push(`\n## Raw\n\`\`\`json\n${JSON.stringify(res, null, 2).slice(0, 60000)}\n\`\`\``);
writeFileSync(OUT.replace('.md', '-raw.json'), JSON.stringify(final, null, 2));
writeFileSync(OUT, md.join('\n'));
console.log(`reporte → ${OUT}`);
console.log(md.slice(0, 30).join('\n'));
