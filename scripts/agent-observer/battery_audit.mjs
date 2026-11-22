#!/usr/bin/env node
// BATTERY AUDIT — auditoría de basura del corpus canónico RAG.
// Escanea .agents/training/canonical/self_generated/**/*.jsonl (mismo
// alcance que collect_jsonl de canonical_rag.rs) y reporta:
//
//   1. schema   — records que NO parsean a ninguno de los 3 schemas que
//                 canonical_rag indexa (son basura invisible para el RAG).
//   2. dups     — queries duplicadas exactas (normalizadas) y near-dups
//                 por firma de tokens (Jaccard implícito vía top-tokens).
//   3. grounding— records que declaran files en disco que NO existen
//                 (conocimiento stale = basura semántica).
//   4. coverage — records por archivo/dominio (quién engorda la battery).
//
// NO borra nada. --quarantine-dups MUEVE los perdedores de dup clusters a
// .agents/training/quarantine/battery_audit_{fecha}.jsonl (reversible).
//
// Uso:
//   node scripts/agent-observer/battery_audit.mjs                 # reporte
//   node scripts/agent-observer/battery_audit.mjs --json out.json
//   node scripts/agent-observer/battery_audit.mjs --quarantine-dups --apply
//
// Env: BATTERY_AUDIT_NEAR_DUP=0 desactiva near-dup; BATTERY_AUDIT_TOP=40.

import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, appendFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SELF_GEN = join(ROOT, '.agents', 'training', 'canonical', 'self_generated');
const OUT_DEFAULT = join(ROOT, '.agents', 'data', 'battery_audit_latest.json');
const QUARANTINE_DIR = join(ROOT, '.agents', 'training', 'quarantine');

const jsonIdx = process.argv.indexOf('--json');
const OUT_FILE = jsonIdx >= 0 ? process.argv[jsonIdx + 1] : OUT_DEFAULT;
const Q_DUPS = process.argv.includes('--quarantine-dups');
const APPLY = process.argv.includes('--apply');
const NEAR_DUP = !process.argv.includes('--no-near-dup') &&
  (process.env.BATTERY_AUDIT_NEAR_DUP || '1') !== '0';
const TOP = parseInt(process.env.BATTERY_AUDIT_TOP || '40', 10);

// ── schemas que canonical_rag indexa ──────────────────────────────────
function schemaOf(v) {
  if (v?.input?.query && v?.expected_output != null) return 'sft';
  if (v?.pain_point && v?.solution) return 'knowledge';
  if (v?.prompt && v?.response) return 'legacy_qa';
  return null;
}
function queryOf(v) {
  return String(v?.input?.query ?? v?.prompt ?? '').trim();
}
function domainOf(v) {
  return String(v?.domain || 'general');
}
function dedupOf(v) {
  return v?.metadata?.dedup_key || v?.task_id || null;
}
// Repo namespacing (misma regla que canonical_rag): records de OTRO repo
// comparten archivo pero NO son dup para este deployment.
function repoOf(v) {
  return String(v?.repo || v?.metadata?.repo || 'byebut-remix');
}

// ── tokenización simple (sin stopwords exhaustivas — firma basta) ─────
const STOP = new Set(('a,al,algo,como,con,contra,cual,cuando,de,del,desde,el,ella,ellos,en,entre,era,es,esa,ese,eso,esta,este,esto,hay,la,las,lo,los,mas,me,mi,mucho,muy,no,o,para,pero,por,que,se,si,su,sus,te,tu,un,una,uno,y,ya,the,and,for,with,from,this,that,how,what,when,where,which,who,why,are,is,was,were,be,been,do,does,did,not,no,but,all,any,can,will,would,should,could,may,might,must,shall,of,in,on,at,to,by,as,an,or,it,its,be,or').split(','));
function tokens(s) {
  return new Set(
    s.toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 3 && !STOP.has(t)),
  );
}
// Firma near-dup: top-6 tokens más "raros" (más largos primero — proxy de
// especificidad). Dos queries con la misma firma son candidatas a dup.
function signature(s) {
  return [...tokens(s)].sort((a, b) => b.length - a.length).slice(0, 6).sort().join('|');
}

// Extrae paths de archivo declarados en el record (files[] o strings que
// parecen paths del repo). Solo chequea existencia — no valida contenido.
function declaredFiles(v) {
  const out = new Set();
  const eo = v?.expected_output;
  if (Array.isArray(eo?.files)) eo.files.forEach((f) => out.add(String(f)));
  const inp = v?.input?.context?.files;
  if (Array.isArray(inp)) inp.forEach((f) => out.add(String(f)));
  // paths inline en summary (heurística: contienen / y extensión conocida)
  const text = typeof eo === 'string' ? eo : JSON.stringify(eo ?? '');
  for (const m of text.matchAll(/[\w./\\-]+\.(?:rs|ts|tsx|js|mjs|json|md|toml|py|css|html)\b/g)) {
    const p = m[0].replace(/\\/g, '/');
    if (p.length > 8 && p.length < 200) out.add(p);
  }
  return [...out].slice(0, 20);
}

function* walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.name.endsWith('.jsonl')) yield p;
  }
}

// ── scan ──────────────────────────────────────────────────────────────
const records = []; // {file,lineNo,v,schema,query,domain,id}
let malformed = 0;
let totalLines = 0;
const byFile = new Map();
const byDomain = new Map();
const bySchema = new Map();

for (const path of walk(SELF_GEN)) {
  const rel = relative(ROOT, path);
  const lines = readFileSync(path, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    totalLines++;
    let v;
    try { v = JSON.parse(t); } catch { malformed++; continue; }
    const schema = schemaOf(v);
    const q = queryOf(v);
    const rec = {
      file: rel, lineNo: i + 1, v, schema,
      query: q, domain: domainOf(v), id: dedupOf(v), repo: repoOf(v),
      line: t,
    };
    records.push(rec);
    byFile.set(rel, (byFile.get(rel) || 0) + 1);
    byDomain.set(rec.domain, (byDomain.get(rec.domain) || 0) + 1);
    bySchema.set(schema || 'ORPHAN', (bySchema.get(schema || 'ORPHAN') || 0) + 1);
  }
}

// ── dups ──────────────────────────────────────────────────────────────
const normQ = (q) => q.toLowerCase().replace(/\s+/g, ' ').trim();
const exactGroups = new Map();
const sigGroups = new Map();
for (const r of records) {
  if (!r.query || r.query.length < 15) continue;
  // dup = misma query normalizada + mismo repo (namespacing canonical_rag)
  const nq = `${r.repo}::${normQ(r.query)}`;
  if (!exactGroups.has(nq)) exactGroups.set(nq, []);
  exactGroups.get(nq).push(r);
  if (NEAR_DUP) {
    const sig = `${r.repo}|${signature(r.query)}`;
    if (sig) {
      if (!sigGroups.has(sig)) sigGroups.set(sig, []);
      sigGroups.get(sig).push(r);
    }
  }
}
const exactDups = [...exactGroups.values()].filter((g) => g.length > 1);
// near-dups: grupos por firma con >1 miembro y queries no idénticas
const nearDups = NEAR_DUP
  ? [...sigGroups.values()].filter((g) => {
      if (g.length < 2) return false;
      const uniq = new Set(g.map((r) => normQ(r.query)));
      return uniq.size > 1 || g.length > 2;
    })
  : [];
// Solo los perdedores de dups EXACTOS van a cuarentena — los near-dups
// pueden ser preguntas legítimamente parecidas (falso positivo caro).
const exactLosers = new Set();
for (const g of exactDups) {
  const sorted = [...g].sort((a, b) =>
    (b.v?.confidence ?? 0) - (a.v?.confidence ?? 0) ||
    a.file.localeCompare(b.file) || a.lineNo - b.lineNo);
  for (const r of sorted.slice(1)) exactLosers.add(r);
}
const dupRecords = exactLosers;

// ── grounding ─────────────────────────────────────────────────────────
// Normalización de paths Windows-mangled: "Remix////a//b" → "a/b",
// strip prefix de repo, collapse slashes. Solo se reporta missing si el
// path normalizado tiene pinta repo-rooted (dir top-level conocido o
// extensión con directorio) — "src/main.rs" ambiguo NO cuenta.
const TOP_DIRS = /^(rust-[\w-]+|landing-next|server|packages|docs|\.agents|scripts|deploy|pitch|supabase|godot-addon|unity-plugin|crates)\//;
function normalizeDeclaredPath(f) {
  let p = f.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  p = p.replace(/^\.?\//, '');
  p = p.replace(/^(byebut[ -]?remix|remix)\//i, '');
  return p;
}
function isMissing(f) {
  const p = normalizeDeclaredPath(f);
  if (p.includes('..')) return false; // escapes — no auditar
  const abs = join(ROOT, p);
  if (existsSync(abs)) return false;
  // repo-rooted claro → missing real; ambiguo → no contar
  if (TOP_DIRS.test(p) || p.startsWith('.agents/') || p.startsWith('docs/')) return true;
  if (/^[\w.-]+\/[\w./-]+\.(rs|ts|tsx|js|mjs|json|md|toml|py|css|html)$/.test(p) && p.split('/').length >= 2) {
    // tiene directorio pero no matchea top-dir → puede ser válido en subcrate
    return false;
  }
  return false;
}

let groundedChecked = 0;
let groundedBad = 0;
const badFiles = new Map(); // missing path → count
for (const r of records) {
  const files = declaredFiles(r.v);
  if (!files.length) continue;
  groundedChecked++;
  let anyMissing = false;
  for (const f of files) {
    if (isMissing(f)) {
      anyMissing = true;
      const shown = normalizeDeclaredPath(f);
      badFiles.set(shown, (badFiles.get(shown) || 0) + 1);
    }
  }
  if (anyMissing) groundedBad++;
}

// ── reporte ───────────────────────────────────────────────────────────
const orphans = records.filter((r) => !r.schema);
const topFiles = [...byFile.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP);
const topDomains = [...byDomain.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP);
const report = {
  generated_at: new Date().toISOString(),
  totals: {
    lines: totalLines, parsed: records.length, malformed,
    schemas: Object.fromEntries(bySchema),
    dup_exact_groups: exactDups.length,
    dup_exact_records_losers: exactDups.reduce((s, g) => s + g.length - 1, 0),
    dup_near_groups: nearDups.length,
    dup_total_losers: dupRecords.size,
    grounding_checked: groundedChecked,
    grounding_with_missing: groundedBad,
  },
  top_files: topFiles.map(([f, n]) => ({ file: f, records: n })),
  top_domains: topDomains.map(([d, n]) => ({ domain: d, records: n })),
  top_missing_files: [...badFiles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)
    .map(([f, n]) => ({ path: f, refs: n })),
  sample_orphans: orphans.slice(0, 10).map((r) => ({ file: r.file, line: r.lineNo, head: r.line.slice(0, 160) })),
};

// ── quarantine dups ───────────────────────────────────────────────────
let quarantined = 0;
if (Q_DUPS && dupRecords.size) {
  // agrupar perdedores por archivo para rewrite único por archivo
  const byPath = new Map();
  for (const r of dupRecords) {
    const key = join(ROOT, r.file);
    if (!byPath.has(key)) byPath.set(key, { recs: new Set(), meta: new Map() });
    byPath.get(key).recs.add(r.lineNo);
    byPath.get(key).meta.set(r.lineNo, r.line);
  }
  const qlines = [];
  for (const [path, { recs, meta }] of byPath) {
    const lines = readFileSync(path, 'utf8').split('\n');
    const kept = [];
    for (let i = 0; i < lines.length; i++) {
      if (recs.has(i + 1)) {
        qlines.push(JSON.stringify({
          pruned_at: new Date().toISOString(),
          reason: 'battery_audit_duplicate',
          record: meta.get(i + 1),
        }));
        quarantined++;
      } else kept.push(lines[i]);
    }
    if (APPLY) writeFileSync(path, kept.join('\n'));
  }
  if (APPLY && qlines.length) {
    mkdirSync(QUARANTINE_DIR, { recursive: true });
    appendFileSync(join(QUARANTINE_DIR, `battery_audit_dups_${new Date().toISOString().slice(0, 10)}.jsonl`), qlines.join('\n') + '\n');
  }
  report.quarantine = { mode: APPLY ? 'apply' : 'dry-run', records: quarantined };
}

mkdirSync(dirname(OUT_FILE), { recursive: true });
writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));

console.log(`battery_audit — ${report.totals.parsed} records (${report.totals.malformed} malformed)`);
console.log(`schemas: ${JSON.stringify(report.totals.schemas)}`);
console.log(`dups: ${report.totals.dup_exact_groups} grupos exactos (${report.totals.dup_exact_records_losers} perdedores)` +
  (NEAR_DUP ? ` + ${report.totals.dup_near_groups} near-dup → ${report.totals.dup_total_losers} totales` : ''));
console.log(`grounding: ${report.totals.grounding_checked} records con files, ${report.totals.grounding_with_missing} citan archivos inexistentes`);
console.log(`\nTOP archivos:`);
for (const f of report.top_files.slice(0, 10)) console.log(`  ${String(f.records).padStart(6)}  ${f.file}`);
if (report.top_missing_files.length) {
  console.log('\nTOP archivos citados que NO existen:');
  for (const m of report.top_missing_files.slice(0, 8)) console.log(`  ${String(m.refs).padStart(4)} refs  ${m.path}`);
}
if (Q_DUPS) console.log(`\nQUARANTINE-DUPS (${APPLY ? 'apply' : 'dry-run'}): ${quarantined} records`);
