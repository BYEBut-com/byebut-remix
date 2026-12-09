#!/usr/bin/env node
/**
 * Detector de strings visibles en inglés dentro de la UI (landing-next).
 * Heurística: extrae literales de string y texto JSX que contengan >=2
 * palabras del diccionario inglés de UI. NO es perfecto — es un inventario
 * para priorizar la purga (meta: 0 strings visibles en inglés).
 *
 * Uso: node scripts/audit-english-strings.mjs [--json] [--min N]
 * Salida: docs/audits/english-strings-<fecha>.md + resumen en stdout.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'landing-next', 'src');
const OUT_DIR = path.join(ROOT, 'docs', 'audits');

// Palabras inglesas típicas de UI que NO deberían aparecer en texto visible.
// Se evalúa por palabra completa; una sola palabra puede ser nombre propio
// o falso positivo — por eso exigimos >=2 coincidencias por string.
const EN_WORDS = new Set((
  'the and or of to in for on with your you our we is are was were be been ' +
  'this that these those it its as at by from into over under between per ' +
  'get start starts started start now today free trial try buy purchase pay ' +
  'price prices pricing plan plans monthly annually annual year years month ' +
  'save saved savings discount offer limited new best most all any some not ' +
  'yes ok cancel continue next back done submit send receive download upload ' +
  'settings setting profile account security privacy terms help support contact ' +
  'dashboard panel home overview analytics report reports reporting insights ' +
  'energy saving savings carbon emission emissions footprint compliance esg ' +
  'school schools classroom teacher student students family families ' +
  'enterprise corporate business company companies organization team teams ' +
  'seats seat users user members member children child kids parent parents ' +
  'device devices screen screens tv television display displays fleet ' +
  'casino game games gaming slot slots bet bets betting play playing ' +
  'wallet balance transaction transactions history recent activity ' +
  'marketplace store shop products product catalog catalogue items item ' +
  'search filter sort view edit delete add create new open close ' +
  'loading loaded please wait error errors failed failure success ' +
  'warning warnings alert alerts notification notifications message messages ' +
  'learn more about get started sign login logout register signup ' +
  'upgrade downgrade choose select pick enable disable active inactive ' +
  'online offline status health healthy system systems server servers ' +
  'api key keys token tokens access public private share shared ' +
  'data datos no— ' + // 'data' es ambiguo pero frecuente en UI en inglés
  'break breaks breaktime schedule schedules routine routines habit habits ' +
  'focus concentration sleep bedtime wake alarm limit limits control controls ' +
  'content video videos image images photo photos media studio ' +
  'marketing campaign campaigns ads advertising audience reach engagement ' +
  'sales revenue income profit costs cost budget finance financial ' +
  'real estate property properties listing listings agent agents ' +
  'healthcare health medical doctor patient patients clinic hospital ' +
  'government public sector municipal city cities national ' +
  'retail store stores shop commerce merchant merchants ' +
  'logistics shipping delivery deliveries warehouse warehouses ' +
  'manufacturing factory production line lines quality ' +
  'sports team coach player players match matches league ' +
  'hotel hospitality room rooms guest guests booking bookings reservation ' +
  'legal contract contracts document documents signature signatures ' +
  'identity verification verified verify kyc passport ' +
  'nonprofit ngo charity donation donations volunteer ' +
  'agriculture farm farms crop crops field fields harvest livestock ' +
  'energy electricity power grid solar renewable consumption ' +
  'prediction predictions forecast forecasts accuracy model models ai ' +
  'swarm agent agents autonomous bot bots automation ' +
  'blockchain chain wallet crypto token nft nft marketplace web3 ' +
  'office workspace workspaces employee employees staff hr payroll ' +
  'service services support helpdesk ticket tickets incident incidents ' +
  'referral referrals invite invites invitation invitations ' +
  'pricing intelligence competitor competitors benchmark benchmarks ' +
  'knowledge base faq glossary tutorial tutorials guide guides ' +
  'roadmap changelog release releases version versions update updates ' +
  'feature features capability capabilities module modules tool tools ' +
  'integration integrations connect connected connection connections ' +
  'export import download uploads backup restore sync synchronize ' +
  'customize customize theme themes dark light mode modes ' +
  'language languages spanish english portuguese locale locales ' +
'').split(/\s+/).filter(Boolean));

// Strings que parecen código, no texto visible — se filtran después.
const CODEISH = /^(https?:|\/|\.|#|@|import |export |function |const |let |var |return |=>|<[a-z])/i;
const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', 'build', '_attic', '__tests__', 'e2e']);
const EXT = new Set(['.tsx', '.ts', '.jsx', '.js']);

const args = process.argv.slice(2);
const AS_JSON = args.includes('--json');
const minIdx = args.indexOf('--min');
const MIN_HITS = minIdx >= 0 ? Number(args[minIdx + 1]) : 2;

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) yield* walk(path.join(dir, e.name));
    } else if (EXT.has(path.extname(e.name))) {
      yield path.join(dir, e.name);
    }
  }
}

// Extrae candidatos: texto JSX (>texto<) y literales '...' "..." `...`.
function extractCandidates(src) {
  const out = [];
  // JSX text: >algo con letras<
  for (const m of src.matchAll(/>([^<>{}\n]*[A-Za-zÀ-ÿ][^<>{}\n]*)</g)) {
    const t = m[1].trim();
    if (t.length >= 4) out.push({ kind: 'jsx-text', text: t });
  }
  // Literales de string simples/dobles (no template multilinea)
  for (const m of src.matchAll(/'([^'\\\n]{4,200})'|"([^"\\\n]{4,200})"/g)) {
    const t = (m[1] ?? m[2] ?? '').trim();
    if (t.length >= 4) out.push({ kind: 'string', text: t });
  }
  return out;
}

function scoreEnglish(text) {
  const words = text.toLowerCase().match(/[a-zà-ÿ']{3,}/g) ?? [];
  let hits = 0;
  const matched = new Set();
  for (const w of words) {
    const base = w.replace(/'s$|s$/, '');
    if (EN_WORDS.has(w) || EN_WORDS.has(base)) {
      hits++;
      matched.add(w);
    }
  }
  return { hits, matched: [...matched].slice(0, 6) };
}

const results = [];
for (const file of walk(SRC)) {
  const src = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const fileHits = [];
  for (const c of extractCandidates(src)) {
    if (CODEISH.test(c.text)) continue;
    // Saltar strings que son claramente código/clases CSS/paths
    if (/^[a-z0-9_\-./:[\]{}()$]+$/i.test(c.text) && !/\s/.test(c.text)) continue;
    const { hits, matched } = scoreEnglish(c.text);
    if (hits >= MIN_HITS) {
      fileHits.push({ kind: c.kind, hits, matched, text: c.text.slice(0, 160) });
    }
  }
  if (fileHits.length) {
    results.push({
      file: rel,
      count: fileHits.length,
      totalHits: fileHits.reduce((a, h) => a + h.hits, 0),
      samples: fileHits.slice(0, 8),
    });
  }
}

results.sort((a, b) => b.count - a.count);
const totalStrings = results.reduce((a, r) => a + r.count, 0);
const totalFiles = results.length;

if (AS_JSON) {
  console.log(JSON.stringify({ totalFiles, totalStrings, results }, null, 2));
  process.exit(0);
}

const date = new Date().toISOString().slice(0, 10);
const outPath = path.join(OUT_DIR, `english-strings-${date}.md`);
fs.mkdirSync(OUT_DIR, { recursive: true });

const md = [];
md.push(`# Inventario de strings en inglés visibles — landing-next`);
md.push(``);
md.push(`> Generado ${new Date().toISOString()} por \`scripts/audit-english-strings.mjs\`.`);
md.push(`> Heurística: >=${MIN_HITS} palabras del diccionario inglés por string.`);
md.push(`> **NO es exacto** — hay falsos positivos (nombres propios, siglas,`);
md.push(`> términos técnicos). Sirve para priorizar la purga; la meta es 0`);
md.push(`> strings visibles en inglés. Regla: \`.agents/rules/espanol-unico.md\`.`);
md.push(``);
md.push(`## Resumen`);
md.push(``);
md.push(`- Archivos con strings sospechosos: **${totalFiles}**`);
md.push(`- Strings sospechosos: **${totalStrings}**`);
md.push(``);
md.push(`## Por archivo (ordenado por cantidad)`);
md.push(``);
md.push(`| # | Archivo | Strings | Hits |`);
md.push(`|---|---------|---------|------|`);
results.forEach((r, i) => {
  md.push(`| ${i + 1} | \`${r.file}\` | ${r.count} | ${r.totalHits} |`);
});
md.push(``);
md.push(`## Muestras por archivo`);
md.push(``);
for (const r of results) {
  md.push(`### \`${r.file}\` (${r.count} strings)`);
  md.push(``);
  for (const s of r.samples) {
    md.push(`- \`${s.matched.join(', ')}\` → "${s.text.replace(/\|/g, '\\|')}"`);
  }
  md.push(``);
}
fs.writeFileSync(outPath, md.join('\n'), 'utf8');

console.log(`Archivos con strings sospechosos: ${totalFiles}`);
console.log(`Strings sospechosos: ${totalStrings}`);
console.log(`Reporte: ${path.relative(ROOT, outPath)}`);
console.log('');
console.log('Top 15 archivos:');
for (const r of results.slice(0, 15)) {
  console.log(`  ${String(r.count).padStart(4)}  ${r.file}`);
}
