#!/usr/bin/env node
// app-ideation-synthesis.mjs — Fase 2: ideación/disrupción con agentes LLM.
// Consume la evidencia resumida de fase 1 (reports/app-ideation-*.json) y
// pide a Creativity/Insights/Fusion/Planning que propongan la app + plan.
// Uso: node scripts/strategy/app-ideation-synthesis.mjs [--task <id>]
import { writeFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';

const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = `reports/app-ideation-synthesis-${TS}.json`;
const POLL_MS = 8000;
const TIMEOUT_MS = 25 * 60 * 1000;

try { process.loadEnvFile('.env'); } catch {}
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

// ── Evidencia condensada de fase 1 ──────────────────────────────────────────
let latestPhase1 = null;
try {
  const files = readdirSync('reports').filter(f => f.startsWith('app-ideation-2') && f.endsWith('.json') && !f.includes('synthesis')).sort();
  if (files.length) latestPhase1 = JSON.parse(readFileSync(`reports/${files[files.length - 1]}`, 'utf8'));
} catch {}

const EVIDENCE = `
EVIDENCIA RESEARCH (web real, ago-dic 2026):
- "The Outcome Economy: A Business Model Design Framework for the Post-SaaS Era of Autonomous AI Agents" (SSRN 2026): el modelo SaaS tradicional colapsa; los agentes autónomos cobran por OUTCOME, no por seat.
- "The Agentic Product Lifecycle (APL): framework de gobernanza autónoma de producto" (2026).
- "How AI Will Reshape the SaaS Industry by 2030: The Coming Middle Market Collapse" (Zenodo 2026) + Forbes "SaaS-pocalypse $300B evaporated" (2026): las herramientas horizontales genéricas pierden; ganan verticales con agentes que ejecutan trabajo real.
- "AgentShield: Fortifying Web Applications Against AI Agents and Agentic Browsers" + "Towards a Science of AI Agent Reliability" + "From Spark to Fire: error cascades in LLM multi-agent" (todos 2026): la fiabilidad y gobernanza de agentes es EL problema abierto — nadie lo resuelve bien todavía.
- "Fifty-One Maps, No Territory: definitional divergence in the Agentic Economy (2021-2026)": ni siquiera hay definiciones estandarizadas — whitespace total.
- Canonical ByeBut: 90% de negocios son PyMEs desatendidas por bancos tradicionales; telemedicina necesita modelos de costo ultra-bajos; existe vertical govtech UDLP (Uruguay).
- Señal convergente: agentes que EJECUTAN trabajo por outcome + vertical PyME + gobernanza/confianza = la intersección menos competida.
`;

const BRIEF = `Proponé UNA app independiente (repo nuevo, full-stack, MVP en días) que sea disruptiva: ` +
  `tiene que tener un wedge claro en la economía agéntica, servir a un nicho desatendido, ` +
  `monetizar por outcome/resultado (no por seat), y ser construible con stack estándar ` +
  `(Next.js + Express/FastAPI + Postgres + Redis + LLM API). Priorizá originalidad + factibilidad.`;

const WORKFLOW = {
  name: `app-ideation-synthesis-${TS}`,
  background: true,
  phases: [
    {
      name: 'ideate', parallel: true,
      steps: [
        {
          agent_name: 'CreativityAgent', task_type: 'innovation',
          parameters: { context: `${BRIEF}\n\n${EVIDENCE}\n\nGenerá 5 conceptos de producto distintos y rankealos por disrupción×factibilidad. Para el top: nombre, wedge, monetización, MVP scope.` },
        },
        {
          agent_name: 'InsightsAgent', task_type: 'insight',
          parameters: { query: 'diseño de producto y arquitectura para una app de agentes autónomos que cobra por outcome en vertical PyME', context: `${BRIEF}\n${EVIDENCE}` },
        },
        {
          agent_name: 'FusionDelegateAgent', task_type: 'fusion',
          parameters: {
            timeout_secs: 480,
            input: `Sos el arquitecto de producto de una startup. ${BRIEF}\n\n${EVIDENCE}\n\nRespondé en español con: (1) La app elegida: nombre + propuesta de valor en 2 líneas + por qué es disruptiva y no existe. (2) El wedge inicial concreto (primer cliente ideal). (3) Modelo de monetización por outcome. (4) Arquitectura técnica end-to-end: frontend, backend, DB, integraciones LLM/agentes, auth. (5) MVP scope: qué entra y qué NO entra en v1. Sé específico y accionable.`,
          },
        },
        {
          agent_name: 'PlanningAgent', task_type: 'plan',
          parameters: {
            goal: 'Construir end-to-end la app independiente propuesta (landing + backend + frontend + DB + wiring + deploy) en repo nuevo',
            domain: 'general',
            context: { goal: 'MVP full-stack app nueva, equipo agente+humano, stack Next.js/Express/Postgres/Redis/LLM', evidence: EVIDENCE.slice(0, 2000) },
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
  const text = inner.creative_suggestions_markdown || inner.insights_markdown || inner.response || inner.plan || inner.steps || JSON.stringify(inner);
  const t = typeof text === 'string' ? text : JSON.stringify(text, null, 1);
  console.log(`\n===== ${agent} (${ok ? 'ok' : 'FAIL'}) =====`);
  console.log(t.slice(0, 6000));
});
