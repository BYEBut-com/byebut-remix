#!/usr/bin/env node
/**
 * Three-phase cleanup for Express routes that have no detected caller.
 *
 *   --auto    Mark only obvious dead-code candidates; never edits source files.
 *   --manual  Write a module-grouped report for human review.
 *   --ci      Refresh the wiring audit and block increases over the baseline.
 *
 * Node >= 18, no dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUDIT_SCRIPT = path.join(ROOT, 'scripts', 'wiring-audit', 'audit-wiring.mjs');
const BASELINE_DEFAULT = path.join(ROOT, 'scripts', 'wiring-audit', 'orphan-baseline.json');

function usage() {
  process.stdout.write(`Usage: node scripts/wiring-audit/orphan-cleanup-strategy.mjs <mode> [options]

Modes:
  --auto                 Classify obvious dead-code candidates (no source edits)
  --manual               Write a route report grouped by module for human review
  --ci                   Refresh the audit and fail if uncalled-route count increases

Options:
  --audit <file>         Use an existing wiring audit JSON instead of refreshing
  --baseline <file>      Override the CI baseline JSON
  --output-dir <dir>     Override the generated report directory (auto/manual)
  --no-refresh           Use the latest existing dated audit report
  --help                 Show this help
`);
}

function parseArgs(argv) {
  let mode = null;
  let auditFile = null;
  let baselineFile = BASELINE_DEFAULT;
  let outputDir = path.join(ROOT, 'reports');
  let refresh = true;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (['--auto', '--manual', '--report', '--ci'].includes(arg)) {
      const selected = arg === '--auto' ? 'auto' : arg === '--ci' ? 'ci' : 'manual';
      if (mode && mode !== selected) throw new Error('Choose exactly one mode.');
      mode = selected;
      continue;
    }
    if (arg === '--mode') {
      const selected = argv[++i];
      if (!['auto', 'manual', 'ci'].includes(selected)) {
        throw new Error('--mode must be auto, manual, or ci.');
      }
      if (mode && mode !== selected) throw new Error('Choose exactly one mode.');
      mode = selected;
      continue;
    }
    if (arg === '--audit' || arg === '--baseline' || arg === '--output-dir') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a path.`);
      const resolved = path.resolve(ROOT, value);
      if (arg === '--audit') auditFile = resolved;
      if (arg === '--baseline') baselineFile = resolved;
      if (arg === '--output-dir') outputDir = resolved;
      continue;
    }
    if (arg === '--no-refresh') {
      refresh = false;
      continue;
    }
    throw new Error(`Unknown option: ${arg}`);
  }

  if (!mode) throw new Error('Choose --auto, --manual, or --ci.');
  return { mode, auditFile, baselineFile, outputDir, refresh };
}

function latestAuditFile() {
  const reportsDir = path.join(ROOT, 'reports');
  if (!fs.existsSync(reportsDir)) throw new Error('reports/ does not exist; run the wiring audit first.');
  const dated = fs.readdirSync(reportsDir)
    .filter((name) => /^wiring-audit-\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .sort();
  if (!dated.length) throw new Error('No dated wiring audit found in reports/.');
  return path.join(reportsDir, dated.at(-1));
}

function runAudit() {
  process.stdout.write('→ Refreshing wiring audit...\n');
  execFileSync(process.execPath, [AUDIT_SCRIPT], {
    cwd: ROOT,
    stdio: ['ignore', 'ignore', 'inherit'],
    timeout: 300_000,
  });
}

function loadAudit(file, requireDetails) {
  if (!fs.existsSync(file)) throw new Error(`Audit file not found: ${path.relative(ROOT, file)}`);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Could not parse audit JSON at ${path.relative(ROOT, file)}: ${error.message}`);
  }
  const audit = raw?.result && typeof raw.result === 'object' && !raw.summary ? raw.result : raw;
  const count = audit?.summary?.express_routes_uncalled_anywhere;
  if (!Number.isInteger(count) || count < 0) {
    throw new Error('Audit is missing summary.express_routes_uncalled_anywhere.');
  }
  const routes = audit.express_uncalled_routes_anywhere;
  if (requireDetails && !Array.isArray(routes)) {
    throw new Error('Audit is missing express_uncalled_routes_anywhere; refresh the audit.');
  }
  return { audit, count, routes: Array.isArray(routes) ? routes : [], file };
}

function stripComments(source) {
  let result = '';
  let state = 'code';
  let quote = '';
  let escaped = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (state === 'line-comment') {
      if (char === '\n') {
        result += '\n';
        state = 'code';
      } else result += ' ';
      continue;
    }
    if (state === 'block-comment') {
      if (char === '*' && next === '/') {
        result += '  ';
        i++;
        state = 'code';
      } else result += char === '\n' ? '\n' : ' ';
      continue;
    }
    if (state === 'string') {
      result += char;
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) state = 'code';
      continue;
    }
    if (char === '/' && next === '/') {
      result += '  ';
      i++;
      state = 'line-comment';
    } else if (char === '/' && next === '*') {
      result += '  ';
      i++;
      state = 'block-comment';
    } else if (char === "'" || char === '"' || char === '`') {
      result += char;
      quote = char;
      escaped = false;
      state = 'string';
    } else result += char;
  }
  return result;
}

function loaderUnusedImports() {
  const loaderFile = path.join(ROOT, 'server', 'routes', 'loader.ts');
  if (!fs.existsSync(loaderFile)) return [];
  const code = stripComments(fs.readFileSync(loaderFile, 'utf8'));
  const imports = [...code.matchAll(/^\s*import\s+([\s\S]*?)\s+from\s+(['"])(\.[^'"]+)\2\s*;?/gm)];
  const body = code.replace(/^\s*import\s+[\s\S]*?\s+from\s+(['"])\.[^'"]+\1\s*;?/gm, '');
  const unused = [];

  for (const match of imports) {
    const clause = match[1].trim();
    const bindings = [];
    const defaultBinding = clause.match(/^([A-Za-z_$][\w$]*)\b/);
    if (defaultBinding) bindings.push(defaultBinding[1]);
    const named = clause.match(/\{([^}]+)\}/);
    if (named) {
      for (const entry of named[1].split(',')) {
        const parts = entry.trim().replace(/^type\s+/, '').split(/\s+as\s+/);
        const local = parts.at(-1)?.trim();
        if (local && /^[A-Za-z_$][\w$]*$/.test(local)) bindings.push(local);
      }
    }
    const namespace = clause.match(/\*\s+as\s+([A-Za-z_$][\w$]*)/);
    if (namespace) bindings.push(namespace[1]);
    const unusedBindings = bindings.filter((binding) =>
      !new RegExp(`\\b${binding.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(body));
    if (unusedBindings.length) {
      unused.push({
        file: 'server/routes/loader.ts',
        import: match[3],
        bindings: unusedBindings,
        line: code.slice(0, match.index).split('\n').length,
        classification: 'unused-loader-import',
        action: 'review-and-remove-import',
      });
    }
  }
  return unused;
}

function normalizeRoutePath(routePath) {
  return routePath.replace(/\/+/g, '/').replace(/\/+$/, '') || '/';
}

function extractComments(source) {
  const comments = [];
  let quote = '';
  let escaped = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quote = char;
      continue;
    }
    if (char === '/' && next === '/') {
      const start = i + 2;
      let end = source.indexOf('\n', start);
      if (end < 0) end = source.length;
      comments.push({ text: source.slice(start, end), offset: start });
      i = end;
      continue;
    }
    if (char === '/' && next === '*') {
      const start = i + 2;
      const close = source.indexOf('*/', start);
      const end = close < 0 ? source.length : close;
      comments.push({ text: source.slice(start, end), offset: start });
      i = close < 0 ? source.length : close + 1;
    }
  }
  return comments;
}

function commentedRouteCandidates(routes) {
  const cache = new Map();
  const candidates = [];
  const declaration = /\b[A-Za-z_$][\w$]*\s*\.\s*(get|post|put|delete|patch|all)\s*\(\s*['"`]([^'"`]+)['"`]/gim;

  for (const route of routes) {
    if (!route?.file || !route?.path || !route?.method) continue;
    const absolute = path.join(ROOT, route.file);
    if (!cache.has(absolute)) {
      cache.set(absolute, fs.existsSync(absolute) ? fs.readFileSync(absolute, 'utf8') : '');
    }
    const source = cache.get(absolute);
    const fullPath = normalizeRoutePath(route.path);
    let match = null;
    for (const comment of extractComments(source)) {
      match = [...comment.text.matchAll(declaration)].find((entry) => {
        const method = entry[1].toUpperCase();
        const localPath = normalizeRoutePath(entry[2]);
        const fullMatches = fullPath === localPath
          || fullPath.endsWith(`/${localPath.replace(/^\//, '')}`);
        return method === route.method.toUpperCase() && fullMatches;
      });
      if (match) {
        match = { ...match, offset: comment.offset + match.index };
        break;
      }
    }
    if (match) {
      const line = source.slice(0, match.offset).split('\n').length;
      candidates.push({
        ...route,
        classification: 'commented-route',
        line,
        action: 'safe-to-remove-commented-route',
      });
    }
  }
  return candidates;
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

function runAuto({ report, outputDir }) {
  const comments = commentedRouteCandidates(report.routes);
  const unusedImports = loaderUnusedImports();
  const obviousRoutes = new Set(comments.map((route) => `${route.method}|${route.path}|${route.file}`));
  const review = report.routes.filter((route) =>
    !obviousRoutes.has(`${route.method}|${route.path}|${route.file}`));
  const result = {
    schema: 'wiring-orphan-auto/v1',
    generated_at: new Date().toISOString(),
    audit_file: path.relative(ROOT, report.file).replace(/\\/g, '/'),
    complete: report.routes.length === report.count,
    summary: {
      uncalled_routes: report.count,
      listed_routes: report.routes.length,
      rust_orphan_items_reported: report.audit.summary.rust_orphan_items_total ?? null,
      commented_routes_marked: comments.length,
      unused_loader_imports_marked: unusedImports.length,
      routes_requiring_human_review: review.length,
    },
    safe_candidates: comments,
    unused_imports: unusedImports,
    review_required: review,
  };
  const output = path.join(outputDir, 'wiring-orphan-auto-latest.json');
  writeJson(output, result);
  process.stdout.write(`Auto classification: ${comments.length} commented route(s), ${unusedImports.length} unused import(s) marked.\n`);
  process.stdout.write(`${review.length} route(s) remain for human review. Source files were not changed.\n`);
  process.stdout.write(`Report: ${path.relative(ROOT, output).replace(/\\/g, '/')}\n`);
}

function moduleFor(file) {
  const normalized = file.replace(/\\/g, '/');
  const routeRoot = 'server/routes/';
  if (!normalized.startsWith(routeRoot)) return path.posix.dirname(normalized);
  const relative = normalized.slice(routeRoot.length);
  const directory = path.posix.dirname(relative);
  return directory === '.' ? 'server/routes' : `server/routes/${directory}`;
}

function markdownTable(routes) {
  const rows = ['| Method | Route | File |', '| --- | --- | --- |'];
  for (const route of routes) {
    rows.push(`| ${route.method} | \`${route.path.replace(/\|/g, '\\|')}\` | \`${route.file}\` |`);
  }
  return rows.join('\n');
}

function runManual({ report, outputDir }) {
  const groups = new Map();
  for (const route of report.routes) {
    const module = moduleFor(route.file || 'unknown');
    if (!groups.has(module)) groups.set(module, []);
    groups.get(module).push(route);
  }
  const sortedGroups = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  const complete = report.routes.length === report.count;
  const lines = [
    '# Express orphan routes — human review',
    '',
    `- Audit: \`${path.relative(ROOT, report.file).replace(/\\/g, '/')}\``,
    `- Uncalled routes: **${report.count}**`,
    `- Listed routes: **${report.routes.length}**`,
    `- Rust orphan items (separate cleanup scope): **${report.audit.summary.rust_orphan_items_total ?? 'not reported'}**`,
    `- Details complete: **${complete ? 'yes' : 'no — audit output was truncated'}**`,
    '',
    'No routes are deleted by this report. For each module, decide whether to wire, retain with justification, or remove.',
    '',
  ];
  for (const [module, routes] of sortedGroups) {
    lines.push(`## ${module} (${routes.length})`, '', markdownTable(routes), '');
  }

  const json = {
    schema: 'wiring-orphan-review/v1',
    generated_at: new Date().toISOString(),
    audit_file: path.relative(ROOT, report.file).replace(/\\/g, '/'),
    complete,
    summary: {
      uncalled_routes: report.count,
      listed_routes: report.routes.length,
      modules: groups.size,
      rust_orphan_items_reported: report.audit.summary.rust_orphan_items_total ?? null,
    },
    modules: Object.fromEntries(sortedGroups),
  };
  const markdownFile = path.join(outputDir, 'wiring-orphan-review-latest.md');
  const jsonFile = path.join(outputDir, 'wiring-orphan-review-latest.json');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(markdownFile, `${lines.join('\n')}\n`);
  writeJson(jsonFile, json);
  process.stdout.write(`Grouped ${report.routes.length}/${report.count} uncalled routes into ${groups.size} module(s).\n`);
  if (!complete) console.warn('Warning: this audit contains a capped route list; run without --no-refresh for a complete report.');
  process.stdout.write(`Report: ${path.relative(ROOT, markdownFile).replace(/\\/g, '/')}\n`);
}

function routeKey(route) {
  if (!route || typeof route.method !== 'string' || typeof route.path !== 'string' || typeof route.file !== 'string') {
    throw new Error('Audit contains an uncalled route without method, path, or file.');
  }
  return JSON.stringify([
    route.method.toUpperCase(),
    normalizeRoutePath(route.path),
    route.file.replace(/\\/g, '/'),
  ]);
}

function runCi({ report, baselineFile }) {
  if (!fs.existsSync(baselineFile)) throw new Error(`CI baseline not found: ${path.relative(ROOT, baselineFile)}`);
  let baseline;
  try {
    baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
  } catch (error) {
    throw new Error(`Could not parse baseline JSON at ${path.relative(ROOT, baselineFile)}: ${error.message}`);
  }
  const limit = baseline?.metrics?.express_routes_uncalled_anywhere;
  if (!Number.isInteger(limit) || limit < 0) {
    throw new Error('Baseline is missing metrics.express_routes_uncalled_anywhere.');
  }
  if (!Array.isArray(baseline.uncalled_route_keys)) {
    throw new Error('Baseline is missing uncalled_route_keys; refresh the CI baseline with route identities.');
  }
  if (!baseline.uncalled_route_keys.every((key) => typeof key === 'string')) {
    throw new Error('Baseline contains invalid uncalled route identities.');
  }
  if (!Array.isArray(report.routes)) {
    throw new Error('CI audit is missing uncalled route details; refresh the wiring audit.');
  }
  if (report.routes.length !== report.count) {
    throw new Error(`CI audit lists ${report.routes.length}/${report.count} uncalled routes; refresh the audit for complete details.`);
  }

  const baselineKeys = new Set(baseline.uncalled_route_keys);
  const newRoutes = report.routes.filter((route) => !baselineKeys.has(routeKey(route)));
  const current = report.count;
  process.stdout.write(`Uncalled Express routes: ${current} (baseline: ${limit}); new route identities: ${newRoutes.length}\n`);
  if (newRoutes.length > 0) {
    console.error(`✗ Wiring orphan CI gate failed: ${newRoutes.length} new uncalled route identity(ies).`);
    for (const route of newRoutes.slice(0, 20)) {
      console.error(`  ${route.method} ${route.path} (${route.file})`);
    }
    if (newRoutes.length > 20) console.error(`  ...and ${newRoutes.length - 20} more`);
    process.exitCode = 1;
    return;
  }
  if (current > limit) {
    console.error(`✗ Wiring orphan CI gate failed: count increased by ${current - limit} without matching route details.`);
    console.error('Wire the new routes, remove them, or review the baseline change explicitly.');
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`${current < limit
    ? `✓ Wiring orphan CI gate passed; debt decreased by ${limit - current}.`
    : '✓ Wiring orphan CI gate passed; no increase in uncalled routes.'}\n`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }
  if (options.refresh && !options.auditFile) runAudit();
  const auditFile = options.auditFile || latestAuditFile();
  const report = loadAudit(auditFile, options.mode !== 'ci');

  if (options.mode === 'auto') runAuto({ report, outputDir: options.outputDir });
  else if (options.mode === 'manual') runManual({ report, outputDir: options.outputDir });
  else runCi({ report, baselineFile: options.baselineFile });
}

try {
  main();
} catch (error) {
  console.error(`Wiring orphan strategy failed: ${error.message}`);
  process.exitCode = 2;
}
