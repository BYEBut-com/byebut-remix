#!/usr/bin/env node
/**
 * synthesize.mjs — sintetiza findings del swarm con nuestro propio LLM.
 *
 * Lee `.agents/data/async_tasks.json`, extrae los resultados de una misión
 * (task_id prefix: el id de la misión matchea también sus steps `-step-N`),
 * y le pide a :8092 (rust-llm-sidecar) una síntesis/recomendación.
 *
 * Uso:
 *   node scripts/research/synthesize.mjs <task_id_prefix> [opciones]
 *
 * Opciones:
 *   --model <name>     default gemini-3.6-flash (ver /api/v1/models)
 *   --question <text>  pregunta de síntesis (default: recomendación accionable)
 *   --out <file>       guarda markdown en .agents/research/<file>.md
 *   --max-chars <n>    trunca evidencia por step (default 12000)
 *
 * Ejemplo:
 *   node scripts/research/synthesize.mjs 193b81f4 \
 *     --question "¿Qué providers gratuitos OpenAI-compatible conviene agregar a remote.rs y en qué orden?"
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TASKS = path.join(ROOT, '.agents', 'data', 'async_tasks.json');
const LLM = process.env.BYEBUT_LLM_URL || 'http://127.0.0.1:8092';

const args = process.argv.slice(2);
const prefix = args[0];
const opt = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const MODEL = opt('--model', 'gemini-3.6-flash');
const QUESTION = opt('--question',
  'Analizá la evidencia y producí una recomendación accionable y concreta para el equipo ByeBut.');
const OUT = opt('--out', null);
const MAXC = parseInt(opt('--max-chars', '12000'), 10);

if (!prefix) {
  console.error('uso: node scripts/research/synthesize.mjs <task_id_prefix> [--model m] [--question q] [--out f]');
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(TASKS, 'utf8'));
const hits = [];
(function walk(o) {
  if (Array.isArray(o)) return o.forEach(walk);
  if (o && typeof o === 'object') {
    if (typeof o.task_id === 'string' && o.task_id.startsWith(prefix)) hits.push(o);
    Object.values(o).forEach(walk);
  }
})(data);

if (!hits.length) {
  console.error(`sin resultados para task_id prefix "${prefix}" en ${TASKS}`);
  process.exit(1);
}
hits.sort((a, b) => String(a.task_id).localeCompare(String(b.task_id)));

// Campos con contenido útil por step (recursivo, cap por step).
function extractEvidence(r, depth = 0) {
  if (depth > 4 || r == null) return '';
  if (typeof r === 'string') return r.length > MAXC ? r.slice(0, MAXC) + '…[trunc]' : r;
  if (Array.isArray(r)) return r.slice(0, 40).map((v) => extractEvidence(v, depth + 1)).filter(Boolean).join('\n- ');
  if (typeof r === 'object') {
    const skip = new Set(['agent_performance_prediction', 'fsm', 'stage_timings_ms', 'prediction_metadata']);
    return Object.entries(r)
      .filter(([k]) => !skip.has(k))
      .map(([k, v]) => {
        const ev = extractEvidence(v, depth + 1);
        return ev ? `${k}: ${ev}` : '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return String(r);
}

const evidence = hits
  .map((h) => {
    const agent = h.agent_name || h.result?.agent || '?';
    const tid = String(h.task_id).replace(prefix, '').slice(0, 30);
    const body = extractEvidence(h.result ?? h).slice(0, MAXC);
    return `### step ${tid} — ${agent}\n${body || '(sin resultado)'}`;
  })
  .join('\n\n');

const sys = 'Sos el núcleo de conocimiento del ecosistema ByeBut: swarm de agentes, prediction engine, LLM sidecar :8092, monorepo Rust+Next.js. Respondé en español rioplatense, directo, con recomendaciones accionables verificables.';
const user = `EVIDENCIA RECOLECTADA POR EL SWARM (misión ${prefix}):\n\n${evidence}\n\nPREGUNTA: ${QUESTION}\n\nRespondé con análisis concreto: hallazgos clave, recomendación rankeada, riesgos y próximos pasos.`;

const t0 = Date.now();
const resp = await fetch(`${LLM}/v1/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: MODEL,
    messages: [
      { role: 'system', content: sys },
      { role: 'user', content: user },
    ],
    temperature: 0.3,
    max_tokens: parseInt(opt('--max-tokens', '4096'), 10),
  }),
});
const ms = Date.now() - t0;
if (!resp.ok) {
  console.error(`LLM ${resp.status}: ${(await resp.text()).slice(0, 500)}`);
  process.exit(1);
}
const j = await resp.json();
const answer = j.choices?.[0]?.message?.content ?? JSON.stringify(j).slice(0, 2000);

console.log(`\n=== síntesis (${MODEL}, ${ms}ms, ${hits.length} steps) ===\n`);
console.log(answer);

if (OUT) {
  const dir = path.join(ROOT, '.agents', 'research');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, OUT.endsWith('.md') ? OUT : `${OUT}.md`);
  fs.writeFileSync(file, `# Síntesis ${prefix} — ${new Date().toISOString()}\n\nModelo: ${MODEL} (${ms}ms)\n\n## Pregunta\n${QUESTION}\n\n## Evidencia\n${evidence.slice(0, 8000)}\n\n## Síntesis\n${answer}\n`, 'utf8');
  console.log(`\nguardado → ${path.relative(ROOT, file)}`);
}
