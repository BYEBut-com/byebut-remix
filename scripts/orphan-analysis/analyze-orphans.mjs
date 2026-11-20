#!/usr/bin/env node
/**
 * analyze-orphans.mjs — Análisis real de items Rust "huérfanos".
 *
 * El audit-wiring anterior marca como huérfano todo `pub` item cuyo nombre
 * no aparece literalmente en main.rs/lib.rs — eso genera MUCHOS falsos
 * positivos (items usados por módulos hermanos, tests, otros crates).
 *
 * Este analizador hace reachability honesto:
 *   1. Recolecta todos los pub items por crate (struct/enum/fn/trait/type/const/static)
 *   2. Tokeniza TODOS los .rs del workspace una sola vez → índice nombre→archivos
 *   3. Detecta módulos no declarados (`mod x` nunca aparece en el crate)
 *   4. Clasifica cada item en buckets accionables:
 *
 *      entry_wired            nombre citado en main.rs/lib.rs del crate
 *      dead_undeclared_module el archivo ni siquiera está declarado como mod
 *      crate_internal         referenciado por otros archivos del mismo crate
 *                             (falso positivo del audit — está conectado)
 *      test_only              solo lo referencian tests/examples/benches
 *      cross_crate            lo usa otro crate del workspace
 *      unreachable            CERO referencias fuera de su propio archivo
 *                             → único bucket realmente candidato a poda
 *
 * Además reporta nombres duplicados entre crates (posible deuda del
 * monolito rust-sidecar vs crates separados).
 *
 * Salidas:
 *   reports/orphan-analysis-latest.json
 *   reports/orphan-analysis-latest.md
 *
 * Uso: node scripts/orphan-analysis/analyze-orphans.mjs [--json]
 * Sin dependencias. Node >= 18.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const JSON_ONLY = process.argv.includes('--json');

const CRATES = [
  'rust-sidecar', 'rust-sidecar-core', 'rust-autonomous-sidecar',
  'rust-media-sidecar', 'rust-prediction-sidecar', 'rust-game-dev-sidecar',
  'rust-dev-core-gateway', 'rust-shared-modules', 'rust-intelligent-cache',
  'rust-patent-forge', 'ai_predictor', 'byebut-lab',
  'generated_apps/landing_generator/backend',
];

const SKIP_DIRS = new Set([
  'node_modules', 'target', '.git', '_attic', 'dist', 'build', '.next',
  'coverage', 'vendor', '__pycache__', '.turbo', 'out', '.vercel',
]);

const PUB_RE = /pub\s+(?:async\s+)?(?:unsafe\s+)?(?:struct|enum|fn|trait|type|const|static)\s+([A-Za-z_][A-Za-z0-9_]*)/g;
const MOD_RE = /(?:pub\s+)?mod\s+([A-Za-z_][A-Za-z0-9_]*)\s*[;{]/g;
const IDENT_RE = /\b[A-Za-z_][A-Za-z0-9_]{3,}\b/g;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(p, out);
    } else if (e.name.endsWith('.rs')) out.push(p);
  }
  return out;
}

const rel = (f) => path.relative(ROOT, f).replace(/\\/g, '/');
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const isTestCtx = (r) => /(^|\/)(tests?|benches|examples)\//.test(r) || /(_test|\.test|\.spec)\.rs$/.test(r);

// ─── pase 1: pub items + mods declarados + wired names por crate ────────────

const crates = {}; // name -> {items:Map name->files, declaredMods:Set, wiredSrc:String}
const allPubNames = new Set();
const nameToCrates = new Map(); // name -> Set(crate)

for (const c of CRATES) {
  const dir = path.join(ROOT, c);
  const srcDir = path.join(dir, 'src');
  if (!fs.existsSync(srcDir)) continue;
  const files = walk(dir); // todo el crate (src + tests + examples + benches)
  const srcFiles = files.filter((f) => rel(f).startsWith(c + '/src/'));

  const items = new Map(); // name -> Set(file)
  const declaredMods = new Set();
  let wiredSrc = '';

  for (const f of srcFiles) {
    const src = read(f);
    const r = rel(f);
    // mods declarados (cualquier archivo del crate puede declarar mods hijos)
    for (const m of src.matchAll(MOD_RE)) declaredMods.add(m[1]);
    // pub items
    for (const m of src.matchAll(PUB_RE)) {
      const n = m[1];
      if (n.length < 4) continue;
      if (!items.has(n)) items.set(n, new Set());
      items.get(n).add(r);
      allPubNames.add(n);
      if (!nameToCrates.has(n)) nameToCrates.set(n, new Set());
      nameToCrates.get(n).add(c);
    }
  }
  wiredSrc = read(path.join(srcDir, 'main.rs')) + '\n' + read(path.join(srcDir, 'lib.rs'));
  crates[c] = { dir, files, srcFiles, items, declaredMods, wiredSrc, wiredNames: new Set() };
}

for (const [c, d] of Object.entries(crates)) {
  for (const n of d.items.keys()) {
    if (new RegExp(`\\b${n}\\b`).test(d.wiredSrc)) d.wiredNames.add(n);
  }
}

// ─── pase 2: índice global nombre → Set("crate::file") + usos por archivo ──

const refs = new Map(); // name -> Set("crate::relFile")
const ownFileCounts = new Map(); // "crate::relFile" -> Map(name -> ocurrencias en ese archivo)
for (const [c, d] of Object.entries(crates)) {
  for (const f of d.files) {
    const src = read(f);
    if (!src) continue;
    const r = rel(f);
    const counts = new Map();
    for (const m of src.matchAll(IDENT_RE)) {
      const t = m[0];
      if (!allPubNames.has(t)) continue;
      counts.set(t, (counts.get(t) || 0) + 1);
      if (!refs.has(t)) refs.set(t, new Set());
      refs.get(t).add(`${c}::${r}`);
    }
    ownFileCounts.set(`${c}::${r}`, counts);
  }
}

// ─── pase 3: ¿el archivo está declarado como módulo? ─────────────────────────

function moduleDeclared(crateName, relFile) {
  const d = crates[crateName];
  const base = path.posix.basename(relFile);
  if (base === 'main.rs' || base === 'lib.rs') return true;
  if (relFile.includes('/src/bin/')) return true; // bins auto-descubiertos
  // src/foo/mod.rs se declara como `mod foo` en el padre; src/foo.rs como `mod foo`
  const stem = base === 'mod.rs'
    ? path.posix.basename(path.posix.dirname(relFile))
    : base.replace(/\.rs$/, '');
  if (stem === 'src' || stem === '') return true; // src/mod.rs raíz
  return d.declaredMods.has(stem);
}

// ─── pase 4: clasificación ───────────────────────────────────────────────────

const buckets = {}; // bucket -> count
const perCrate = {}; // crate -> {bucket->count}
const bucketFiles = {}; // bucket -> Map(file->count) para top-files
const unreachableItems = []; // detalle para el reporte

function bump(bucket, crate, file, item) {
  buckets[bucket] = (buckets[bucket] || 0) + 1;
  perCrate[crate] = perCrate[crate] || {};
  perCrate[crate][bucket] = (perCrate[crate][bucket] || 0) + 1;
  if (!bucketFiles[bucket]) bucketFiles[bucket] = new Map();
  bucketFiles[bucket].set(file, (bucketFiles[bucket].get(file) || 0) + 1);
  if ((bucket === 'unreachable' || bucket === 'dead_island') && unreachableItems.length < 20000) {
    unreachableItems.push({ crate, name: item, file, bucket });
  }
}

const ORDER = ['entry_wired', 'crate_internal', 'test_only', 'cross_crate', 'module_internal', 'dead_island', 'unreachable'];

// fase A: clasificación por referencias externas (sin auto-referencias del archivo)
const records = []; // {crate,file,name,ext,declared,selfCount}
for (const [c, d] of Object.entries(crates)) {
  for (const [name, fileSet] of d.items) {
    for (const file of fileSet) {
      const allRefs = refs.get(name) || new Set();
      const extRefs = [...allRefs].filter((k) => k !== `${c}::${file}`);
      // separar: mismo crate src no-test = srcRefs; mismo crate test = testRefs; otro crate = crossRefs
      const srcRefs = extRefs.filter((k) => {
        const [kc, kf] = k.split('::');
        return kc === c && !isTestCtx(kf) && kf.startsWith(c + '/src/');
      });
      const testRefs = extRefs.filter((k) => {
        const [kc, kf] = k.split('::');
        return kc === c && isTestCtx(kf);
      });
      const crossRefs = extRefs.filter((k) => !k.startsWith(c + '::'));
      const selfCount = (ownFileCounts.get(`${c}::${file}`) || new Map()).get(name) || 0;
      const declared = moduleDeclared(c, file);
      records.push({
        crate: c, file, name,
        ext: d.wiredNames.has(name) ? 'entry_wired'
          : !declared ? 'dead_undeclared_module'
          : srcRefs.length ? 'crate_internal'
          : testRefs.length ? 'test_only'
          : crossRefs.length ? 'cross_crate'
          : 'none',
        declared, selfCount,
      });
    }
  }
}

// fase B: un archivo está "vivo" si ALGÚN item tiene refs externas reales
const fileAlive = new Set();
for (const r of records) {
  if (['entry_wired', 'crate_internal', 'test_only', 'cross_crate'].includes(r.ext)) {
    fileAlive.add(`${r.crate}::${r.file}`);
  }
}

// fase C: bucket final
for (const r of records) {
  let bucket = r.ext;
  if (bucket === 'none') {
    if (!r.declared) bucket = 'dead_undeclared_module';
    else if (!fileAlive.has(`${r.crate}::${r.file}`)) bucket = 'dead_island';
    else if (r.selfCount >= 2) bucket = 'module_internal'; // usado dentro de su propio módulo vivo
    else bucket = 'unreachable'; // ni siquiera se usa en su propio archivo
  }
  bump(bucket, r.crate, r.file, r.name);
}

// ─── duplicados entre crates ────────────────────────────────────────────────

const dupes = [...nameToCrates.entries()]
  .filter(([, cs]) => cs.size > 1)
  .map(([n, cs]) => ({ name: n, crates: [...cs], crate_count: cs.size }))
  .sort((a, b) => b.crate_count - a.crate_count);

// ─── top files por bucket ────────────────────────────────────────────────────

const topFiles = {};
for (const [b, m] of Object.entries(bucketFiles)) {
  topFiles[b] = [...m.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 25)
    .map(([file, count]) => ({ file, items: count }));
}

const totalItems = Object.values(buckets).reduce((a, b) => a + b, 0);
const report = {
  schema: 'orphan-analysis/v1',
  generated_at: new Date().toISOString(),
  method: 'token-index reachability — nombre referenciado en cualquier .rs del workspace',
  limitations: [
    'refs por nombre (no por path): un mismo nombre en crates distintos puede dar cross_crate falso positivo (conservador: infla "usado")',
    '#[cfg(test)] inline dentro de archivos src cuenta como src ref (conservador)',
    'mod declarations por regex — #[path] o include! no detectados',
    'crates lib (rust-shared-modules, etc.): items pub sin refs pueden ser API pública intencional — revisar antes de podar',
    'unreachable/dead_island = candidato fuerte, NO prueba de borrado seguro (verificar con cargo check)',
  ],
  totals: { pub_items_classified: totalItems, by_bucket: buckets },
  per_crate: perCrate,
  top_files_by_bucket: topFiles,
  unreachable_sample: unreachableItems.slice(0, 800),
  duplicates_across_crates: { count: dupes.length, top: dupes.slice(0, 50) },
};

const outJson = path.join(ROOT, 'reports', 'orphan-analysis-latest.json');
fs.writeFileSync(outJson, JSON.stringify(report, null, 2));

if (JSON_ONLY) {
  console.log(JSON.stringify(report.totals, null, 2));
} else {
  const L = [];
  L.push('# Orphan Analysis — items Rust "huérfanos" clasificados');
  L.push(`> ${report.generated_at} · método: ${report.method}`);
  L.push('');
  L.push('## Buckets');
  L.push('| Bucket | Items | Significado | Acción |');
  L.push('|---|---|---|---|');
  L.push(`| entry_wired | ${buckets.entry_wired || 0} | citado en main/lib | nada — conectado |`);
  L.push(`| crate_internal | ${buckets.crate_internal || 0} | usado por módulos hermanos | **falso positivo del audit** — está wired |`);
  L.push(`| test_only | ${buckets.test_only || 0} | solo tests lo usan | mantener (cobertura) o evaluar |`);
  L.push(`| cross_crate | ${buckets.cross_crate || 0} | otro crate lo usa | mantener — API compartida |`);
  L.push(`| module_internal | ${buckets.module_internal || 0} | usado solo dentro de su propio archivo (módulo vivo) | **falso positivo** — está wired |`);
  L.push(`| dead_island | ${buckets.dead_island || 0} | archivo declarado pero ningún item tiene refs externas | **borrar archivo entero** |`);
  L.push(`| dead_undeclared_module | ${buckets.dead_undeclared_module || 0} | archivo no declarado como mod | **borrar archivo entero** |`);
  L.push(`| unreachable | ${buckets.unreachable || 0} | declarado, módulo vivo, pero el item no se usa ni adentro | candidato real a poda |`);
  L.push('');
  L.push(`Total clasificados: **${totalItems}**`);
  L.push('');
  L.push('## Por crate');
  L.push('| Crate | wired | interno | test | cross | mod-internal | dead-island | undeclared | unreachable |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const [c, b] of Object.entries(perCrate)) {
    L.push(`| ${c} | ${b.entry_wired || 0} | ${b.crate_internal || 0} | ${b.test_only || 0} | ${b.cross_crate || 0} | ${b.module_internal || 0} | ${b.dead_island || 0} | ${b.dead_undeclared_module || 0} | ${b.unreachable || 0} |`);
  }
  L.push('');
  L.push('## Top archivos por bucket (unreachable = poda priorizada)');
  for (const b of ORDER.slice().reverse()) {
    const files = topFiles[b] || [];
    if (!files.length) continue;
    L.push(`### ${b} (${buckets[b] || 0} items)`);
    for (const f of files.slice(0, 10)) L.push(`- \`${f.file}\` — ${f.items} items`);
    L.push('');
  }
  L.push(`## Duplicados entre crates: ${dupes.length} nombres en >1 crate`);
  for (const d of dupes.slice(0, 15)) L.push(`- \`${d.name}\` → ${d.crates.join(', ')}`);
  L.push('');
  L.push('*Detalle completo en `reports/orphan-analysis-latest.json`.*');
  const md = L.join('\n');
  fs.writeFileSync(path.join(ROOT, 'reports', 'orphan-analysis-latest.md'), md);
  console.log(md.split('\n').slice(0, 40).join('\n'));
  console.log(`\n... reporte completo: reports/orphan-analysis-latest.{json,md}`);
}
