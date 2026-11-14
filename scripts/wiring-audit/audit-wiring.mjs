#!/usr/bin/env node
/**
 * audit-wiring.mjs — Detector de wiriado real de ByeBut.
 *
 * Auditoría estática de TODAS las conexiones del sistema:
 *   A) Express (server/) ↔ frontend (landing-next/, src/)
 *   B) Rutas API de sidecars Rust ↔ proxies Express
 *   C) Módulos Rust declarados ↔ instanciados/wireados en main.rs
 *   D) Variables de entorno referenciadas ↔ definidas
 *
 * Uso:
 *   node scripts/wiring-audit/audit-wiring.mjs            # reporte MD a stdout + JSON a reports/
 *   node scripts/wiring-audit/audit-wiring.mjs --json     # solo JSON a stdout
 *   node scripts/wiring-audit/audit-wiring.mjs --md       # solo Markdown a stdout
 *
 * Sin dependencias externas. Node >= 18.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const JSON_OUT = path.join(ROOT, 'reports', `wiring-audit-${new Date().toISOString().slice(0, 10)}.json`);
const MD_OUT = path.join(ROOT, 'reports', `WIRING_AUDIT_${new Date().toISOString().slice(0, 10)}.md`);

const SIDECARS = [
  'rust-sidecar',
  'rust-sidecar-core',
  'rust-autonomous-sidecar',
  'rust-media-sidecar',
  'rust-prediction-sidecar',
  'rust-game-dev-sidecar',
  'rust-dev-core-gateway',
];

// Puerto default por sidecar (de main.rs / config.rs)
const SIDECAR_PORTS = {
  'rust-sidecar': 8080,
  'rust-sidecar-core': 8091,
  'rust-autonomous-sidecar': 8084,
  'rust-media-sidecar': 8083,
  'rust-prediction-sidecar': 8087,
  'rust-game-dev-sidecar': 8090,
  'rust-dev-core-gateway': 4040,
};

const SKIP_DIRS = new Set([
  'node_modules', 'target', '.git', '_attic', 'dist', 'build', '.next',
  'coverage', 'vendor', '__pycache__', '.turbo', 'out',
]);

// ─── utils ──────────────────────────────────────────────────────────────────

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), exts, out);
    } else if (exts.some((x) => e.name.endsWith(x))) {
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const rel = (f) => path.relative(ROOT, f).replace(/\\/g, '/');

function* lines(src) {
  let n = 0;
  for (const l of src.split(/\r?\n/)) yield { n: ++n, l };
}

// ─── A) Express routes ───────────────────────────────────────────────────────

function parseExpressRoutes() {
  const routes = []; // {method, path, file, mount}
  const loaderPath = path.join(ROOT, 'server', 'routes', 'loader.ts');
  const loader = read(loaderPath);

  // import map: name -> file
  const imports = new Map();
  for (const m of loader.matchAll(/import\s+(\w+)\s+from\s+'\.\/([^']+)'/g)) {
    imports.set(m[1], path.join(ROOT, 'server', 'routes', m[2].replace(/\.js$/, '.ts')));
  }
  for (const m of loader.matchAll(/import\s*\{([^}]+)\}\s*from\s+'\.\/([^']+)'/g)) {
    for (const name of m[1].split(',').map((s) => s.trim().split(/\s+as\s+/).pop())) {
      imports.set(name, path.join(ROOT, 'server', 'routes', m[2].replace(/\.js$/, '.ts')));
    }
  }

  // mounts: apiV1Router.use('/x', mw..., name) — capture last identifier arg
  // apiV1Router is mounted at BOTH /api/v1 and legacy /api → emit both variants
  const mounts = []; // {prefix, file}
  // args may contain middleware calls with parens — capture up to ');' at EOL
  for (const m of loader.matchAll(/apiV1Router\.use\(\s*'([^']+)'\s*,([\s\S]*?)\)\s*;/g)) {
    const args = m[2];
    const idMatch = args.match(/(\w+)\s*$/);
    const file = idMatch && imports.get(idMatch[1]);
    if (!file) continue;
    mounts.push({ prefix: `/api/v1${m[1]}`, file });
    mounts.push({ prefix: `/api${m[1]}`, file });
  }
  // direct app mounts
  for (const m of loader.matchAll(/app\.use\(\s*'([^']+)'\s*,([\s\S]*?)\)\s*;/g)) {
    const args = m[2];
    const idMatch = args.match(/(\w+)\s*$/);
    const file = idMatch && imports.get(idMatch[1]);
    if (file) mounts.push({ prefix: m[1], file, direct: true });
  }
  // app.use('/api/v1', apiV1Router) and app.use('/api', apiV1Router)
  const v1Aliases = [];
  for (const m of loader.matchAll(/app\.use\('(\/api(?:\/v1)?)',\s*apiV1Router\)/g)) v1Aliases.push(m[1]);

  // parse each mounted route file
  const seen = new Set();
  for (const { prefix, file } of mounts) {
    if (seen.has(file + prefix)) continue;
    seen.add(file + prefix);
    const src = read(file);
    if (!src) continue;
    // whole-src: los handlers suelen ser multilínea (router.post(\n '/path', ...))
    for (const m of src.matchAll(/\.(get|post|put|delete|patch|all|use)\(\s*(?:\/\/[^\n]*\n\s*)*\[([^\]]+)\]/g)) {
      // array de paths: router.post(['/a', '/b'], ...)
      const method = m[1].toUpperCase();
      for (const pm of m[2].matchAll(/['"`]([^'"`]+)['"`]/g)) {
        if (pm[1].includes('${')) continue;
        routes.push({ method, path: join(prefix, pm[1]), file: rel(file) });
      }
    }
    for (const m of src.matchAll(/\.(get|post|put|delete|patch|all|use)\(\s*['"`]([^'"`]+)['"`]/g)) {
      const method = m[1].toUpperCase();
      let p = m[2];
      if (p.includes('${')) continue; // dynamic, skip
      routes.push({ method, path: join(prefix, p), file: rel(file) });
    }
    // .route('/x').post(...) / .route('/x').get(...)
    for (const m of src.matchAll(/\.route\(\s*['"`]([^'"`]+)['"`]\s*\)\s*\.(get|post|put|delete|patch|all)\s*\(/g)) {
      const p = m[1];
      if (p.includes('${')) continue;
      routes.push({ method: m[2].toUpperCase(), path: join(prefix, p), file: rel(file) });
    }
  }

  // also index.ts direct routes
  const idx = read(path.join(ROOT, 'server', 'index.ts'));
  for (const { l } of lines(idx)) {
    const mm = l.match(/app\.(get|post|put|delete|patch)\(\s*['"`]([^'"`]+)['"`]/);
    if (mm) routes.push({ method: mm[1].toUpperCase(), path: mm[2], file: 'server/index.ts' });
  }

  return { routes, v1Aliases };
}

function join(a, b) {
  if (b === '/' || b === '') return a || '/';
  return `${a.replace(/\/$/, '')}/${b.replace(/^\//, '')}`.replace(/\/+/g, '/');
}

// ─── A2) Frontend API calls ──────────────────────────────────────────────────

function parseFrontendCalls() {
  const calls = new Map(); // path -> [files]
  const dirs = [
    path.join(ROOT, 'landing-next', 'src'),
    path.join(ROOT, 'src'),
  ];
  const files = dirs.flatMap((d) => walk(d, ['.ts', '.tsx', '.js', '.jsx']));
  const re = /(?:fetch|axios\.(?:get|post|put|delete|patch)|apiFetch|apiClient\.(?:get|post))\s*\(\s*[`'"]([^`'"]+)[`'"]/g;
  for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(re)) {
      let p = m[1];
      if (!p.startsWith('/api') && !p.startsWith('/graphql') && !p.startsWith('/broadcast')) continue;
      if (p.includes('${')) {
        // keep prefix up to first ${
        p = p.slice(0, p.indexOf('${'));
      }
      if (!calls.has(p)) calls.set(p, []);
      calls.get(p).push(rel(f));
    }
  }
  return calls;
}

function pathMatches(callPath, routePath) {
  // normalize: strip query, ensure leading slash
  const a = callPath.split('?')[0].replace(/\/+$/, '') || '/';
  const b = routePath.split('?')[0].replace(/\/+$/, '') || '/';
  const as = a.split('/').filter(Boolean);
  const bs = b.split('/').filter(Boolean);
  const segEq = (x, y) => x.startsWith(':') || y.startsWith(':') || x === y || x === '*' || y === '*';
  // call path shorter than route → treat as base-URL usage (e.g. fetch('/api/v1/subagents/' + id))
  if (as.length < bs.length) {
    return as.every((seg, i) => segEq(seg, bs[i]));
  }
  if (as.length !== bs.length) return false;
  return bs.every((seg, i) => segEq(seg, as[i]));
}

// ─── A3) Next.js API route handlers (landing-next/src/app/api/**/route.ts) ───

function parseNextApiRoutes() {
  // Next.js sirve /api/* directo — NO pasa por Express. Sin esto el check
  // frontend→backend marca falsos positivos masivos.
  const dir = path.join(ROOT, 'landing-next', 'src', 'app', 'api');
  const files = walk(dir, ['route.ts', 'route.tsx', 'route.js']);
  const routes = [];
  for (const f of files) {
    const relApi = path.relative(dir, path.dirname(f)).replace(/\\/g, '/');
    const p = `/api${relApi ? '/' + relApi : ''}`
      .replace(/\[\.\.\.[^\]]+\]/g, '*')
      .replace(/\[([^\]]+)\]/g, ':$1');
    routes.push({ method: 'ALL', path: p, file: rel(f) });
  }
  return routes;
}

// ─── B) Rust sidecar routes + Express proxies ────────────────────────────────

function parseRustRoutes() {
  const perSidecar = {};
  for (const sc of SIDECARS) {
    const dir = path.join(ROOT, sc, 'src');
    const files = walk(dir, ['.rs']);
    const routes = new Set();
    for (const f of files) {
      const src = read(f);
      for (const m of src.matchAll(/\.route\(\s*"([^"]+)"/g)) routes.add(m[1]);
      for (const m of src.matchAll(/#\[(?:get|post|put|delete|patch|head|options)\("([^"]+)"\)\]/g)) routes.add(m[1]);
      for (const m of src.matchAll(/web::resource\(\s*"([^"]+)"/g)) routes.add(m[1]);
    }
    perSidecar[sc] = [...routes].sort();
  }
  return perSidecar;
}

function parseProxies() {
  // returns { sidecarDir -> Set(paths), file -> sidecarDir }
  const proxies = {}; // port -> {paths:Set, files:Set}
  const files = walk(path.join(ROOT, 'server', 'routes'), ['.ts']);
  files.push(path.join(ROOT, 'server', 'index.ts'));
  for (const f of files) {
    const src = read(f);
    // find sidecar base URLs: env var or hardcoded host:port
    const portSet = new Set();
    for (const m of src.matchAll(/(\d{4})/g)) { /* noop guard */ }
    for (const m of src.matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})/g)) portSet.add(Number(m[1]));
    for (const m of src.matchAll(/process\.env\.(\w*(?:SIDECAR|SIDE_CAR|_URL)\w*)/g)) {
      const v = m[1];
      // map env names to known ports by scanning rust env::var usage? keep simple:
      // known mappings
      const map = {
        RUST_PREDICTION_SIDECAR_URL: 8087,
        RUST_AUTONOMOUS_SIDECAR_URL: 8084,
        RUST_SIDECAR_URL: 8080,
        RUST_SIDECAR_CORE_URL: 8091,
        RUST_MEDIA_SIDECAR_URL: 8083,
        RUST_GAME_DEV_SIDECAR_URL: 8090,
        DEV_CORE_GATEWAY_URL: 4040,
      };
      if (map[v]) portSet.add(map[v]);
    }
    if (!portSet.size) continue;
    // proxied paths
    const paths = new Set();
    for (const m of src.matchAll(/proxyToSidecar\(\s*[`'"]([^`'"]+)[`'"]/g)) paths.add(m[1]);
    for (const m of src.matchAll(/proxyToRust\w*\(\s*[`'"]([^`'"]+)[`'"]/g)) paths.add(m[1]);
    for (const m of src.matchAll(/fetch\(\s*`?\$?\{?\w*SIDECAR\w*\}?([^`'"]*)/g)) { /* skip complex */ }
    // axios/fetch to sidecar var + path: axios({ url: `${X}/path` })
    for (const m of src.matchAll(/`\$\{\w*(?:SIDECAR|GATEWAY)\w*\}([^`'"\\]*)`/g)) {
      const p = m[1];
      if (p.startsWith('/')) paths.add(p.split('?')[0]);
    }
    if (!paths.size) continue;
    for (const port of portSet) {
      const sc = Object.entries(SIDECAR_PORTS).find(([, p]) => p === port)?.[0];
      if (!sc) continue;
      if (!proxies[sc]) proxies[sc] = { paths: new Set(), files: new Set() };
      for (const p of paths) proxies[sc].paths.add(p);
      proxies[sc].files.add(rel(f));
    }
  }
  return proxies;
}

// ─── C) Rust module orphans ──────────────────────────────────────────────────

function parseRustOrphans() {
  const report = {};
  for (const sc of SIDECARS) {
    const srcDir = path.join(ROOT, sc, 'src');
    if (!fs.existsSync(srcDir)) continue;
    const allRs = walk(srcDir, ['.rs']);
    const mainSrc = read(path.join(srcDir, 'main.rs'));
    const libSrc = read(path.join(srcDir, 'lib.rs'));
    const wiredSrc = mainSrc + '\n' + libSrc;

    // collect pub items per file
    const items = []; // {name, file}
    for (const f of allRs) {
      const src = read(f);
      for (const m of src.matchAll(/pub\s+(?:async\s+)?(?:struct|enum|fn|trait|type)\s+(\w+)/g)) {
        items.push({ name: m[1], file: rel(f) });
      }
    }
    const orphans = [];
    const wired = [];
    const seen = new Set();
    for (const it of items) {
      if (it.name.length < 4 || seen.has(it.name)) continue;
      seen.add(it.name);
      // wired if referenced in main.rs/lib.rs outside its own file name mentions
      const ownFile = it.file;
      const inMain = new RegExp(`\\b${it.name}\\b`).test(wiredSrc);
      if (inMain) wired.push(it);
      else orphans.push(it);
    }
    report[sc] = {
      total_public_items: items.length,
      wired_in_main_or_lib: wired.length,
      orphans: orphans.slice(0, 200),
      orphan_count: orphans.length,
    };
  }
  return report;
}

// ─── D) Env vars ─────────────────────────────────────────────────────────────

function parseEnvVars() {
  const refs = new Map(); // NAME -> {where:Set, hasDefault:bool, kind}
  const add = (name, file, kind, hasDefault = false) => {
    if (!name || !/^[A-Z][A-Z0-9_]+$/.test(name)) return;
    if (!refs.has(name)) refs.set(name, { where: new Set(), kinds: new Set(), hasDefault: false });
    const r = refs.get(name);
    r.where.add(rel(file));
    r.kinds.add(kind);
    r.hasDefault = r.hasDefault || hasDefault;
  };

  // server + landing-next + scripts TS/JS
  const jsFiles = [
    ...walk(path.join(ROOT, 'server'), ['.ts', '.js']),
    ...walk(path.join(ROOT, 'landing-next', 'src'), ['.ts', '.tsx', '.js', '.jsx']),
    ...walk(path.join(ROOT, 'scripts'), ['.ts', '.js', '.mjs']),
  ];
  for (const f of jsFiles) {
    const src = read(f);
    for (const m of src.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)(\s*\|\|\s*[^\s,;)]+)/g)) {
      add(m[1], f, 'node', true);
    }
    for (const m of src.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)(?!\s*\|\|)/g)) {
      add(m[1], f, 'node', false);
    }
    for (const m of src.matchAll(/process\.env\[['"]([A-Z][A-Z0-9_]+)['"]\]/g)) add(m[1], f, 'node', false);
    for (const m of src.matchAll(/import\.meta\.env\.([A-Z][A-Z0-9_]+)(\s*\|\|\s*[^\s,;)]+)/g)) {
      add(m[1], f, 'vite', true);
    }
    for (const m of src.matchAll(/import\.meta\.env\.([A-Z][A-Z0-9_]+)(?!\s*\|\|)/g)) {
      add(m[1], f, 'vite', false);
    }
  }

  // rust env::var / var_os
  const rustFiles = SIDECARS.flatMap((sc) => walk(path.join(ROOT, sc, 'src'), ['.rs']));
  for (const f of rustFiles) {
    const src = read(f);
    for (const m of src.matchAll(/(?:env::var|var_os|std::env::var)\(\s*"([A-Z][A-Z0-9_]+)"/g)) {
      const hasDefault = /unwrap_or/.test(src.slice(m.index, m.index + 200));
      add(m[1], f, 'rust', hasDefault);
    }
  }

  // defined vars: dotenv examples + docker-compose + k8s/helm env blocks
  const defined = new Map(); // NAME -> file
  const defFiles = [
    ...walk(ROOT, ['.env.example', '.env.sample', '.env.production.example', '.env.template']),
    ...walk(path.join(ROOT, 'k8s'), ['.yaml', '.yml']),
    ...walk(path.join(ROOT, 'helm'), ['.yaml', '.yml']),
    ...walk(path.join(ROOT, 'docker'), ['.yml', '.yaml']),
  ];
  for (const name of ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml']) {
    const p = path.join(ROOT, name);
    if (fs.existsSync(p)) defFiles.push(p);
  }
  for (const f of defFiles) {
    const src = read(f);
    for (const m of src.matchAll(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]+)\s*[=:]/gm)) {
      if (!defined.has(m[1])) defined.set(m[1], rel(f));
    }
    for (const m of src.matchAll(/-\s*name:\s*([A-Z][A-Z0-9_]+)\s*\n\s*value/g)) {
      if (!defined.has(m[1])) defined.set(m[1], rel(f));
    }
    for (const m of src.matchAll(/-\s*name:\s*([A-Z][A-Z0-9_]+)\s*\n\s*valueFrom/g)) {
      if (!defined.has(m[1])) defined.set(m[1], rel(f));
    }
  }

  const missing = [];
  const withDefault = [];
  const ok = [];
  for (const [name, r] of refs) {
    const entry = {
      name,
      defined_in: defined.get(name) || null,
      files: [...r.where].slice(0, 8),
      kinds: [...r.kinds],
    };
    if (defined.has(name)) ok.push(entry);
    else if (r.hasDefault) withDefault.push(entry);
    else missing.push(entry);
  }
  return { missing, with_default_only: withDefault, defined_and_used: ok, total_refs: refs.size, total_defined: defined.size };
}

// ─── main ────────────────────────────────────────────────────────────────────

function main() {
  const jsonOnly = process.argv.includes('--json');
  const mdOnly = process.argv.includes('--md');

  const { routes: expressRoutes, v1Aliases } = parseExpressRoutes();
  const nextApiRoutes = parseNextApiRoutes();
  const allBackendRoutes = [...expressRoutes, ...nextApiRoutes];
  const frontendCalls = parseFrontendCalls();
  const rustRoutes = parseRustRoutes();
  const proxies = parseProxies();
  const orphans = parseRustOrphans();
  const env = parseEnvVars();

  // A) frontend calls without express OR next.js route
  const missingEndpoints = [];
  for (const [callPath, files] of frontendCalls) {
    const hit = allBackendRoutes.some((r) => pathMatches(callPath, r.path));
    if (!hit) missingEndpoints.push({ call: callPath, files: [...new Set(files)].slice(0, 5) });
  }
  // express routes never called by frontend (informational)
  const calledPrefixes = new Set();
  for (const r of expressRoutes) {
    for (const [callPath] of frontendCalls) {
      if (pathMatches(callPath, r.path) || pathMatches(r.path, callPath)) { calledPrefixes.add(r.path); break; }
    }
  }
  const uncalled = expressRoutes.filter((r) => !calledPrefixes.has(r.path));

  // B) proxy analysis
  const proxyReport = {};
  for (const sc of SIDECAR_PORTS && Object.keys(SIDECAR_PORTS)) {
    const rust = new Set(rustRoutes[sc] || []);
    const prox = proxies[sc]?.paths || new Set();
    const proxiedMissing = [...prox].filter((p) => !rust.has(p) && ![...rust].some((rp) => rp === p || rp.endsWith(p) || p.endsWith(rp)));
    const unproxied = [...rust].filter((rp) => ![...prox].some((p) => p === rp || p.endsWith(rp) || rp.endsWith(p)));
    proxyReport[sc] = {
      port: SIDECAR_PORTS[sc],
      rust_routes: rust.size,
      proxied_paths: prox.size,
      proxied_but_missing_in_rust: proxiedMissing,
      rust_routes_never_proxied: unproxied.slice(0, 100),
      proxy_files: [...(proxies[sc]?.files || [])],
    };
  }

  const report = {
    generated_at: new Date().toISOString(),
    summary: {
      express_routes: expressRoutes.length,
      next_api_routes: nextApiRoutes.length,
      frontend_api_calls: frontendCalls.size,
      frontend_calls_missing_backend: missingEndpoints.length,
      express_routes_uncalled_by_frontend: uncalled.length,
      env_vars_missing: env.missing.length,
      env_vars_default_only: env.with_default_only.length,
      rust_orphan_items_total: Object.values(orphans).reduce((a, b) => a + b.orphan_count, 0),
    },
    express_routes: expressRoutes,
    frontend_missing_endpoints: missingEndpoints,
    express_uncalled_routes: uncalled.slice(0, 300),
    rust_routes_by_sidecar: rustRoutes,
    proxy_report: proxyReport,
    rust_orphans: orphans,
    env_vars: env,
  };

  fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true });
  fs.writeFileSync(JSON_OUT, JSON.stringify(report, null, 2));

  const md = renderMarkdown(report);
  fs.writeFileSync(MD_OUT, md);

  if (jsonOnly) { console.log(JSON.stringify(report, null, 2)); return; }
  if (mdOnly) { console.log(md); return; }
  console.log(md);
  console.log(`\nJSON: ${rel(JSON_OUT)}\nMD:   ${rel(MD_OUT)}`);
}

function renderMarkdown(r) {
  const s = r.summary;
  const L = [];
  L.push(`# Wiring Audit — ${r.generated_at.slice(0, 10)}`);
  L.push('');
  L.push('## Resumen');
  L.push('');
  L.push(`| Métrica | Valor |`);
  L.push(`|---|---|`);
  L.push(`| Rutas Express relevadas | ${s.express_routes} |`);
  L.push(`| Llamadas API desde frontend | ${s.frontend_api_calls} |`);
  L.push(`| **Frontend → backend FALTANTE** | **${s.frontend_calls_missing_backend}** |`);
  L.push(`| Rutas Express sin caller frontend | ${s.express_routes_uncalled_by_frontend} |`);
  L.push(`| **Env vars referenciadas sin definir** | **${s.env_vars_missing}** |`);
  L.push(`| Env vars solo con default | ${s.env_vars_default_only} |`);
  L.push(`| Items Rust públicos huérfanos (no vistos en main/lib) | ${s.rust_orphan_items_total} |`);
  L.push('');

  L.push('## 1. Frontend llama endpoints que NO existen en Express');
  L.push('');
  if (!r.frontend_missing_endpoints.length) L.push('_Ninguno._');
  for (const m of r.frontend_missing_endpoints.slice(0, 80)) {
    L.push(`- \`${m.call}\` ← ${m.files.join(', ')}`);
  }
  if (r.frontend_missing_endpoints.length > 80) L.push(`- … y ${r.frontend_missing_endpoints.length - 80} más (ver JSON)`);
  L.push('');

  L.push('## 2. Sidecars Rust ↔ proxies Express');
  L.push('');
  for (const [sc, p] of Object.entries(r.proxy_report)) {
    L.push(`### ${sc} (:${p.port})`);
    L.push(`- Rutas Rust: ${p.rust_routes} | Proxied paths: ${p.proxied_paths}`);
    if (p.proxied_but_missing_in_rust.length) {
      L.push(`- **PROXY ROTO** (Express proxea path inexistente en Rust):`);
      for (const x of p.proxied_but_missing_in_rust.slice(0, 30)) L.push(`  - \`${x}\``);
    }
    if (p.rust_routes_never_proxied.length) {
      L.push(`- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:`);
      for (const x of p.rust_routes_never_proxied.slice(0, 15)) L.push(`  - \`${x}\``);
    }
    L.push('');
  }

  L.push('## 3. Módulos/ítems Rust huérfanos (compilan pero no se wirean)');
  L.push('');
  for (const [sc, o] of Object.entries(r.rust_orphans)) {
    L.push(`### ${sc}: ${o.orphan_count}/${o.total_public_items} items no referenciados en main.rs/lib.rs`);
    const top = o.orphans.slice(0, 15).map((i) => `\`${i.name}\` (${i.file})`).join(', ');
    if (top) L.push(top);
    L.push('');
  }

  L.push('## 4. Variables de entorno');
  L.push('');
  L.push(`### Referenciadas SIN definir y SIN default (${env_missing(r)})`);
  L.push('');
  for (const v of r.env_vars.missing.slice(0, 80)) {
    L.push(`- \`${v.name}\` — ${v.kinds.join('/')} — ${v.files.slice(0, 3).join(', ')}`);
  }
  L.push('');
  L.push(`### Con default (informativo, ${r.env_vars.with_default_only.length})`);
  L.push('');
  for (const v of r.env_vars.with_default_only.slice(0, 40)) {
    L.push(`- \`${v.name}\` — ${v.files.slice(0, 2).join(', ')}`);
  }
  L.push('');
  return L.join('\n');
}
function env_missing(r) { return r.env_vars.missing.length; }

main();
