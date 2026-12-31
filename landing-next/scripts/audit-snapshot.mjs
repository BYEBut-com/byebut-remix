import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const IGNORE_DIRS = new Set([
  'node_modules',
  '.next',
  '.git',
  'dist',
  'build',
  'out',
  '.turbo',
  'coverage',
  'audit',
  '_attic',
]);
const SOURCE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);

function walkFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else if (SOURCE_EXTS.has(path.extname(entry.name))) {
      acc.push(full);
    }
  }
  return acc;
}

function toPosix(p) {
  return path.relative(ROOT, p).split(path.sep).join('/');
}

function detectRoute(relFile) {
  const isDashboard = /dashboard|cockpit|audit|analytics|admin/i.test(relFile);

  const appMatch = relFile.match(/^(?:src\/)?app\/(.*)\/(page|route)\.(?:t|j)sx?$/);
  if (appMatch) {
    const seg = appMatch[1];
    const kind = appMatch[2] === 'route' ? 'api_route' : 'app_page';
    const rawRoute = kind === 'api_route' ? `/${seg}` : `/${seg}`;
    // Remove route groups like (auth)
    const cleaned = rawRoute.replace(/\/\([^/]+\)/g, '').replace(/\/+/g, '/');
    return {
      route: cleaned || '/',
      file: relFile,
      kind,
      is_dashboard: isDashboard,
    };
  }
  if (/^(?:src\/)?app\/page\.(?:t|j)sx?$/.test(relFile)) {
    return { route: '/', file: relFile, kind: 'app_page', is_dashboard: false };
  }
  return null;
}

function extractImports(content) {
  const found = new Set();
  const re = /(?:import\s+[\s\S]*?from\s+|require\()\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(content))) {
    found.add(m[1]);
  }
  return [...found].sort();
}

function extractEndpoints(content, relFile) {
  const calls = [];
  const pushUnique = (target, kind) => {
    if (!calls.some((c) => c.target === target && c.kind === kind)) {
      calls.push({ file: relFile, target, kind });
    }
  };

  for (const m of content.matchAll(/['"`](\/api\/[a-zA-Z0-9_\-/:?&=%]+)['"`]/g)) {
    pushUnique(m[1], 'api_path');
  }
  for (const m of content.matchAll(/\.from\(\s*['"`]([^'"`]+)['"`]\s*\)/g)) {
    pushUnique(m[1], 'supabase_from');
  }
  for (const m of content.matchAll(/\.rpc\(\s*['"`]([^'"`]+)['"`]/g)) {
    pushUnique(m[1], 'supabase_rpc');
  }
  for (const m of content.matchAll(/fetch\(\s*['"`](https?:\/\/[^'"`\s]+)['"`]/g)) {
    pushUnique(m[1], 'fetch_url');
  }
  return calls;
}

function resolveImport(fromRelFile, spec, allFilesSet) {
  let base = null;
  if (spec.startsWith('@/')) {
    base = path.posix.normalize(`src/${spec.slice(2)}`);
  } else if (spec.startsWith('.')) {
    base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRelFile), spec));
  } else {
    return null;
  }

  const candidates = [
    base,
    ...['.ts', '.tsx', '.js', '.jsx', '.mjs'].map((ext) => `${base}${ext}`),
    ...['.ts', '.tsx', '.js', '.jsx'].map((ext) => `${base}/index${ext}`),
  ];
  return candidates.find((c) => allFilesSet.has(c)) ?? null;
}

function main() {
  const scanRoot = fs.existsSync(SRC_DIR) ? SRC_DIR : ROOT;
  const files = walkFiles(scanRoot);
  const relFiles = files.map(toPosix).sort();
  const relFilesSet = new Set(relFiles);

  const routes = [];
  const allEndpointCalls = [];
  const rawNodes = new Map();
  const inboundCount = new Map();

  for (const rel of relFiles) inboundCount.set(rel, 0);

  for (const rel of relFiles) {
    const abs = path.join(ROOT, rel);
    const buf = fs.readFileSync(abs);
    const content = buf.toString('utf8');
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);

    const route = detectRoute(rel);
    if (route) routes.push(route);

    const imports = extractImports(content);
    const endpoints = extractEndpoints(content, rel);
    allEndpointCalls.push(...endpoints);

    rawNodes.set(rel, {
      bytes: buf.byteLength,
      hash,
      imports,
      endpoints: [...new Set(endpoints.map((e) => e.target))].sort(),
    });

    for (const spec of imports) {
      const target = resolveImport(rel, spec, relFilesSet);
      if (target) {
        inboundCount.set(target, (inboundCount.get(target) ?? 0) + 1);
      }
    }
  }

  const nodes = relFiles.map((rel) => {
    const info = rawNodes.get(rel);
    return {
      file: rel,
      bytes: info.bytes,
      sha256_prefix: info.hash,
      imports: info.imports,
      imported_by_count: inboundCount.get(rel) ?? 0,
      endpoints_consumed: info.endpoints,
    };
  });

  const orphanCandidates = nodes
    .filter(
      (n) =>
        n.imported_by_count === 0 &&
        !routes.some((r) => r.file === n.file) &&
        !/(?:layout|loading|error|not-found|template|middleware|config|test\.|spec\.|stories\.)/i.test(
          n.file
        )
    )
    .map((n) => n.file);

  const apiRoutes = new Set(routes.filter((r) => r.kind === 'api_route').map((r) => r.route));
  const consumedApiPaths = new Set(
    allEndpointCalls.filter((c) => c.kind === 'api_path').map((c) => c.target.split('?')[0])
  );
  const unconsumedApiRoutes = [...apiRoutes]
    .filter((r) => {
      // Exact match or dynamic route prefix match
      if (consumedApiPaths.has(r)) return false;
      const prefix = r.split('/[')[0];
      return ![...consumedApiPaths].some((c) => c === prefix || c.startsWith(`${prefix}/`));
    })
    .sort();

  const snapshot = {
    schema_version: '1.0.0',
    generated_at: new Date().toISOString(),
    source: 'static_ast_regex_scan',
    summary: {
      total_files: nodes.length,
      total_routes: routes.length,
      dashboard_routes: routes.filter((r) => r.is_dashboard).length,
      api_routes: apiRoutes.size,
      endpoint_calls_total: allEndpointCalls.length,
      orphan_component_candidates: orphanCandidates.length,
      unconsumed_api_routes: unconsumedApiRoutes.length,
    },
    routes: routes.sort((a, b) => a.route.localeCompare(b.route)),
    unconsumed_api_routes: unconsumedApiRoutes,
    orphan_candidates: orphanCandidates,
    endpoint_calls: allEndpointCalls,
    nodes,
  };

  const outDir = path.join(ROOT, 'audit');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'audit-snapshot.json');
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');

  console.log(
    `Snapshot escrito en ${toPosix(outPath)} (${nodes.length} archivos, ${routes.length} rutas, ${orphanCandidates.length} huérfanos candidatos, ${unconsumedApiRoutes.length} APIs sin match directo).`
  );
}

main();
