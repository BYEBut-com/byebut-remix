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
  // Surface: el middleware del mount declara la superficie (admin vs user).
  const mounts = []; // {prefix, file, admin}
  // Balanced-paren scan: los mounts pueden tener middleware inline con ');'
  // adentro (ej. '/subagents' con (req,res,next)=>{...}) — un regex no-greedy
  // se corta en el primer ');' y el mount queda invisible (todas las rutas
  // del router se perdían → falsos "frontend_calls_missing_backend").
  const scanUseCalls = (recv) => {
    const calls = [];
    const re = new RegExp(`${recv}\\.use\\(`, 'g');
    let m;
    while ((m = re.exec(loader))) {
      const start = m.index + m[0].length;
      let depth = 1, i = start, quote = null;
      for (; i < loader.length && depth > 0; i++) {
        const c = loader[i];
        if (quote) {
          if (c === '\\') i++;
          else if (c === quote) quote = null;
          continue;
        }
        if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
        if (c === '(') depth++;
        else if (c === ')') depth--;
      }
      calls.push(loader.slice(start, i - 1));
    }
    return calls;
  };
  const useArgs = (raw) => {
    const pm = raw.match(/^\s*'([^']+)'\s*,([\s\S]*)$/);
    return pm ? { prefix: pm[1], args: pm[2] } : null;
  };
  for (const raw of scanUseCalls('apiV1Router')) {
    const parsed = useArgs(raw);
    if (!parsed) continue;
    const idMatch = parsed.args.match(/(\w+)\s*$/);
    const file = idMatch && imports.get(idMatch[1]);
    if (!file) continue;
    const admin = /\brequireAdmin\b/.test(parsed.args);
    const authed = /\b(?:extractJWT|authenticateUser|requireAuth)\b/.test(parsed.args);
    mounts.push({ prefix: `/api/v1${parsed.prefix}`, file, admin, authed });
    mounts.push({ prefix: `/api${parsed.prefix}`, file, admin, authed });
  }
  // direct app mounts
  for (const raw of scanUseCalls('app')) {
    const parsed = useArgs(raw);
    if (!parsed) continue;
    const idMatch = parsed.args.match(/(\w+)\s*$/);
    const file = idMatch && imports.get(idMatch[1]);
    if (file) mounts.push({ prefix: parsed.prefix, file, direct: true, admin: /\brequireAdmin\b/.test(parsed.args), authed: /\b(?:extractJWT|authenticateUser|requireAuth)\b/.test(parsed.args) });
  }
  // app.use('/api/v1', apiV1Router) and app.use('/api', apiV1Router)
  const v1Aliases = [];
  for (const m of loader.matchAll(/app\.use\('(\/api(?:\/v1)?)',\s*apiV1Router\)/g)) v1Aliases.push(m[1]);

  // parse each mounted route file (incluye sub-routers anidados:
  // router.use('/sub', subRouter) dentro del archivo — ej. dashboard/index.ts
  // → /carbon → carbon-stats.ts. Sin recursion esas rutas quedaban invisibles
  // y sus endpoints se marcaban "missing backend"/"uncalled" siendo FP).
  // Receiver whitelist: solo objetos que pueden ser routers Express.
  // Sin esto, Promise.all([...]), axios.get() y Map/Cache.get() generaban
  // rutas fantasma ("ALL /api/agro/id, name" desde .select('id, name')).
  const ROUTER_RE = /^(?:app|adminApp|freshApp|[A-Za-z_]*[Rr]outer)$/;
  const isRouterCall = (recv) => ROUTER_RE.test(recv);

  const extractRoutes = (src, prefix, file, mountAdmin, mountAuthed) => {
    // Surface del router: mount admin > auth del router (requireAuthDevBypass
    // / requireAdmin inline) > auth del mount > público. Heurística de
    // triage, no reemplazo de la auth real.
    const fileAdmin = /\brequireAdmin\b|role\s*!==?\s*'admin'/.test(src);
    const fileAuth = /\brequireAuthDevBypass\b|\bextractJWT\b|\bauthenticateUser\b/.test(src);
    const surface = mountAdmin || fileAdmin ? 'admin'
      : mountAuthed || fileAuth ? 'user'
      : 'public';
    const push = (method, p) => routes.push({ method, path: join(prefix, p), file: rel(file), surface });
    // whole-src: los handlers suelen ser multilínea (router.post(\n '/path', ...))
    for (const m of src.matchAll(/([A-Za-z_$.]+)\.(get|post|put|delete|patch|all|use)\(\s*(?:\/\/[^\n]*\n\s*)*\[([^\]]+)\]/g)) {
      if (!isRouterCall(m[1])) continue;
      // array de paths: router.post(['/a', '/b'], ...)
      const method = m[2].toUpperCase();
      for (const pm of m[3].matchAll(/['"`]([^'"`]+)['"`]/g)) {
        if (pm[1].includes('${')) continue;
        push(method, pm[1]);
      }
    }
    for (const m of src.matchAll(/([A-Za-z_$.]+)\.(get|post|put|delete|patch|all|use)\(\s*['"`]([^'"`]+)['"`]/g)) {
      if (!isRouterCall(m[1])) continue;
      const method = m[2].toUpperCase();
      let p = m[3];
      if (p.includes('${')) continue; // dynamic, skip
      push(method, p);
    }
    // .route('/x').post(...) / .route('/x').get(...)
    for (const m of src.matchAll(/\.route\(\s*['"`]([^'"`]+)['"`]\s*\)\s*\.(get|post|put|delete|patch|all)\s*\(/g)) {
      const p = m[1];
      if (p.includes('${')) continue;
      push(m[2].toUpperCase(), p);
    }
  };

  const queue = mounts.map((m) => ({ prefix: m.prefix, file: m.file, depth: 0, admin: m.admin, authed: m.authed }));
  const seenFiles = new Set();
  while (queue.length) {
    const { prefix, file, depth, admin: mountAdmin, authed: mountAuthed } = queue.shift();
    if (seenFiles.has(file + '|' + prefix)) continue;
    seenFiles.add(file + '|' + prefix);
    const src = read(file);
    if (!src) continue;
    extractRoutes(src, prefix, file, mountAdmin, mountAuthed);
    if (depth >= 3) continue;
    // imports relativos del archivo (./x.js → ./x.ts en el mismo dir)
    // Default imports y named imports ({ a, b as c }) — las factories de
    // sub-routers agro se importan con named import.
    const subImports = new Map();
    const registerImport = (localName, spec, hit) => {
      if (localName && hit) subImports.set(localName, hit);
    };
    for (const m of src.matchAll(/import\s+(\w+)\s+from\s+'(\.[^']+)'/g)) {
      const base = path.resolve(path.dirname(file), m[2].replace(/\.js$/, '.ts'));
      const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')];
      const hit = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
      registerImport(m[1], m[2], hit);
    }
    for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s+'(\.[^']+)'/g)) {
      const base = path.resolve(path.dirname(file), m[2].replace(/\.js$/, '.ts'));
      const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')];
      const hit = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
      if (!hit) continue;
      for (const part of m[1].split(',')) {
        const local = part.trim().split(/\s+as\s+/).pop()?.trim();
        registerImport(local, m[2], hit);
      }
    }
    for (const m of src.matchAll(/\.use\(\s*([\s\S]*?)\)\s*;/g)) {
      const args = m[1];
      // Prefijo opcional: router.use('/sub', subRouter)
      let sub = '';
      let rest = args;
      const strMatch = args.match(/^\s*['"`]([^'"`]+)['"`]\s*,?/);
      if (strMatch) {
        sub = strMatch[1];
        rest = args.slice(strMatch[0].length);
      }
      if (sub === '/' || sub.includes('${')) continue;
      // Router expr: factory call (createXRouter(...)) o identificador al final.
      const callMatch = rest.match(/([A-Za-z_]\w*)\s*\([\s\S]*\)\s*$/);
      const idMatch = rest.match(/([A-Za-z_]\w*)\s*$/);
      const name = callMatch?.[1] ?? idMatch?.[1];
      const subFile = name && subImports.get(name);
      if (subFile && fs.existsSync(subFile)) {
        queue.push({
          prefix: join(prefix, sub), file: subFile, depth: depth + 1,
          admin: mountAdmin || /\brequireAdmin\b/.test(args),
          authed: mountAuthed || /\b(?:extractJWT|authenticateUser|requireAuth)\b/.test(args),
        });
      }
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
  // Wrappers custom del frontend: authenticatedFetch/authenticatedDownload/
  // request viven en landing-next/src/lib/api.ts — sin ellos ~250 calls
  // literales /api/* quedaban invisibles y sus rutas Express se marcaban
  // "uncalled" siendo falso positivo masivo (+1130 entre 2026-11-18 y 12-01).
  const re = /(?:fetch|axios\.(?:get|post|put|delete|patch)|apiFetch|apiClient\.(?:get|post)|authenticatedFetch|authenticatedDownload|request)\s*\(\s*(?:buildApiUrl\s*\(\s*)?[`'"]([^`'"]+)[`'"]/g;
  // request(method, path, ...) — wrapper custom de landing-next/src/lib/api.ts:
  // el path es el SEGUNDO argumento ('GET', '/api/...'). Sin este patrón todos
  // los calls de api.ts (swarmApi, kycApi, etc.) eran invisibles → rutas vivas
  // marcadas "uncalled" (falso positivo masivo en el triage 2026-12-08).
  const reMethodPath = /\brequest(?:<[^>\n]*>)?\s*\(\s*['"](?:GET|POST|PUT|DELETE|PATCH|HEAD)['"]\s*,\s*(?:buildApiUrl\s*\(\s*)?[`'"]([^`'"]+)[`'"]/g;
  // fetch(buildApiUrl(KEYS_URL)) / authenticatedFetch(buildApiUrl(MY_PATH)) —
  // el path llega como IDENTIFICADOR, no literal. Se resuelve contra las
  // const/let string del MISMO archivo (`const KEYS_URL = '/api/v1/...'`).
  // Sin esto landingContent (7), landingIntelligence (10) y tasacionKeys (6)
  // figuraban "uncalled" siendo llamados por useLandingContent/useConcierge.
  const reWrappedIdent = /(?:fetch|authenticatedFetch|authenticatedDownload|apiFetch)\s*\(\s*buildApiUrl\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)/g;
  for (const f of files) {
    const src = read(f);
    // mapa de constantes de path definidas en el archivo
    const constPaths = new Map();
    for (const cm of src.matchAll(/(?:const|let)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*string)?\s*=\s*[`'"](\/api\/[^`'"]+)[`'"]/g)) {
      constPaths.set(cm[1], cm[2]);
    }
    const pushPath = (p) => {
      if (!p) return;
      if (!p.startsWith('/api') && !p.startsWith('/graphql') && !p.startsWith('/broadcast')) return;
      let q = p;
      if (q.includes('${')) {
        // Template dinámico: truncar al último '/' antes de ${ — el call
        // queda como prefijo del namespace (/api/v1/kyc/tier${x}-submit →
        // /api/v1/kyc/). pathMatches ya trata call más corto que route como
        // uso de base-URL, así que el segmento '/kyc/' matchea '/kyc/tier1-submit'.
        const cut = q.indexOf('${');
        const slash = q.lastIndexOf('/', cut);
        q = slash > 0 ? q.slice(0, slash + 1) : q.slice(0, cut);
      }
      if (!calls.has(q)) calls.set(q, []);
      calls.get(q).push(rel(f));
    };
    for (const m of src.matchAll(re)) pushPath(m[1]);
    for (const m of src.matchAll(reMethodPath)) pushPath(m[1]);
    for (const m of src.matchAll(reWrappedIdent)) pushPath(constPaths.get(m[1]));
  }
  return calls;
}

// ─── A2b) Callers de infraestructura ─────────────────────────────────────────
// Rutas /api/* invocadas desde fuera del frontend: server/ (routes que se
// llaman entre sí, services), scripts/, tests/, e2e/, device-agent/, .agents/
// y crates Rust (callbacks, healthchecks). Sin este segundo mapa, el conteo
// "uncalled" se infla con consumidores legítimos no-frontend (F.P. documentado
// en squareness-checks-deepdive 2026-12-02).
function parseInfraCalls() {
  const calls = new Map(); // path -> [files]
  const exts = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.rs'];
  const dirs = [
    'server', 'scripts', 'tests', 'e2e', 'device-agent', '.agents',
    'rust-sidecar', 'rust-sidecar-core', 'rust-autonomous-sidecar',
    'rust-media-sidecar', 'rust-prediction-sidecar', 'rust-game-dev-sidecar',
    'rust-dev-core-gateway', 'rust-llm-sidecar', 'rust-shared-modules',
  ].map((d) => path.join(ROOT, d));
  const files = dirs.flatMap((d) => walk(d, exts));
  // Cualquier string literal '/api/...' en código de infra cuenta como uso.
  const re = /['"`](\/api\/[^'"`\s]{2,160})['"`]/g;
  for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(re)) {
      let p = m[1];
      if (p.includes('${')) {
        const cut = p.indexOf('${');
        const slash = p.lastIndexOf('/', cut);
        p = slash > 0 ? p.slice(0, slash + 1) : p.slice(0, cut);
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
  // Wildcard final de route ('/api/v1/game-dev/*' de router.all('/*')) matchea
  // CUALQUIER profundidad bajo el prefijo — no solo un segmento.
  if (bs.length > 0 && bs[bs.length - 1] === '*') {
    const base = bs.slice(0, -1);
    return as.length >= base.length && base.every((seg, i) => segEq(seg, as[i]));
  }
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

// ─── A3b) Next.js rewrites (next.config) — /api/* proxied a sidecars ──────
// Un fetch('/api/llm/chat') puede estar wireado vía rewrite de Next
// (source → destination sidecar), no vía route handler ni Express.
// Sin esto el check frontend→backend marca falsos positivos.

function parseNextRewrites() {
  const dir = path.join(ROOT, 'landing-next');
  const files = walk(dir, ['next.config.ts', 'next.config.js', 'next.config.mjs']).filter(
    (f) => path.dirname(f) === dir
  );
  const sources = [];
  for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(/source:\s*['"`]([^'"`]+)['"`]/g)) {
      sources.push({ method: 'REWRITE', path: m[1], file: rel(f) });
    }
  }
  return sources;
}

// ─── B) Rust sidecar routes + Express proxies ────────────────────────────────

function parseRustRoutes() {
  const perSidecar = {};
  for (const sc of SIDECARS) {
    const dir = path.join(ROOT, sc, 'src');
    const files = walk(dir, ['.rs']);
    const routes = new Set();
    const fileInfo = new Map(); // relFile -> scanActixFile(src)

    for (const f of files) {
      fileInfo.set(rel(f), scanActixFile(read(f)));
    }

    const addRoute = (p) => { if (p && !p.includes('${')) routes.add(p); };

    for (const [r, info] of fileInfo) {
      // main.rs/lib.rs y src/bin/* son entry points (bins son binarios
      // separados con sus propias rutas — p.ej. ws-server /broadcast).
      const isEntry = r.endsWith('main.rs') || r.endsWith('lib.rs') || r.includes('/bin/');
      for (const p of info.abs) {
        // Scope absoluto (/api/...) es canónico desde cualquier archivo;
        // scopes relativos solo cuentan desde main/lib.
        if (isEntry || p.startsWith('/api')) addRoute(p);
      }
    }

    // Resolver .configure(mod::path) con el scope acumulado en el call site.
    for (const [, info] of fileInfo) {
      for (const call of info.configureCalls) {
        const target = resolveConfigureFile(sc, call.modPath, fileInfo, path.join(ROOT, sc, 'src'));
        if (!target) continue;
        const tInfo = fileInfo.get(target);
        if (!tInfo) continue;
        for (const p of [...tInfo.abs, ...tInfo.rel]) {
          if (p.startsWith('/api')) addRoute(p);
          else addRoute(join(call.prefix || '/', p));
        }
      }
    }

    // Resolver .service(api::mod::xxx_routes()) — mounts de Scope bajo un
    // scope acumulado (ej. scope("/api") → agent_routes() scope("/agent")
    // produce /api/agent/*). Sin esto las rutas de agent_routes eran
    // invisibles y el proxy Express salía "PROXY ROTO" siendo FP.
    for (const [, info] of fileInfo) {
      for (const call of info.serviceCalls) {
        const target = resolveConfigureFile(sc, call.modPath, fileInfo, path.join(ROOT, sc, 'src'));
        if (!target) continue;
        const tInfo = fileInfo.get(target);
        if (!tInfo) continue;
        for (const p of tInfo.abs) {
          if (p.startsWith('/api')) addRoute(p);
          else addRoute(join(call.prefix || '/', p));
        }
      }
    }

    // Axum/otros frameworks: atributos y resources (sin scope tracking).
    for (const f of files) {
      const src = read(f);
      for (const m of src.matchAll(/#\[(?:get|post|put|delete|patch|head|options)\("([^"]+)"\)\]/g)) routes.add(m[1]);
      for (const m of src.matchAll(/web::resource\(\s*"([^"]+)"/g)) routes.add(m[1]);
    }

    perSidecar[sc] = [...routes].sort();
  }
  return perSidecar;
}

/**
 * Scanner Actix-web consciente de scopes para un archivo .rs.
 * Devuelve { abs, rel, configureCalls }:
 *   abs: rutas .route() con prefijo de web::scope() acumulado (o sin scope)
 *   rel: cfg.route() dentro de fn configure (relativas al mount point)
 *   configureCalls: {prefix, modPath} en el punto del .configure()
 *
 * El scope stack se mantiene por profundidad de paréntesis: un scope queda
 * activo mientras el depth no baje del nivel donde fue declarado ni haya
 * ';' (fin de statement). Soporta scopes anidados.
 */
function scanActixFile(src) {
  const abs = new Set();
  const rel = new Set();
  const configureCalls = [];
  const serviceCalls = []; // .service(api::mod::xxx_routes()) — mounts de Scope
  const scopes = []; // {prefix, depth}
  let depth = 0;
  let i = 0;
  const n = src.length;
  let in_str = false;
  let in_block = false;

  const scopeRe = /^web::scope\s*\(\s*"([^"]+)"\s*\)/;
  const routeRe = /^\.route\s*\(\s*"([^"]*)"/;
  const configureRe = /^\.configure\s*\(\s*([a-zA-Z_][\w:]*)/;
  const serviceRe = /^\.service\s*\(\s*([a-zA-Z_][\w:]*)/;

  while (i < n) {
    const c = src[i];

    // Strings y comentarios no aportan rutas ni cuentan paréntesis.
    if (in_block) {
      if (c === '*' && src[i + 1] === '/') { in_block = false; i += 2; continue; }
      i++; continue;
    }
    if (in_str) {
      if (c === '\\') { i += 2; continue; }
      if (c === '"') in_str = false;
      i++; continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i);
      i = nl === -1 ? n : nl + 1;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') { in_block = true; i += 2; continue; }
    if (c === '"') { in_str = true; i++; continue; }

    if (c === '(') { depth++; i++; continue; }
    if (c === ')') {
      depth--;
      while (scopes.length && depth < scopes[scopes.length - 1].depth) scopes.pop();
      i++; continue;
    }
    if (c === ';') {
      // Fin de statement: mata scopes declarados a este nivel o más
      // profundo. Un ';' dentro de un closure (depth mayor) NO debe
      // limpiar scopes externos — era la causa de scopes perdidos.
      while (scopes.length && scopes[scopes.length - 1].depth >= depth) scopes.pop();
      i++; continue;
    }

    const rest = src.slice(i);
    let m;
    if ((m = scopeRe.exec(rest))) {
      const full = scopes.map((s) => s.prefix).join('') + m[1];
      scopes.push({ prefix: m[1], depth });
      abs.add(full); // el scope root también es addressable (.route(""))
      i += m[0].length;
      continue;
    }
    if ((m = configureRe.exec(rest))) {
      configureCalls.push({ prefix: scopes.map((s) => s.prefix).join(''), modPath: m[1] });
      depth++; // '(' de .configure( salteado por el match
      i += m[0].length;
      continue;
    }
    if ((m = serviceRe.exec(rest))) {
      // .service(web::scope(...)) es scope inline — no es un mount por path;
      // solo paths tipo api::mod::xxx_routes() cuentan como serviceCall.
      if (!/^web::/.test(m[1]) && m[1].includes('::')) {
        serviceCalls.push({ prefix: scopes.map((s) => s.prefix).join(''), modPath: m[1] });
        depth++; // '(' de .service( salteado por el match
        i += m[0].length;
        continue;
      }
      // sino: seguir scaneando normal (i++ abajo)
    }
    if ((m = routeRe.exec(rest))) {
      // receiver: palabra antes del '.'
      const before = src.slice(Math.max(0, i - 20), i);
      const recv = before.match(/(\w+)\s*$/)?.[1];
      const p = m[1];
      depth++; // '(' de .route( salteado por el match
      if (recv === 'cfg' && !p.startsWith('/api')) {
        rel.add(p); // cfg.route() relativo → depende del mount point
      } else {
        // Rutas absolutas (/api/...) son canónicas aunque el receiver sea cfg
        abs.add(scopes.map((s) => s.prefix).join('') + p);
      }
      i += m[0].length;
      continue;
    }
    i++;
  }
  return { abs, rel, configureCalls, serviceCalls };
}

/**
 * Resuelve `api::mod::configure` / `crate::api::configure_x` a un archivo .rs.
 * Sigue `pub use X::configure as name` / `pub use X::*` en mod.rs cuando el
 * último segmento no es un módulo (re-exports tipo api/mod.rs).
 */
function resolveConfigureFile(sc, modPath, fileInfo, srcDir) {
  const segs = modPath.split('::').filter(Boolean);
  if (segs.length && (segs[0] === sc || segs[0].startsWith('rust_'))) segs.shift();
  const fnName = segs.pop();
  if (!segs.length) return null;

  const candidates = [
    path.join(srcDir, ...segs) + '.rs',
    path.join(srcDir, ...segs, 'mod.rs'),
  ];
  for (const f of candidates) {
    if (fileInfo.has(rel(f))) return rel(f);
  }
  // re-export: <segs>/mod.rs tiene `pub use X::configure as fnName` o `pub use X::*`
  for (const f of candidates) {
    const src = read(f);
    if (!src) continue;
    const um =
      src.match(new RegExp(`pub use (\\w+)::\\w+ as ${fnName}\\b`)) ||
      src.match(/pub use (\w+)::\*/);
    if (um) {
      const modFile = path.join(path.dirname(f), um[1] + '.rs');
      if (fileInfo.has(rel(modFile))) return rel(modFile);
    }
  }
  return null;
}

const ENV_TO_PORT = {
  RUST_PREDICTION_SIDECAR_URL: 8087,
  RUST_AUTONOMOUS_SIDECAR_URL: 8084,
  RUST_SIDECAR_URL: 8080,
  RUST_SIDECAR_URL_CLEAN: 8080,
  RUST_SIDECAR_CORE_URL: 8091,
  RUST_MEDIA_SIDECAR_URL: 8083,
  RUST_GAME_DEV_SIDECAR_URL: 8090,
  DEV_CORE_GATEWAY_URL: 4040,
  BATTERY_URL: 8087,
};

function parseProxies() {
  // returns { sidecarDir -> {paths:Set, files:Set} }
  // Atribución path→puerto: un mismo archivo puede proxear a varios
  // sidecars (p.ej. content-generation.ts → :8087 y :8083); atribuir todos
  // los paths a todos los puertos generaba falsos "missing" masivos.
  const proxies = {};
  const files = walk(path.join(ROOT, 'server', 'routes'), ['.ts'])
    .filter((f) => !/\.(test|spec)\.ts$/.test(f));
  files.push(path.join(ROOT, 'server', 'index.ts'));

  const addHit = (port, p, file) => {
    const sc = Object.entries(SIDECAR_PORTS).find(([, pp]) => pp === port)?.[0];
    if (!sc || !p || !p.startsWith('/')) return;
    if (!proxies[sc]) proxies[sc] = { paths: new Set(), files: new Set() };
    proxies[sc].paths.add(p.split('?')[0]);
    proxies[sc].files.add(rel(file));
  };

  for (const f of files) {
    const src = read(f);
    if (!src) continue;

    // Puertos que el archivo puede alcanzar (para helpers genéricos).
    const localPorts = new Set();
    for (const m of src.matchAll(/process\.env\.(\w+)/g)) {
      if (ENV_TO_PORT[m[1]]) localPorts.add(ENV_TO_PORT[m[1]]);
    }
    for (const m of src.matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})/g)) {
      localPorts.add(Number(m[1]));
    }
    if (!localPorts.size) continue;

    // 1) Templates `${VAR}/path` y `${VAR}${path}` — el path queda atribuido
    //    al sidecar de ESA variable, no a todos los del archivo.
    for (const m of src.matchAll(/`\$\{(\w+)\}([^`'"\\]*)`/g)) {
      const port = ENV_TO_PORT[m[1]];
      if (port) addHit(port, m[2], f);
    }
    // 2) URLs literales http://host:port/path — solo si hay contexto de
    //    fetch/axios/request en los ~80 chars previos (evita strings en
    //    respuestas JSON, tests y docs).
    for (const m of src.matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})(\/[^'"`\s)]*)/g)) {
      const ctx = src.slice(Math.max(0, m.index - 80), m.index);
      if (/fetch|axios|got|request|undici|proxy|sidecar/i.test(ctx)) {
        addHit(Number(m[1]), m[2], f);
      }
    }
    // 3) Helpers genéricos proxyToSidecar/proxyToRustX('/path') — si el
    //    archivo apunta a un solo sidecar es inequívoco; si hay varios,
    //    se atribuye a todos (ambiguo, mejor sobre-que-sub estimar).
    for (const m of src.matchAll(/proxyTo(?:Sidecar|Rust\w*)\(\s*[`'"]([^`'"]+)[`'"]/g)) {
      const p = m[1];
      if (localPorts.size === 1) addHit([...localPorts][0], p, f);
      else for (const port of localPorts) addHit(port, p, f);
    }
    // 4) Helpers de proxy con firma (method, path, ...) — p.ej.
    //    proxySubagentRequest('get', '/api/v1/...') en subagents.ts o
    //    rustBridge.proxyAgentRequest('GET', '/api/agent/...') en agent.ts.
    //    Sin este patrón todos los proxies "locales" salían como rutas
    //    Rust nunca proxied (falsos positivos masivos en :8084/:8080).
    //    Mismo criterio de atribución que (3).
    for (const m of src.matchAll(/([\w.]*proxy\w*request)\(\s*['"](?:get|post|put|patch|delete)['"]\s*,\s*[`'"]([^`'"]+)[`'"]/gi)) {
      const p = m[2];
      const helper = m[1].toLowerCase();
      // proxySubagentRequest apunta siempre al pool del sidecar
      // autónomo (:8084 blue/green) — el archivo también proxea al
      // monolito :8080 (nervio/handoff), así que el fallback ambiguo
      // de (3) generaría falsos "PROXY ROTO" en :8080.
      if (helper.includes('subagent')) {
        addHit(8084, p, f);
        continue;
      }
      if (localPorts.size === 1) addHit([...localPorts][0], p, f);
      else for (const port of localPorts) addHit(port, p, f);
    }
  }
  return proxies;
}

// ─── C) Rust module orphans ──────────────────────────────────────────────────

// Quita bloques `#[cfg(test)]` antes de buscar pub items: los tests
// contienen fixtures con `pub fn ...` dentro de strings raw (p.ej.
// improvement_discovery_agent.rs) que el regex contaba como items
// huérfanos reales. Brace-matching simple — los strings de test suelen
// tener llaves balanceadas; si no, el balanceo igual corta en el primer
// `}` que cierre el módulo.
function stripCfgTest(src) {
  let out = src;
  for (;;) {
    const idx = out.indexOf('#[cfg(test)]');
    if (idx === -1) return out;
    const brace = out.indexOf('{', idx);
    const semi = out.indexOf(';', idx);
    const eol = out.indexOf('\n', idx);
    if (brace === -1 || (semi !== -1 && semi < brace)) {
      // #[cfg(test)] sobre ítem sin cuerpo de bloque (fn/const/use):
      // puede venir seguido de otro atributo — cortar hasta el próximo
      // `#[` o fin de línea, lo que ocurra primero.
      const nextAttr = out.indexOf('#[', idx + 4);
      const cut = [eol === -1 ? out.length : eol, nextAttr === -1 ? out.length : nextAttr]
        .filter((n) => n > idx)
        .sort((a, b) => a - b)[0];
      out = out.slice(0, idx) + out.slice(cut);
      continue;
    }
    let depth = 0;
    let end = -1;
    for (let i = brace; i < out.length; i++) {
      if (out[i] === '{') depth++;
      else if (out[i] === '}') {
        depth--;
        if (depth === 0) { end = i + 1; break; }
      }
    }
    if (end === -1) return out.slice(0, idx);
    out = out.slice(0, idx) + ' '.repeat(end - idx) + out.slice(end);
  }
}

function parseRustOrphans() {
  const report = {};
  for (const sc of SIDECARS) {
    const srcDir = path.join(ROOT, sc, 'src');
    if (!fs.existsSync(srcDir)) continue;
    const allRs = walk(srcDir, ['.rs']);
    const mainSrc = read(path.join(srcDir, 'main.rs'));
    const libSrc = read(path.join(srcDir, 'lib.rs'));
    const wiredSrc = mainSrc + '\n' + libSrc;

    // collect pub items per file + identifiers por archivo (referencias reales)
    const items = []; // {name, file}
    const fileTexts = []; // {file, idents:Set, counts:Map} — una pasada, lookup O(1)
    const IDENT_RE = /\b[A-Za-z_]\w{3,}\b/g;
    for (const f of allRs) {
      const srcRaw = read(f);
      const src = stripCfgTest(srcRaw);
      const relF = rel(f);
      for (const m of src.matchAll(/pub\s+(?:async\s+)?(?:struct|enum|fn|trait|type)\s+(\w+)/g)) {
        items.push({ name: m[1], file: relF });
      }
      const idents = new Set();
      const counts = new Map();
      for (const m of srcRaw.matchAll(IDENT_RE)) {
        idents.add(m[0]);
        counts.set(m[0], (counts.get(m[0]) || 0) + 1);
      }
      fileTexts.push({ file: relF, idents, counts });
    }
    // Un item está wireado si su nombre aparece en OTRO archivo del crate,
    // o si se usa dentro de su propio archivo más allá de la definición
    // (p.ej. handlers registrados con `.to(handler)` / `web::to(handler)` en
    // el mismo módulo — antes contaban como huérfanos aunque estén montados).
    // Antes solo se buscaba en main.rs/lib.rs → todo pub item usado vía
    // `crate::mod::Item` por otros módulos contaba como huérfano (~7782 FP).
    const orphans = [];
    const wired = [];
    const seen = new Set();
    for (const it of items) {
      if (it.name.length < 4 || seen.has(it.name)) continue;
      seen.add(it.name);
      const isWired = fileTexts.some((ft) =>
        ft.file !== it.file
          ? ft.idents.has(it.name)
          : (ft.counts.get(it.name) || 0) >= 2
      );
      if (isWired) wired.push(it);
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

// Quita comentarios de código fuente (// línea y /* bloque */) sin tocar
// strings: el guard exige que el char previo a `//` no sea :, comilla,
// backtick ni backslash — así `http://` dentro de un string no se come
// el resto de la línea.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1');
}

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
    // Strip de comentarios antes de matchear: un comentario como
    // `// Match process.env.VAR_NAME` generaba un env_vars_missing falso.
    // El guard `[^:"'`\\]` evita comer `://` de URLs dentro de strings.
    const code = stripComments(src);
    // Un solo match por ocurrencia: el default es un grupo opcional.
    // OJO: no separar en dos regex (uno con `|| default` y otro con
    // `(?!\s*\|\|)`): el lookahead negativo hace backtracking sobre el
    // nombre greedily capturado y produce fantasma truncados
    // (`RUST_SIDECAR_URL` → `RUST_SIDECAR_UR`) que inflan env_vars_missing.
    // `??` (nullish coalescing) también es default válido — scripts/demo
    // lo usa (`process.env.X ?? 60`) y el audit lo marcaba missing falso.
    for (const m of code.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)(\s*(?:\|\||\?\?)\s*[^\s,;)]+)?/g)) {
      add(m[1], f, 'node', m[2] !== undefined);
    }
    for (const m of code.matchAll(/process\.env\[['"]([A-Z][A-Z0-9_]+)['"]\]/g)) add(m[1], f, 'node', false);
    for (const m of code.matchAll(/import\.meta\.env\.([A-Z][A-Z0-9_]+)(\s*\|\|\s*[^\s,;)]+)?/g)) {
      add(m[1], f, 'vite', m[2] !== undefined);
    }
  }

  // rust env::var / var_os
  const rustFiles = SIDECARS.flatMap((sc) => walk(path.join(ROOT, sc, 'src'), ['.rs']));
  for (const f of rustFiles) {
    const src = stripComments(read(f));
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
  const nextRewrites = parseNextRewrites();
  const allBackendRoutes = [...expressRoutes, ...nextApiRoutes, ...nextRewrites];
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
  // ALIAS DEDUP: apiV1Router está montado en /api/v1 Y /api → cada endpoint
  // se emite dos veces. Una llamada a /api/v1/foo matchea la variante v1 y
  // dejaba la gemela /api/foo como "uncalled" (inflaba ~2x el conteo con
  // duplicados semánticos). Se agrupan por clave sin /v1: si UNA variante
  // tiene caller, el grupo entero está llamado.
  const semKey = (r) => r.method + '|' + r.path.replace(/^\/api\/v1\//, '/api/');
  const routeGroups = new Map(); // semKey -> [route]
  for (const r of expressRoutes) {
    const k = semKey(r);
    if (!routeGroups.has(k)) routeGroups.set(k, []);
    routeGroups.get(k).push(r);
  }
  const calledPrefixes = new Set();
  const calledGroups = new Set();
  for (const r of expressRoutes) {
    for (const [callPath] of frontendCalls) {
      if (pathMatches(callPath, r.path) || pathMatches(r.path, callPath)) {
        calledPrefixes.add(r.path);
        calledGroups.add(semKey(r));
        break;
      }
    }
  }
  // propagar el estado llamado al grupo completo (gemelos /api y /api/v1)
  for (const r of expressRoutes) {
    if (calledGroups.has(semKey(r))) calledPrefixes.add(r.path);
  }
  const uncalled = expressRoutes.filter((r) => !calledPrefixes.has(r.path));

  // Mesma medición pero contando TAMBIÉN callers de infraestructura
  // (scripts, tests, sidecars Rust, device-agent). Es la señal justa para
  // "ruta realmente muerta"; la de arriba queda como "sin caller frontend".
  const infraCalls = parseInfraCalls();
  const calledAnywherePrefixes = new Set(calledPrefixes);
  const calledAnywhereGroups = new Set(calledGroups);
  for (const [callPath] of infraCalls) {
    for (const r of expressRoutes) {
      if (pathMatches(callPath, r.path) || pathMatches(r.path, callPath)) {
        calledAnywherePrefixes.add(r.path);
        calledAnywhereGroups.add(semKey(r));
        break;
      }
    }
  }
  for (const r of expressRoutes) {
    if (calledAnywhereGroups.has(semKey(r))) calledAnywherePrefixes.add(r.path);
  }
  const uncalledAnywhere = expressRoutes.filter(
    (r) => !calledAnywherePrefixes.has(r.path)
  );

  // Tercer nivel: separar "sin caller" en infra conocida (health probes,
  // metrics, openapi — consumidos por monitores externos, no por código) y
  // mounts wildcard (routers montados por prefijo, sus sub-rutas sí tienen
  // callers) de candidatas a revisión real.
  const INFRA_PATH_RE =
    /\/(health|healthz|live|ready|readyz|metrics|salud|ping|version|openapi\.json|broadcast)$/i;
  const isInfraUncalled = (r) =>
    INFRA_PATH_RE.test(r.path) || r.path.includes('*');
  const uncalledInfra = uncalledAnywhere.filter(isInfraUncalled);
  const uncalledReview = uncalledAnywhere.filter((r) => !isInfraUncalled(r));

  // Superficies: conteo por surface (admin/user/public) para que el triage
  // separe "muerta real" de "superficie interna legítima sin caller frontend".
  const bySurface = {};
  for (const r of expressRoutes) {
    bySurface[r.surface || 'unknown'] = (bySurface[r.surface || 'unknown'] || 0) + 1;
  }
  const uncalledBySurface = {};
  for (const r of uncalledAnywhere) {
    const s = r.surface || 'unknown';
    uncalledBySurface[s] = (uncalledBySurface[s] || 0) + 1;
  }

  // B) proxy analysis
  const proxyReport = {};
  for (const sc of SIDECAR_PORTS && Object.keys(SIDECAR_PORTS)) {
    const rust = new Set(rustRoutes[sc] || []);
    const prox = proxies[sc]?.paths || new Set();
    // Proxied paths con template `${var}`: matchear por prefijo estático.
    // Params actix `{id}`/`:id`/express `:id` cuentan como wildcard por segmento.
    const segParam = (s) => /^[:{]/.test(s) || s.includes('${');
    const proxyMatch = (p, rp) => {
      const a = p.split('?')[0].replace(/\/+$/, '').split('/').filter(Boolean);
      const b = rp.split('?')[0].replace(/\/+$/, '').split('/').filter(Boolean);
      if (a.length !== b.length) return false;
      return b.every((seg, i) => segParam(seg) || segParam(a[i]) || seg === a[i]);
    };
    const proxiedMissing = [...prox].filter((p) => {
      if (p.includes('${')) {
        const prefix = p.slice(0, p.indexOf('${'));
        return ![...rust].some((rp) => rp.startsWith(prefix) || proxyMatch(prefix, rp));
      }
      return !rust.has(p) && ![...rust].some((rp) => proxyMatch(p, rp) || rp.endsWith(p) || p.endsWith(rp));
    });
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
      express_routes_uncalled_anywhere: uncalledAnywhere.length,
      express_routes_uncalled_infra: uncalledInfra.length,
      express_routes_uncalled_review: uncalledReview.length,
      infra_api_call_sites: infraCalls.size,
      express_routes_by_surface: bySurface,
      express_routes_uncalled_by_surface: uncalledBySurface,
      env_vars_missing: env.missing.length,
      env_vars_default_only: env.with_default_only.length,
      rust_orphan_items_total: Object.values(orphans).reduce((a, b) => a + b.orphan_count, 0),
    },
    express_routes: expressRoutes,
    next_api_routes: nextApiRoutes,
    next_rewrites: nextRewrites,
    frontend_missing_endpoints: missingEndpoints,
    express_uncalled_routes: uncalled.slice(0, 300),
    express_uncalled_routes_anywhere: uncalledAnywhere,
    express_uncalled_infra: uncalledInfra,
    express_uncalled_review: uncalledReview,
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
  L.push(`| Rutas Express sin caller en NINGÚN código | ${s.express_routes_uncalled_anywhere} |`);
  L.push(
    `| ↳ de esas: infra conocida (health/metrics/mounts) | ${s.express_routes_uncalled_infra} |`
  );
  L.push(`| ↳ candidatas a revisión (posible dead code) | ${s.express_routes_uncalled_review} |`);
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
