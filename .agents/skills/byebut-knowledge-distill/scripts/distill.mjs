#!/usr/bin/env node
/**
 * distill.mjs — destila conocimiento reusable a la battery canónica RAG.
 *
 * Uso:
 *   node distill.mjs --domain "gamedev:x" --query "pregunta agente" \
 *     --summary "conocimiento autocontenido" [--files a,b] [--verify "cmd"] \
 *     [--confidence 0.9] [--strict] [--dry-run]
 *
 * --strict = gate verify→learn→distill: exige --verify + --files existentes
 * en disco; rechaza el record si falta evidencia.
 *
 * Elegí archivo+shape por dominio (ver SKILL.md tabla) o forzá con
 * --file/--shape. NUNCA escribe JSON inválido: parsea args y aborta limpio.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const BATTERY = join(ROOT, '.agents', 'training', 'canonical', 'self_generated');

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    args[k] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
      ? process.argv[++i]
      : true;
  }
}

const domain = String(args.domain ?? '').trim();
const query = String(args.query ?? args.prompt ?? '').trim();
const summary = String(args.summary ?? args.response ?? '').trim();
if (!domain || !query || !summary) {
  console.error('Faltan --domain, --query y --summary (obligatorios).');
  process.exit(1);
}

const confidence = Math.min(1, Math.max(0, Number(args.confidence ?? 0.85) || 0.85));
const files = String(args.files ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const verification = String(args.verify ?? '').trim();

// Gate verify→learn→distill (innovation #2): --strict exige evidencia real —
// --verify descriptivo + --files que EXISTAN en disco. Sin strict, solo avisa.
if (args.strict) {
  const missing = [];
  if (!verification) missing.push('--verify');
  if (!files.length) missing.push('--files');
  if (missing.length) {
    console.error(
      `--strict rechazado: falta ${missing.join(', ')}. El gate exige verificación y archivos en disco.`
    );
    process.exit(1);
  }
  const notOnDisk = files.filter((f) => !existsSync(isAbsolute(f) ? f : resolve(ROOT, f)));
  if (notOnDisk.length) {
    console.error(`--strict rechazado: archivos inexistentes en disco: ${notOnDisk.join(', ')}`);
    process.exit(1);
  }
} else if (!verification) {
  console.error(
    '[warn] sin --verify: el record entra a la battery sin evidencia de verificación. Usá --strict para exigirla.'
  );
}

// Gate predictivo opcional (:8087 /api/v1/predictions/distill/score): score de
// destilación por dominio+evidencia. 'skip' aborta sin escribir, 'review' avisa
// y sigue, endpoint caído → fail-open (el score es advisory, no veto).
// Desactivable con --no-distill-score.
if (!args['no-distill-score']) {
  try {
    const base = (process.env.BYEBUT_PREDICTION_URL || 'http://127.0.0.1:8087').replace(/\/+$/, '');
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.SIDECAR_API_KEY) headers['X-Sidecar-Key'] = process.env.SIDECAR_API_KEY;
    const r = await fetch(`${base}/api/v1/predictions/distill/score`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ domain, query, summary, files, verification, confidence }),
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      const s = await r.json();
      if (s.decision === 'skip') {
        console.error(`distill/score=skip (score=${s.score}) — record NO escrito`);
        process.exit(1);
      }
      if (s.decision === 'review') {
        console.error(`[warn] distill/score=review (score=${s.score}) — escribiendo igual`);
      } else {
        console.error(`[distill/score=${s.decision}] ${s.score}`);
      }
    }
  } catch {
    /* fail-open: predictor caído no bloquea la destilación */
  }
}

const type = String(args.type ?? 'knowledge_distill').trim();
const source = String(args.source ?? 'agent:knowledge-distill').trim();
const now = new Date().toISOString();
const today = now.slice(0, 10);

// Provenance (alloy 4e/5b): el reader canónico (canonical_rag.rs)
// levanta metadata.provenance {origin, hops[]} o metadata.lineage[].
// Cada record destilado declara su linaje: origen = --source, hops =
// transforms reales aplicados (distill, verify, grounded_in files).
const provenance = {
  origin: source,
  hops: [
    { step: 'knowledge_distill', detail: domain, at: now },
    ...(verification
      ? [{ step: 'verified', detail: verification.slice(0, 200), at: now }]
      : []),
    ...(files.length
      ? [{ step: 'grounded_in', detail: files.slice(0, 10).join(', '), at: now }]
      : []),
  ],
};

function targetFor(d) {
  if (d.startsWith('gamedev:')) return { file: 'game_dev_learning.jsonl', shape: 'sft' };
  if (/^(frontend|ui|ux|architecture)/i.test(d)) return { file: 'frontend_learnings.jsonl', shape: 'qa' };
  if (/^(research|market|knowledge|factcheck)/i.test(d)) return { file: 'research_learnings.jsonl', shape: 'qa' };
  return { file: 'session_learnings.jsonl', shape: 'session' };
}

const t = targetFor(domain);
const file = String(args.file ?? t.file);
const shape = String(args.shape ?? t.shape);
const out = join(BATTERY, file);

let record;
if (shape === 'sft') {
  record = {
    confidence,
    domain,
    expected_output: {
      summary,
      ...(files.length ? { files } : {}),
      ...(verification ? { verification } : {}),
    },
    input: { query },
    metadata: {
      dedup_key: `distill_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      learned_at: now,
      recorded_at: now,
      type,
      source,
      provenance,
    },
    source,
    task_id: `distill_${Date.now()}`,
  };
} else if (shape === 'qa') {
  const response =
    summary +
    (files.length ? `\n\nArchivos: ${files.join(', ')}` : '') +
    (verification ? `\nVerificación: ${verification}` : '');
  record = {
    prompt: query,
    response,
    domain,
    confidence,
    source: 'verified',
    metadata: {
      type,
      date: today,
      distilled_by: 'knowledge-distill',
      provenance,
    },
  };
} else {
  record = {
    task_id: `distill_${Date.now()}`,
    domain,
    input: {
      query,
      context: { source: 'knowledge_distill', ...(files.length ? { files } : {}) },
    },
    expected_output: summary + (verification ? ` Verificado: ${verification}` : ''),
    confidence,
    source,
    metadata: { type, distilled_by: 'knowledge-distill', provenance },
  };
}

const line = JSON.stringify(record);
JSON.parse(line); // sanity

if (args['dry-run']) {
  console.log(`[dry-run] → ${file} (${shape})`);
  console.log(line.slice(0, 400) + (line.length > 400 ? '…' : ''));
  process.exit(0);
}
if (!existsSync(out)) {
  console.error(`No existe ${out} — revisar nombre de archivo.`);
  process.exit(1);
}
// JSONL safety: si el archivo no termina en newline el record se pegaría a la
// última línea y rompería el parseo (bug observado 2026-12-30 en
// frontend_learnings.jsonl).
try {
  const prev = readFileSync(out);
  if (prev.length > 0 && prev[prev.length - 1] !== 10) appendFileSync(out, '\n');
} catch {
  /* archivo ilegible: appendFileSync fallará con error explícito */
}
appendFileSync(out, line + '\n');
console.log(`OK → ${file} (${shape}) — 1 record, domain=${domain}`);
