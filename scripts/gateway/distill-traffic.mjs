#!/usr/bin/env node
/**
 * distill-traffic.mjs — Destila el JSONL de La Aduana en un reporte.
 *
 * Lee `.agents/data/gateway/traffic-*.jsonl` y `security-findings-*.jsonl`
 * (escritos por rust-dev-core-gateway proxy), agrega por ruta/upstream/
 * regla y emite:
 *   - `.agents/data/gateway/traffic-report-<fecha>.md`  (reporte humano)
 *   - `.agents/data/gateway/traffic-summary.jsonl`      (append, 1 línea/run)
 *
 * Uso: node scripts/gateway/distill-traffic.mjs [--days N] [--date YYYY-MM-DD]
 * Sin LLM — agregación determinista. Los hallazgos de seguridad se
 * listan explícitos para que SecurityAgent/Guardian los consuma.
 */
import { existsSync, readdirSync, readFileSync, appendFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const GATEWAY_DIR = join(ROOT, '.agents', 'data', 'gateway');

const args = process.argv.slice(2);
const daysIdx = args.indexOf('--days');
const DAYS = daysIdx >= 0 ? parseInt(args[daysIdx + 1], 10) : 7;
const dateIdx = args.indexOf('--date');
const ONLY_DATE = dateIdx >= 0 ? args[dateIdx + 1] : null;

function* jsonlFiles(prefix) {
  if (!existsSync(GATEWAY_DIR)) return;
  const files = readdirSync(GATEWAY_DIR)
    .filter((f) => f.startsWith(`${prefix}-`) && f.endsWith('.jsonl'))
    .sort();
  const cutoff = ONLY_DATE ?? (() => {
    const d = new Date();
    d.setDate(d.getDate() - DAYS);
    return d.toISOString().slice(0, 10);
  })();
  for (const f of files) {
    const date = f.match(/(\d{4}-\d{2}-\d{2})\.jsonl$/)?.[1];
    if (date && date >= cutoff) yield join(GATEWAY_DIR, f);
  }
}

function* readJsonl(path) {
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try {
      yield JSON.parse(t);
    } catch {
      /* línea parcial de escritura concurrente */
    }
  }
}

const pct = (sorted, p) => {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
};

// ─── Agregación ────────────────────────────────────────────────────────
const byRoute = new Map(); // "METHOD path" -> {n, errors, lat:[]}
const byUpstream = new Map();
const findingsByRule = new Map();
const findingsList = [];
let total = 0;
let totalErrors = 0;
let blocked = 0;
let unmapped = 0;
const allLat = [];

for (const file of jsonlFiles('traffic')) {
  for (const e of readJsonl(file)) {
    if (e.kind !== 'traffic') continue;
    total++;
    const status = e.status ?? 0;
    if (status >= 400) totalErrors++;
    if (e.upstream === 'blocked') blocked++;
    if (e.upstream === 'unmapped') unmapped++;
    const lat = e.latency_ms ?? 0;
    allLat.push(lat);

    const rk = `${e.method} ${e.path}`;
    const r = byRoute.get(rk) ?? { n: 0, errors: 0, lat: [] };
    r.n++;
    if (status >= 400) r.errors++;
    r.lat.push(lat);
    byRoute.set(rk, r);

    const u = byUpstream.get(e.upstream) ?? { n: 0, errors: 0, lat: [] };
    u.n++;
    if (status >= 400) u.errors++;
    u.lat.push(lat);
    byUpstream.set(e.upstream, u);
  }
}

for (const file of jsonlFiles('security-findings')) {
  for (const e of readJsonl(file)) {
    if (e.kind !== 'security_finding') continue;
    findingsByRule.set(e.rule, (findingsByRule.get(e.rule) ?? 0) + 1);
    if (findingsList.length < 50) findingsList.push(e);
  }
}

if (total === 0 && findingsByRule.size === 0) {
  console.log('Sin datos de La Aduana en .agents/data/gateway/ — el gateway aún no persistió tráfico.');
  process.exit(0);
}

allLat.sort((a, b) => a - b);
const routeRows = [...byRoute.entries()]
  .map(([route, r]) => ({
    route,
    requests: r.n,
    errors: r.errors,
    avg_ms: Math.round(r.lat.reduce((a, b) => a + b, 0) / r.lat.length),
    p95_ms: pct([...r.lat].sort((a, b) => a - b), 0.95),
  }))
  .sort((a, b) => b.requests - a.requests);

const upstreamRows = [...byUpstream.entries()]
  .map(([name, u]) => ({
    upstream: name,
    requests: u.n,
    errors: u.errors,
    error_rate: u.n ? +(u.errors / u.n).toFixed(3) : 0,
    avg_ms: Math.round(u.lat.reduce((a, b) => a + b, 0) / u.lat.length),
    p95_ms: pct([...u.lat].sort((a, b) => a - b), 0.95),
  }))
  .sort((a, b) => b.requests - a.requests);

// ─── Reporte MD ────────────────────────────────────────────────────────
const date = new Date().toISOString().slice(0, 10);
mkdirSync(GATEWAY_DIR, { recursive: true });
const md = [
  `# La Aduana — Reporte de tráfico ${date}`,
  ``,
  `Generado por \`scripts/gateway/distill-traffic.mjs\` (ventana: ${ONLY_DATE ?? `últimos ${DAYS} días`}).`,
  ``,
  `## Resumen`,
  ``,
  `| Métrica | Valor |`,
  `|---|---|`,
  `| Requests observados | ${total} |`,
  `| Errores (>=400) | ${totalErrors} (${total ? ((totalErrors / total) * 100).toFixed(1) : 0}%) |`,
  `| p95 latencia global | ${pct(allLat, 0.95)}ms |`,
  `| Bloqueados por GUARDIAN | ${blocked} |`,
  `| Requests sin ruta mapeada | ${unmapped} |`,
  `| Findings de seguridad | ${[...findingsByRule.values()].reduce((a, b) => a + b, 0)} |`,
  ``,
  `## Por upstream`,
  ``,
  `| Upstream | Requests | Errores | Error rate | Avg ms | p95 ms |`,
  `|---|---|---|---|---|---|`,
  ...upstreamRows.map(
    (u) => `| ${u.upstream} | ${u.requests} | ${u.errors} | ${u.error_rate} | ${u.avg_ms} | ${u.p95_ms} |`
  ),
  ``,
  `## Top 15 rutas`,
  ``,
  `| Ruta | Requests | Errores | Avg ms | p95 ms |`,
  `|---|---|---|---|---|---|`,
  ...routeRows.slice(0, 15).map(
    (r) => `| \`${r.route}\` | ${r.requests} | ${r.errors} | ${r.avg_ms} | ${r.p95_ms} |`
  ),
  ``,
  `## Findings GUARDIAN por regla`,
  ``,
  findingsByRule.size
    ? [...findingsByRule.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([rule, n]) => `- **${rule}**: ${n}`)
        .join('\n')
    : '_Ninguno._',
  ``,
  findingsList.length
    ? `### Muestra de findings (últimos ${findingsList.length})\n\n` +
      findingsList
        .slice(-15)
        .map((f) => `- \`${f.timestamp}\` **${f.rule}** (${f.severity}) \`${f.method} ${f.path}\` — ${f.description}`)
        .join('\n')
    : '',
  ``,
].join('\n');

const reportPath = join(GATEWAY_DIR, `traffic-report-${date}.md`);
writeFileSync(reportPath, md);

const summary = {
  kind: 'gateway_traffic_summary',
  date,
  window_days: ONLY_DATE ? 'single-day' : DAYS,
  total_requests: total,
  total_errors: totalErrors,
  error_rate: total ? +(totalErrors / total).toFixed(4) : 0,
  p95_latency_ms: pct(allLat, 0.95),
  blocked_by_guardian: blocked,
  unmapped_requests: unmapped,
  security_findings_total: [...findingsByRule.values()].reduce((a, b) => a + b, 0),
  findings_by_rule: Object.fromEntries(findingsByRule),
  top_upstreams: upstreamRows.slice(0, 5),
  report: `.agents/data/gateway/traffic-report-${date}.md`,
};
appendFileSync(join(GATEWAY_DIR, 'traffic-summary.jsonl'), JSON.stringify(summary) + '\n');

console.log(`Aduana: ${total} requests, ${totalErrors} errores, p95=${pct(allLat, 0.95)}ms, blocked=${blocked}, findings=${summary.security_findings_total}`);
console.log(`Reporte: ${reportPath}`);
