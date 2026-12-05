#!/usr/bin/env node
// app-ideation-research.mjs — Fase 1 del pipeline de ideación: research swarm
// para proponer una app independiente disruptiva. Lanza workflow en :8084,
// pollea la task y guarda el resultado crudo en reports/app-ideation-<ts>.json.
// Uso: node scripts/strategy/app-ideation-research.mjs [--task <id>]
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = `reports/app-ideation-${TS}.json`;
const POLL_MS = 5000;
const TIMEOUT_MS = 20 * 60 * 1000;

try { process.loadEnvFile('.env'); } catch {}
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const BRIEF =
  'App 100% independiente (repo nuevo, sin relación con ByeBut) pero que aproveche ' +
  'tendencias reales: economía agéntica, identidad soberana, vertical AI, ' +
  'monetización B2B/B2C. Objetivo: propuesta disruptiva con wedge claro, MVP ' +
  'full-stack (landing + backend + frontend + wiring) construible en días, no meses.';

const WORKFLOW = {
  name: `app-ideation-research-${TS}`,
  background: true,
  phases: [
    {
      name: 'research', parallel: true,
      steps: [
        {
          agent_name: 'WebSearchAgent', task_type: 'web_search',
          parameters: {
            query: 'emerging software product opportunities 2026 agentic economy whitespace underserved markets',
            interpret: true, depth: 'deep', timeout_secs: 240,
          },
        },
        {
          agent_name: 'WebSearchAgent', task_type: 'web_search',
          parameters: {
            query: 'AI agents for small business vertical SaaS trends 2026 revenue models',
            interpret: true, depth: 'deep', timeout_secs: 240,
          },
        },
        {
          agent_name: 'MarketAgent', task_type: 'market_analysis',
          parameters: { context: BRIEF, query: 'independent SaaS opportunity agentic economy 2026 tam wedge monetization' },
        },
        {
          agent_name: 'TechnologyAgent', task_type: 'technology',
          parameters: { context: 'new independent full-stack AI product, small team, fast MVP to production', query: 'recommended stack Next.js Express Postgres Redis for AI product MVP 2026' },
        },
        {
          agent_name: 'ContextBrokerAgent', task_type: 'broker',
          parameters: { query: 'agentic economy sovereign identity vertical AI underserved niches platform business models', k: 4, web: true },
        },
        {
          agent_name: 'PredictionsAgent', task_type: 'predict',
          parameters: { domain: 'general', context: 'new independent software product launch timing market timing risk' },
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

// Resumen legible por step
const res = final.response?.result || final.response || final.result || final.output || final;
const flat = res.results || res.steps || res.pipeline_results || [];
flat.forEach((it, i) => {
  const agent = it.agent_name || it.agent || `step${i}`;
  const ok = it.success === true || (it.success === undefined && !it.error);
  const inner = it.result?.output || it.result || it.output || {};
  const text = inner.market_analysis_markdown || inner.insights_markdown || inner.recommendations_markdown ||
    inner.creative_suggestions_markdown || inner.findings || inner.predictions || inner.assembled_context ||
    JSON.stringify(inner).slice(0, 400);
  const t = typeof text === 'string' ? text : JSON.stringify(text);
  console.log(`\n===== ${agent} (${ok ? 'ok' : 'FAIL'}) =====`);
  console.log(t.slice(0, 3000));
});
