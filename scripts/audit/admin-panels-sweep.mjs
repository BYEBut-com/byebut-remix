// Barrido E2E read-only de endpoints que consumen los paneles /admin/internal/*
// Extrae literales /api/... de cada page.tsx (+ componentes que importe dentro de app/admin)
// y los prueba contra Express :3102 con JWT real. NO escribe nada.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ADMIN_DIR = join(ROOT, 'landing-next', 'src', 'app', 'admin', 'internal');
const API = 'http://127.0.0.1:3102';
const TOKEN = readFileSync(join(ROOT, '.local-runtime', 'byebut_token.txt'), 'utf8').trim();

const slugs = readdirSync(ADMIN_DIR, { withFileTypes: true })
  .filter(d => d.isDirectory() && existsSync(join(ADMIN_DIR, d.name, 'page.tsx')))
  .map(d => d.name);

const API_RE = /['"`]((?:https?:\/\/[^'"`]*?)?\/api\/[A-Za-z0-9_\-./:${}]+)['"`]/g;
const IMPORT_RE = /from\s+['"]([^'"]+)['"]/g;

function extractApis(file, seen = new Set(), depth = 0) {
  if (depth > 2 || seen.has(file) || !existsSync(file)) return seen;
  seen.add(file);
  const src = readFileSync(file, 'utf8');
  let m;
  while ((m = API_RE.exec(src))) {
    let p = m[1];
    p = p.replace(/^https?:\/\/[^/]+/, ''); // same-origin path only
    if (p.includes('${')) p = p.split('${')[0].replace(/\/+$/, ''); // template → base
    if (/^\/api\/[A-Za-z0-9_\-./]+$/.test(p)) seen.add('API:' + p);
  }
  while ((m = IMPORT_RE.exec(src))) {
    let spec = m[1];
    let base;
    if (spec.startsWith('.')) base = join(dirname(file), spec);
    else if (spec.startsWith('@/')) base = join(ROOT, 'landing-next', 'src', spec.slice(2));
    else continue;
    for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts']) {
      const cand = base + ext;
      if (existsSync(cand)) { extractApis(cand, seen, depth + 1); break; }
    }
  }
  return seen;
}

const results = {};
for (const slug of slugs) {
  const found = extractApis(join(ADMIN_DIR, slug, 'page.tsx'));
  const apis = [...found].filter(x => x.startsWith('API:')).map(x => x.slice(4));
  results[slug] = { files: found.size - apis.length, apis };
}

// Probe: GET each unique endpoint (dedup global), timeout 12s
const all = [...new Set(Object.values(results).flatMap(r => r.apis))];
const status = {};
for (const ep of all) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const res = await fetch(API + ep, { headers: { Authorization: 'Bearer ' + TOKEN }, signal: ctrl.signal });
    clearTimeout(t);
    status[ep] = res.status;
  } catch (e) {
    status[ep] = 'ERR:' + String(e.message || e).slice(0, 60);
  }
}

console.log(JSON.stringify({ generated: new Date().toISOString(), panels: results, endpoint_status: status }, null, 1));
