#!/usr/bin/env node
// app-ideation-deterministic.mjs — Fase 2 SIN LLM: research dirigido a
// verticales/nichos + fact-check de los claims que alimentan el prompt maestro.
// Uso: node scripts/strategy/app-ideation-deterministic.mjs [--task <id>]
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = `reports/app-ideation-det-${TS}.json`;
const POLL_MS = 5000;
const TIMEOUT_MS = 20 * 60 * 1000;

try { process.loadEnvFile('.env'); } catch {}
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const WORKFLOW = {
  name: `app-ideation-det-${TS}`,
  background: true,
  phases: [
    {
      name: 'research', parallel: true,
      steps: [
        {
          agent_name: 'WebSearchAgent', task_type: 'web_search',
          parameters: { query: 'AI agents vertical SaaS accountants dentists property managers small business 2026', depth: 'deep', timeout_secs: 240 },
        },
        {
          agent_name: 'WebSearchAgent', task_type: 'web_search',
          parameters: { query: 'outcome-based pricing AI agent products pay per result 2026', depth: 'deep', timeout_secs: 240 },
        },
        {
          agent_name: 'WebSearchAgent', task_type: 'web_search',
          parameters: { query: 'agentic commerce AI agents checkout payments protocols 2026', depth: 'deep', timeout_secs: 240 },
        },
        {
          agent_name: 'ContextBrokerAgent', task_type: 'broker',
          parameters: { query: 'vertical SaaS AI agents PyME Latin America underserved niches business models', k: 4, web: false },
        },
        {
          agent_name: 'ContextBrokerAgent', task_type: 'broker',
          parameters: { query: 'agentic economy trust governance verification outcomes accountability', k: 4, web: false },
        },
        {
          agent_name: 'DocsVerifierAgent', task_type: 'doc_verify',
          parameters: {
            mode: 'fast', max_claims: 8, timeout_secs: 120,
            claims: [
              'The Outcome Economy: post-SaaS business model framework for autonomous AI agents exists (SSRN 2026)',
              'SaaS industry facing major contraction in 2026 (Forbes SaaS-pocalypse $300B)',
              'AI agent reliability and error cascades are open research problems in 2026',
              '90% of businesses worldwide are SMEs',
              'Agentic commerce protocols (AP2, ACP) launched by major AI labs in 2025',
            ],
          },
        },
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
  console.log(`workflow aceptado task_id=${taskId}`);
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
    process.stdout.write(`\r  poll error x${consecErr} (${e.cause?.code || e.message})`);
    if (consecErr > 20) { console.error('\nPOLL DEAD'); process.exit(2); }
    continue;
  }
  const st = j.status || j.task?.status || j.state;
  if (!taskStartOverride && j.created_at) { taskStart = Date.parse(j.created_at) || taskStart; taskStartOverride = true; }
  if (['succeeded', 'success', 'completed', 'failed', 'error', 'cancelled'].includes(String(st))) { final = j; break; }
  process.stdout.write(`\r  ${Math.round((Date.now() - taskStart) / 1000)}s status=${st}`);
}
if (!final) { console.error('\nTIMEOUT'); process.exit(2); }
const wallTotal = Date.now() - taskStart;
console.log(`\ndone en ${Math.round(wallTotal / 1000)}s`);

mkdirSync('reports', { recursive: true });
writeFileSync(OUT, JSON.stringify({ task_id: taskId, wall_ms: wallTotal, workflow: WORKFLOW, final }, null, 2));
console.log(`raw → ${OUT}`);

const res = final.response?.result || final.response || final.result || final.output || final;
const flat = res.results || res.steps || res.pipeline_results || [];
flat.forEach((it, i) => {
  const agent = it.agent_name || it.agent || `step${i}`;
  const ok = it.success === true || (it.success === undefined && !it.error);
  const inner = it.result?.output || it.result || it.output || {};
  const text = inner.verdict_summary || inner.findings || inner.assembled_context || inner.context || JSON.stringify(inner);
  const t = typeof text === 'string' ? text : JSON.stringify(text, null, 1);
  console.log(`\n===== ${agent} (${ok ? 'ok' : 'FAIL'}) =====`);
  console.log(t.slice(0, 5000));
});
