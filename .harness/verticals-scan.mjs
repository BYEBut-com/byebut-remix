#!/usr/bin/env node
/**
 * verticals-scan.mjs — Mapa estático dashboard → endpoints API invocados.
 * Escanea landing-next/src/app/dashboard/<v>/**.{ts,tsx} buscando llamadas
 * fetch/axios/apiClient con paths /api/* y literales de ruta.
 * Output: .harness/verticals-scan.json
 */
import { readdirSync, readFileSync, statSync, existsSync, writeFileSync } from 'fs';
import { join, relative } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DASH = join(ROOT, 'landing-next/src/app/dashboard');

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|jsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

const API_RE = /['"`](\/api\/[^'"`\s)]+|\/api\/v1\/[^'"`\s)]+)/g;
const FETCH_RE = /fetch\(\s*[`'"]([^`'"]+)/g;
const IMPORT_RE = /from\s+['"]([^'"]+)['"]/g;

const result = {};
for (const v of readdirSync(DASH, { withFileTypes: true })) {
  if (!v.isDirectory()) continue;
  const dir = join(DASH, v.name);
  const files = walk(dir);
  const endpoints = new Set();
  const imports = new Set();
  const fetchCalls = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf-8');
    let m;
    while ((m = API_RE.exec(src))) {
      // normalizar template literals
      endpoints.add(m[1].replace(/\$\{[^}]*\}/g, ':param'));
    }
    while ((m = FETCH_RE.exec(src))) {
      const u = m[1];
      if (u.includes('/api') || u.includes('backendUrl') || u.includes('API_BASE')) {
        fetchCalls.push({ file: relative(dir, f), url: u.slice(0, 160) });
      }
    }
    while ((m = IMPORT_RE.exec(src))) {
      if (m[1].startsWith('.') || m[1].startsWith('@/')) imports.add(m[1]);
    }
  }
  result[v.name] = {
    files: files.map((f) => relative(dir, f)),
    endpoints: [...endpoints].sort(),
    fetchCalls: fetchCalls.slice(0, 80),
    imports: [...imports].sort(),
  };
}

writeFileSync(join(__dirname, 'verticals-scan.json'), JSON.stringify(result, null, 1));
console.log('verticals:', Object.keys(result).length);
for (const [k, v] of Object.entries(result)) {
  console.log(`${k}: ${v.files.length} files, ${v.endpoints.length} endpoints, ${v.fetchCalls.length} fetches`);
}
