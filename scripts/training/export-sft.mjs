#!/usr/bin/env node
/**
 * export-sft.mjs — Export SFT curado de la battery canónica → chatml.
 *
 * Reglas de curado ("extraordinario" = solo lo verificado):
 *  - Solo .agents/training/canonical/** (NUNCA battery_inbox — staging).
 *  - Excluye selfplay/fallback/simulated (veneno del learning loop).
 *  - confidence >= MIN_CONF (default 0.5) cuando el record la declara.
 *  - prompt y respuesta no vacíos, con caps de largo.
 *  - Dedup por hash normalizado de prompt+response.
 *  - Balanceo: cap por dominio (default 25% del total) para no sesgar.
 *  - Redacción: secrets/tokens/emails/paths absolutos de máquina.
 *  - Salida: JSONL chatml {messages:[system,user,assistant]} + reporte.
 *
 * Uso: node scripts/training/export-sft.mjs [--out ruta] [--min-conf 0.5]
 *      [--max-per-domain 0.25] [--dry-run]
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CANON = join(ROOT, '.agents', 'training', 'canonical');
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const OUT = flag('out', join(ROOT, '.agents', 'training', 'sft', 'byebut_sft_v1.jsonl'));
const MIN_CONF = parseFloat(flag('min-conf', '0.5'));
const MAX_PER_DOMAIN_FRAC = parseFloat(flag('max-per-domain', '0.25'));
const DRY = args.includes('--dry-run');

// ── exclusiones ─────────────────────────────────────────────────────
const EXCLUDE_FILE = /battery_inbox|session-summary|session-verification|ops_failures/;
const EXCLUDE_DOMAIN = /selfplay|fallback|simulated|mock|prediction:feedback/i;
const EXCLUDE_SOURCE = /selfplay|fallback|mock|simulated/i;

// ── redacción ───────────────────────────────────────────────────────
const REDACT = [
  [/[A-Za-z0-9_\-]{20,}\.[A-Za-z0-9_\-]{20,}\.[A-Za-z0-9_\-]{20,}/g, '[jwt-redacted]'],
  [/\b(?:sk|pk|api|key|token|secret|bearer)[-_ ]?[A-Za-z0-9]{16,}\b/gi, '[secret-redacted]'],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email]'],
  [/C:\\Users\\[^\\"'\s]+/g, '[REPO]'],
  [/\/home\/[a-z0-9_-]+\//gi, '[HOME]/'],
  [/\b\d{3}-\d{2}-\d{4}\b/g, '[ssn-redacted]'],
];
function redact(s) {
  let out = s;
  for (const [re, rep] of REDACT) out = out.replace(re, rep);
  return out;
}

// ── normalización de records → {prompt, answer, domain} ─────────────
function extractPrompt(j) {
  if (j.prompt && typeof j.prompt === 'string') return j.prompt;
  if (j.input?.query && typeof j.input.query === 'string') return j.input.query;
  if (j.input && typeof j.input === 'string') return j.input;
  return null;
}
function extractAnswer(j) {
  const eo = j.expected_output;
  if (eo && typeof eo === 'string' && eo.trim()) return eo;
  if (eo && typeof eo === 'object') {
    // SFT shape: {summary, files, verification, ...} o el objeto crudo útil
    const parts = [];
    if (eo.summary) parts.push(String(eo.summary));
    else if (eo.synthesis) parts.push(String(eo.synthesis));
    else if (eo.result) parts.push(typeof eo.result === 'string' ? eo.result : JSON.stringify(eo.result).slice(0, 4000));
    if (eo.files) parts.push(`Archivos: ${Array.isArray(eo.files) ? eo.files.join(', ') : eo.files}`);
    if (eo.verification) parts.push(`Verificación: ${eo.verification}`);
    if (parts.length) return parts.join('\n\n');
    // objeto sin campos conocidos pero con contenido sustancial
    const s = JSON.stringify(eo);
    if (s.length > 80 && s.length < 6000) return s;
    return null;
  }
  if (j.response && typeof j.response === 'string' && j.response.trim()) return j.response;
  return null;
}
function domainOf(j, file) {
  return (j.domain || j.metadata?.domain || file.replace(/\.jsonl$/, '') || 'general').toLowerCase();
}
function isPoisoned(j) {
  const blob = JSON.stringify({ d: j.domain, s: j.source, m: j.metadata?.source, a: j.source_agent, dm: j.domain });
  return EXCLUDE_DOMAIN.test(j.domain || '') || EXCLUDE_DOMAIN.test(j.metadata?.source || '') ||
         EXCLUDE_SOURCE.test(j.source || '') || EXCLUDE_SOURCE.test(j.source_agent || '') ||
         EXCLUDE_DOMAIN.test(blob);
}

// ── walk canonical ──────────────────────────────────────────────────
function* walk(dir) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (e.endsWith('.jsonl')) yield p;
  }
}

const SYSTEM = 'Sos el núcleo de conocimiento del ecosistema ByeBut: un swarm de agentes, sidecars Rust, prediction engine, battery RAG y plataforma multi-vertical (familias, escuelas, empresas, healthcare, gobierno, retail, casino, video studio, web3, ESG). Respondé con precisión técnica, en español rioplatense, citando paths y contratos reales del repo cuando aplica.';

const stats = { files: 0, read: 0, bad_json: 0, excluded_file: 0, poisoned: 0, low_conf: 0, empty: 0, too_long: 0, dup: 0, kept: 0 };
const seen = new Set();
const byDomain = new Map();
const records = [];

for (const file of walk(CANON)) {
  const rel = relative(CANON, file);
  if (EXCLUDE_FILE.test(rel)) { stats.excluded_file++; continue; }
  stats.files++;
  const lines = readFileSync(file, 'utf8').split('\n');
  for (const line of lines) {
    if (!line.trim()) continue;
    stats.read++;
    let j;
    try { j = JSON.parse(line); } catch { stats.bad_json++; continue; }
    if (isPoisoned(j)) { stats.poisoned++; continue; }
    const conf = j.confidence ?? j.metadata?.confidence ?? 0.6;
    if (typeof conf === 'number' && conf < MIN_CONF) { stats.low_conf++; continue; }
    const prompt = extractPrompt(j);
    const answer = extractAnswer(j);
    if (!prompt || !answer) { stats.empty++; continue; }
    const p = redact(prompt.trim());
    const a = redact(answer.trim());
    if (p.length < 15 || a.length < 30) { stats.empty++; continue; }
    if (p.length > 6000 || a.length > 12000) { stats.too_long++; continue; }
    const h = createHash('sha1').update(p.slice(0, 300) + '|' + a.slice(0, 300)).digest('hex');
    if (seen.has(h)) { stats.dup++; continue; }
    seen.add(h);
    const domain = domainOf(j, rel);
    records.push({ prompt: p, answer: a, domain, file: rel });
    byDomain.set(domain, (byDomain.get(domain) || 0) + 1);
  }
}

// balanceo por dominio
const total = records.length;
const cap = Math.max(50, Math.floor(total * MAX_PER_DOMAIN_FRAC));
const perDomain = new Map();
const balanced = [];
let domainCapped = 0;
for (const r of records) {
  const n = perDomain.get(r.domain) || 0;
  if (n >= cap) { domainCapped++; continue; }
  perDomain.set(r.domain, n + 1);
  balanced.push(r);
}

// reporte
const domSorted = [...byDomain.entries()].sort((a, b) => b[1] - a[1]);
console.log('=== SFT export ===');
console.log(`files: ${stats.files} (excluidos ${stats.excluded_file}) | leídos: ${stats.read}`);
console.log(`rechazados: poisoned=${stats.poisoned} low_conf=${stats.low_conf} empty=${stats.empty} long=${stats.too_long} dup=${stats.dup} bad_json=${stats.bad_json}`);
console.log(`kept pre-balance: ${total} | domain-capped: ${domainCapped} | FINAL: ${balanced.length}`);
console.log('top dominios:', domSorted.slice(0, 12).map(([d, n]) => `${d}:${n}`).join('  '));

if (!DRY) {
  mkdirSync(dirname(OUT), { recursive: true });
  const fd = [];
  for (const r of balanced) {
    fd.push(JSON.stringify({
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: r.prompt },
        { role: 'assistant', content: r.answer },
      ],
      domain: r.domain,
      source_file: r.file,
    }));
  }
  writeFileSync(OUT, fd.join('\n') + '\n');
  const manifest = {
    generated_at: new Date().toISOString(),
    records: balanced.length,
    source: 'battery canonical curated',
    filters: { min_conf: MIN_CONF, max_per_domain_frac: MAX_PER_DOMAIN_FRAC, exclude_files: 'battery_inbox|session-summary|session-verification|ops_failures', exclude: 'selfplay|fallback|simulated|mock' },
    stats,
    top_domains: domSorted.slice(0, 30),
  };
  writeFileSync(join(dirname(OUT), 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\n→ ${OUT} (${balanced.length} records)`);
  console.log(`→ ${join(dirname(OUT), 'manifest.json')}`);
}
