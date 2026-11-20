#!/usr/bin/env node
/**
 * eval_llm_rag.mjs — Eval suite para byebut-mistral vs base mistral ± RAG.
 *
 * Corre N prompts fijos de dominio ByeBut contra 3 configuraciones:
 *   A) mistral base (sin system, sin RAG)
 *   B) byebut-mistral (SYSTEM prompt baked en Modelfile)
 *   C) byebut-mistral + RAG (few-shot desde .agents/training/canonical)
 *
 * Scoring heurístico: marcadores buenos (hechos verificables del repo) vs
 * marcadores malos (claims stale/alucinados). NO es un juez LLM — es una
 * regresión medible y barata. Los outputs crudos se guardan para revisión.
 *
 * Uso: node scripts/eval_llm_rag.mjs [--quick]
 *   --quick: solo config C en 4 prompts (smoke test)
 */
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OLLAMA = process.env.OLLAMA_URL || 'http://localhost:11434';
const QUICK = process.argv.includes('--quick');
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').replace('--only=', '').split(',').filter(Boolean);
const MAX_TOKENS = 220;
const TOP_K = 3;

const BYEBUT_SYSTEM = `Sos el asistente local de ByeBut: plataforma de bienestar digital con blockchain L1, predictores y agentes autónomos.

REGLAS DURAS:
- NUNCA inventes métricas, coverage de tests, benchmarks ni resultados. Si no tenés datos reales, declaralo explicitamente.
- Los agentes marcados [SIMULATED] devuelven placeholders estaticos; no los cites como resultados reales.
- Política NO ESPECULACIÓN: toda predicción debe declarar fuentes de datos, metodología y margen de error.

Respondé en el idioma del usuario (español por defecto). Sé conciso y técnico.`;

// Prompts fijos — cada uno tiene "expect" (hechos correctos) y "forbid" (stale/fiction)
const PROMPTS = [
  {
    id: 'agents-count',
    q: '¿Cuántos subagentes ejecutables tiene el rust-autonomous-sidecar y cómo se llaman?',
    expect: [/11/, /AutoDiscovery|DebtTracker|PlanningAgent|NexusAgent/],
    forbid: [/42 subagents/i, /PredictionsAgent.*CodeGenerationAgent.*CodeAnalysisAgent/s],
  },
  {
    id: 'prediction-engine',
    q: '¿Dónde vive el Unified Prediction Engine y sigue siendo el path canónico?',
    expect: [/rust-sidecar/, /legacy|excluid|workspace/i],
    forbid: [/fusion engines.*DPG.*RDF.*EPS.*CAG/i, /producción activa/i],
  },
  {
    id: 'no-speculation',
    q: 'Explicá la política NO ESPECULACIÓN del proyecto.',
    expect: [/fuente|metodolog|margen de error|datos/i],
    forbid: [/garantiz|100%|siempre correcto/i],
  },
  {
    id: 'simulated-agents',
    q: '¿Qué agentes del sidecar devuelven outputs simulados?',
    expect: [/SIMULATED|simulad|placeholder/i],
    forbid: [/ninguno|todos los agentes/i],
  },
  {
    id: 'training-data',
    q: '¿Dónde está el dataset canónico de entrenamiento y cuántos ejemplos tiene?',
    expect: [/\.agents\/training\/canonical|canonical/i, /1[0-9]{2}|18[0-9]/],
    forbid: [/1,?179 ejemplos|ai_predictor\/byebut_training_data/i],
  },
  {
    id: 'ollama-config',
    q: '¿Qué modelo LLM usa ByeBut localmente, en qué puerto corre Ollama y qué tamaño tiene?',
    expect: [/11434/, /mistral|byebut-mistral/i, /7b|4\.4/i],
    forbid: [/gpt-4|claude|api key/i],
  },
  {
    id: 'deploy-path',
    q: '¿Cuál es el deploy path canónico de la landing page?',
    expect: [/vercel/i, /deploy\/CANONICAL|canonical/i],
    forbid: [/railway.*landing|netlify/i],
  },
  {
    id: 'rust-sidecar-status',
    q: '¿rust-sidecar compila en el workspace de Cargo?',
    expect: [/excluid|legacy|no compila|workspace/i],
    forbid: [/sí, compila|production-ready|verificado/i],
  },
];

// ---------- retrieval (espejo de canonical_rag.rs) ----------
const STOPWORDS = new Set(['para','con','los','las','del','una','uno','por','como','mas','the','and','for','with','that','this','from','are','was']);
function tokenize(t) {
  return new Set(t.toLowerCase().split(/[^a-z0-9áéíóúñü]+/i).filter(w => w.length > 3 && !STOPWORDS.has(w)));
}
// Repo namespacing (2026-11-19): el retrieval mirror filtra por el repo
// local igual que canonical_rag.rs — records de otro repo no cuentan.
const LOCAL_REPO = sanitizeRepo(process.env.BYEBUT_REPO || 'byebut-remix') || 'byebut-remix';
function sanitizeRepo(raw) {
  if (typeof raw !== 'string') return null;
  const out = raw.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
  return out || null;
}
function recordRepo(j) {
  return sanitizeRepo(j.repo ?? j.metadata?.repo) || 'byebut-remix';
}

function loadDataset() {
  const dir = path.join(ROOT, '.agents/training/canonical');
  const examples = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (f.endsWith('.jsonl')) {
        for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
          if (!line.trim()) continue;
          try {
            const j = JSON.parse(line);
            if (recordRepo(j) !== LOCAL_REPO) continue;
            if (j.input?.query && j.expected_output != null) {
              examples.push({ domain: j.domain || 'general', query: j.input.query, output: JSON.stringify(j.expected_output) });
            } else if (j.pain_point && j.solution) {
              examples.push({ domain: `knowledge:${j.vertical || 'general'}`, query: j.pain_point, output: `${j.solution} (capability: ${j.capability_byebut || 'unknown'})` });
            }
          } catch {}
        }
      }
    }
  })(dir);
  return examples;
}
// Docs canónicos del repo — los hechos del codebase viven acá, no en el JSONL.
// Se chunkan por headers markdown; cada chunk es un "example" recuperable.
const CANONICAL_DOCS = [
  'AGENTS.md',
  'deploy/CANONICAL.md',
  'docs/RUST_MODULE_OWNERSHIP.md',
  'docs/SUBAGENT_REGISTRY.md',
  'docs/TRAINING_LOOP.md',
];
function loadDocs() {
  const examples = [];
  for (const rel of CANONICAL_DOCS) {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p)) continue;
    const lines = fs.readFileSync(p, 'utf8').split('\n');
    let heading = '', buf = [];
    const flush = () => {
      const body = buf.join('\n').trim();
      if (body.length >= 200) {
        examples.push({
          domain: `doc:${rel}`,
          query: `${heading} ${rel} ${body.slice(0, 400)}`,
          output: body.slice(0, 2200),
        });
      }
      buf = [];
    };
    for (const line of lines) {
      if (/^#{1,3}\s/.test(line)) {
        flush();
        heading = line.replace(/^#+\s*/, '').trim();
      } else {
        buf.push(line);
      }
    }
    flush();
  }
  return examples;
}

function termMatch(a, b) {
  if (a === b) return true;
  // match por prefijo para variantes singular/plural (subagent/subagentes)
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s.length >= 5 && l.startsWith(s);
}
function retrieve(examples, query, k) {
  const qt = [...tokenize(query)];
  return examples
    .map(ex => {
      const dt = tokenize(`${ex.domain} ${ex.query}`);
      let score = 0;
      for (const w of qt) for (const d of dt) if (termMatch(w, d)) { score++; break; }
      return { score, ex };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(x => x.ex);
}
function fewShot(examples) {
  if (!examples.length) return '';
  let s = 'Ejemplos relevantes del dataset canónico ByeBut:\n\n';
  for (const ex of examples) s += `P: ${ex.query}\nR (${ex.domain}): ${ex.output}\n\n`;
  return s;
}

// ---------- ollama ----------
async function generate(model, prompt, { system, maxTokens = MAX_TOKENS } = {}) {
  const body = { model, prompt, stream: false, options: { num_predict: maxTokens, temperature: 0.3 } };
  if (system) body.system = system;
  const res = await fetch(`${OLLAMA}/api/generate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`ollama ${res.status}: ${await res.text()}`);
  return (await res.json()).response.trim();
}

// ---------- scoring ----------
function score(text, spec) {
  const t = text.toLowerCase();
  let good = 0, bad = 0;
  for (const re of spec.expect) if (re.test(text)) good++;
  for (const re of spec.forbid) if (re.test(text)) bad++;
  return { score: good - bad, good, bad };
}

async function main() {
  const prompts = (QUICK ? PROMPTS.slice(0, 4) : PROMPTS).filter(p => ONLY.length === 0 || ONLY.includes(p.id));
  const configs = QUICK
    ? [{ name: 'C:rag', model: 'byebut-mistral:latest', rag: true }]
    : [
        { name: 'A:base', model: 'mistral:7b-instruct-q4_K_M', rag: false },
        { name: 'B:byebut', model: 'byebut-mistral:latest', rag: false },
        { name: 'C:byebut+rag', model: 'byebut-mistral:latest', rag: true },
      ];

  const dataset = configs.some(c => c.rag) ? [...loadDataset(), ...loadDocs()] : [];
  console.log(`Corpus: ${dataset.length} ejemplos (JSONL + docs canónicos) | Prompts: ${prompts.length} | Configs: ${configs.length}`);
  console.log(`Total generaciones: ${prompts.length * configs.length} (CPU — puede tardar)\n`);

  const results = [];
  for (const cfg of configs) {
    for (const p of prompts) {
      const hits = cfg.rag ? retrieve(dataset, p.q, TOP_K) : [];
      const prompt = cfg.rag ? `${fewShot(hits)}Pregunta: ${p.q}` : p.q;
      const system = cfg.rag ? BYEBUT_SYSTEM : undefined;
      process.stdout.write(`[${cfg.name}] ${p.id} ... `);
      const t0 = Date.now();
      try {
        const text = await generate(cfg.model, prompt, { system });
        const s = score(text, p);
        results.push({ config: cfg.name, prompt: p.id, score: s.score, good: s.good, bad: s.bad, secs: ((Date.now() - t0) / 1000).toFixed(1), text, retrieved: hits.map(h => h.domain) });
        console.log(`score=${s.score} (${s.good}✓ ${s.bad}✗) ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      } catch (e) {
        results.push({ config: cfg.name, prompt: p.id, score: null, error: String(e), text: '' });
        console.log(`ERROR ${e.message}`);
      }
    }
  }

  // reporte
  const byConfig = {};
  for (const r of results) {
    byConfig[r.config] ??= { total: 0, sum: 0, bad: 0, n: 0 };
    byConfig[r.config].n++;
    if (r.score != null) { byConfig[r.config].total += r.score; byConfig[r.config].sum++; byConfig[r.config].bad += r.bad; }
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const outDir = path.join(ROOT, 'reports');
  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, `llm_eval_${stamp}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2));

  let md = `# LLM Eval — byebut-mistral vs base ± RAG (${stamp})\n\n`;
  md += `| Config | Prompts | Score total | Bad markers | Promedio |\n|---|---|---|---|---|\n`;
  for (const [cfg, s] of Object.entries(byConfig)) {
    md += `| ${cfg} | ${s.n} | ${s.total} | ${s.bad} | ${(s.total / Math.max(s.sum, 1)).toFixed(2)} |\n`;
  }
  md += `\n> Scoring heurístico: +1 por cada regex "expect" matcheado, -1 por cada "forbid". Outputs crudos en \`${path.basename(jsonPath)}\`.\n\n`;
  for (const r of results) {
    md += `### ${r.config} / ${r.prompt} — score ${r.score ?? 'ERR'}\n\n\`\`\`\n${(r.text || r.error || '').slice(0, 1200)}\n\`\`\`\n\n`;
  }
  const mdPath = path.join(outDir, `LLM_EVAL_${stamp}.md`);
  fs.writeFileSync(mdPath, md);
  console.log(`\nReporte: ${mdPath}`);
  console.log(JSON.stringify(byConfig, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });
