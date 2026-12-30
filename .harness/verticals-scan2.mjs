#!/usr/bin/env node
/**
 * verticals-scan2.mjs — Mapa transitivo dashboard → endpoints API.
 * Resuelve imports @/… dentro de landing-next/src hasta profundidad 4
 * y colecciona literales /api/*, fetch(), sidecar URLs y tablas mencionadas.
 * Output: .harness/verticals-scan2.json
 */
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'fs';
import { join, relative, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'landing-next/src');
const DASH = join(SRC, 'app/dashboard');

const EXTS = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx'];
function resolveImport(spec, fromFile) {
  let base;
  if (spec.startsWith('@/')) base = join(SRC, spec.slice(2));
  else if (spec.startsWith('.')) base = join(dirname(fromFile), spec);
  else return null;
  for (const e of EXTS) {
    const p = base + e;
    if (existsSync(p) && !p.includes('node_modules')) return p;
  }
  return null;
}

const API_RE = /['"`](\/api\/[A-Za-z0-9_\-/${}.[\]:?=&%]+)['"`]/g;
const SIDECAR_RE = /(localhost|127\.0\.0\.1):(\d{4})/g;
const IMPORT_RE = /(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

function scanFile(file, acc, depth) {
  if (depth > 4 || acc.seen.has(file)) return;
  acc.seen.add(file);
  let src;
  try { src = readFileSync(file, 'utf-8'); } catch { return; }
  acc.files.add(relative(SRC, file));
  let m;
  while ((m = API_RE.exec(src))) {
    const ep = m[1].replace(/\$\{[^}]*\}/g, ':p').replace(/\?.*$/, '');
    acc.endpoints.add(ep);
  }
  while ((m = SIDECAR_RE.exec(src))) {
    acc.sidecars.add(`${m[1]}:${m[2]}`);
  }
  while ((m = IMPORT_RE.exec(src))) {
    const spec = m[1] || m[2];
    const r = resolveImport(spec, file);
    if (r) scanFile(r, acc, depth + 1);
  }
}

const result = {};
for (const v of readdirSync(DASH, { withFileTypes: true })) {
  if (!v.isDirectory()) continue;
  const acc = { seen: new Set(), files: new Set(), endpoints: new Set(), sidecars: new Set() };
  const page = join(DASH, v.name, 'page.tsx');
  if (existsSync(page)) scanFile(page, acc, 0);
  result[v.name] = {
    files: [...acc.files].sort(),
    endpoints: [...acc.endpoints].sort(),
    sidecars: [...acc.sidecars].sort(),
  };
}

writeFileSync(join(__dirname, 'verticals-scan2.json'), JSON.stringify(result, null, 1));
for (const [k, v] of Object.entries(result)) {
  console.log(`${k}: ${v.files.length} archivos | ${v.endpoints.length} endpoints | sidecars: ${v.sidecars.join(',') || '-'}`);
}
