#!/usr/bin/env node
/**
 * gen-external-sources.mjs — regenera .harness/external-sources.json
 * desde docs/EXTERNAL_SIGNALS_SOURCES.md (fuente de verdad del catálogo).
 *
 * El doc tiene 12 tablas markdown: | # | Fuente | Qué observa | Verificación |
 * La columna "Verificación" contiene URLs en backticks o dominios sueltos;
 * este parser los extrae como candidatos de fetch. Fuentes sin URL
 * resoluble quedan con urls:[] y status 'manual' (nunca se fetchean solas).
 *
 * Uso: node scripts/research/gen-external-sources.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOC = join(ROOT, 'docs', 'EXTERNAL_SIGNALS_SOURCES.md');
const OUT = join(ROOT, '.harness', 'external-sources.json');

const md = readFileSync(DOC, 'utf8');

// Secciones: "## N. Título (count)" seguido de tabla con header | # | ...
const sectionRe = /^## (\d+)\.\s+(.+?)\s*\((\d+)\)\s*$/gm;
const sections = [];
let m;
const marks = [];
while ((m = sectionRe.exec(md))) marks.push({ n: +m[1], title: m[2].trim(), count: +m[3], idx: m.index + m[0].length });
for (let i = 0; i < marks.length; i++) {
  const end = i + 1 < marks.length ? marks[i + 1].idx : md.length;
  // retroceder hasta el inicio de la próxima sección "## " real
  const slice = md.slice(marks[i].idx, end);
  const nextH2 = slice.search(/^## /m);
  sections.push({ ...marks[i], body: nextH2 >= 0 ? slice.slice(0, nextH2) : slice });
}

function extractUrls(cell) {
  const urls = new Set();
  // literales https?://
  for (const mm of cell.matchAll(/https?:\/\/[^\s`)\]]+/g)) urls.add(mm[0].replace(/[.,;]+$/, ''));
  // backticks con dominio (ej. `mercadolibre.com/jms/...`, `families.google.com`)
  for (const mm of cell.matchAll(/`([^`\s]+)`/g)) {
    const t = mm[1].trim();
    if (/^[a-z0-9.-]+\.[a-z]{2,}([/?#].*)?$/i.test(t) && !t.includes(' ')) {
      urls.add('https://' + t.replace(/^https?:\/\//, ''));
    }
  }
  // dominios sueltos conocidos (palabra.con.tld sin backticks)
  for (const mm of cell.matchAll(/\b([a-z0-9-]+\.)+(com|org|net|io|edu|gub\.uy|uy|ai|dev|app)(\/[a-z0-9._~:/?#\[\]@!$&'()*+,;=%-]*)?/gi)) {
    const t = mm[0];
    if (!/^(https?|www\.)/i.test(t) && t.includes('.') && !/\d{4}/.test(t)) {
      urls.add('https://' + t);
    }
  }
  return [...urls].slice(0, 4);
}

function tierFrom(cell) {
  if (/\bT1\b/.test(cell)) return 'T1';
  if (/\bT2\b/.test(cell)) return 'T2';
  if (/\bT3\b/.test(cell)) return 'T3';
  return null;
}

const sources = [];
for (const sec of sections) {
  const niche = sec.title.replace(/\s*\(\d+\)\s*$/, '').trim();
  for (const line of sec.body.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').map((c) => c.trim()).filter((_, i, a) => i > 0 && i < a.length - 1);
    if (cells.length < 4) continue;
    if (!/^\d+$/.test(cells[0])) continue; // header/separador
    const [num, name, observa, verificacion] = cells;
    const id = `src-${String(num).padStart(3, '0')}`;
    const tier = tierFrom(verificacion) || 'T3';
    const urls = extractUrls(verificacion + ' ' + observa);
    sources.push({
      id,
      n: +num,
      name: name.replace(/\*\*/g, '').trim(),
      niche,
      observes: observa.replace(/\*\*/g, '').trim(),
      tier,
      urls,
      cadence_days: tier === 'T1' ? 90 : tier === 'T2' ? 180 : 365,
      status: urls.length ? 'active' : 'manual',
      last_verified: null,
    });
  }
}

sources.sort((a, b) => a.n - b.n);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({
  generated_from: 'docs/EXTERNAL_SIGNALS_SOURCES.md',
  generated_at: new Date().toISOString(),
  count: sources.length,
  active: sources.filter((s) => s.status === 'active').length,
  sources,
}, null, 2) + '\n');

const byNiche = {};
for (const s of sources) byNiche[s.niche] = (byNiche[s.niche] || 0) + 1;
console.log(`external-sources.json: ${sources.length} fuentes (${sources.filter(s=>s.status==='active').length} con URL)`);
for (const [k, v] of Object.entries(byNiche)) console.log(`  ${k}: ${v}`);
const sinUrl = sources.filter((s) => s.status === 'manual').map((s) => s.id + ' ' + s.name);
if (sinUrl.length) console.log(`sin URL (manual): ${sinUrl.join(' | ')}`);
