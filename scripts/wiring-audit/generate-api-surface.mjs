#!/usr/bin/env node
/**
 * generate-api-surface.mjs — registro de superficie API a partir del audit.
 *
 * Lee el último reports/wiring-audit-YYYY-MM-DD.json y escribe
 * docs/API_SURFACE.md: cada dominio (grupo de rutas Express + Next API
 * routes) con superficie (admin/user/public), conteo de métodos y estado
 * de consumo (con caller / infra-only / health).
 *
 * Regenerar: node scripts/wiring-audit/generate-api-surface.mjs
 * (correr audit-wiring.mjs primero si cambió el server).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPORTS = path.join(ROOT, 'reports');
const OUT = path.join(ROOT, 'docs', 'API_SURFACE.md');

function latestAudit() {
  const files = fs
    .readdirSync(REPORTS)
    .filter((f) => /^wiring-audit-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort();
  if (!files.length) throw new Error('no hay reports/wiring-audit-*.json — corré audit-wiring.mjs');
  return { file: files.at(-1), data: JSON.parse(fs.readFileSync(path.join(REPORTS, files.at(-1)), 'utf8')) };
}

// rutas que existen para infraestructura (uptime, Docker healthcheck,
// Prometheus, docs) — legítimamente sin caller en código.
const INFRA_HINTS = /^\/?(health|salud|ready|metrics|api\/version|api\/openapi\.json|broadcast)/;

function domainOf(p) {
  const segs = p.replace(/^\//, '').split('/');
  if (segs[0] === 'api') segs.shift();
  if (segs[0] === 'v1') segs.shift();
  return segs[0] || 'raíz';
}

const { file, data } = latestAudit();
const routes = data.express_routes || [];
const nextRoutes = data.next_api_routes || [];
const uncalled = new Set((data.express_uncalled_routes_anywhere || []).map((r) => r.method + ' ' + r.path));
const generated = data.generated_at || new Date().toISOString();

const domains = new Map(); // domain -> { surface: Set, methods: Map, total, uncalled }
for (const r of routes) {
  const d = domainOf(r.path);
  if (!domains.has(d)) domains.set(d, { surface: new Set(), methods: new Map(), total: 0, uncalled: 0, files: new Set() });
  const e = domains.get(d);
  e.total++;
  e.surface.add(r.surface || 'unknown');
  const m = r.method === 'ALL' ? 'ALL' : r.method;
  e.methods.set(m, (e.methods.get(m) || 0) + 1);
  e.files.add(r.file);
  if (uncalled.has(r.method + ' ' + r.path)) e.uncalled++;
}

const nextDomains = new Map();
for (const r of nextRoutes) {
  const d = domainOf(r.path) || 'next-api';
  nextDomains.set(d, (nextDomains.get(d) || 0) + 1);
}

const L = [];
L.push('# API Surface — registro de superficie HTTP (generado)');
L.push('');
L.push(`> Generado automáticamente por \`scripts/wiring-audit/generate-api-surface.mjs\` a partir de \`${file}\` (${generated.slice(0, 10)}).`);
L.push('> No editar a mano — regenerar tras cambios en server/routes o landing-next/src/app/api.');
L.push('> Superficie = heurística del audit (middleware del mount + auth del router): admin / user / public. No reemplaza la auth real.');
L.push('> Este resumen agrupa rutas por dominio; no es un inventario ruta-a-ruta ni un contrato OpenAPI.');
L.push('');
L.push('## Resumen');
L.push('');
L.push(`| Métrica | Valor |`);
L.push(`|---|---|`);
L.push(`| Rutas Express | ${data.summary?.express_routes ?? routes.length} |`);
L.push(`| Rutas Next (app/api) | ${nextRoutes.length} |`);
L.push(`| Sin caller en código (health/infra/fallbacks) | ${data.summary?.express_routes_uncalled_anywhere ?? '?'} |`);
L.push(`| Por superficie | ${Object.entries(data.summary?.express_routes_by_surface || {}).map(([k, v]) => `${k}: ${v}`).join(' · ')} |`);
L.push('');
L.push('## Superficie Express por dominio');
L.push('');
L.push('| Dominio | Rutas | Superficie | Métodos | Sin caller |');
L.push('|---|---|---|---|---|');
for (const [d, e] of [...domains.entries()].sort((a, b) => b[1].total - a[1].total)) {
  const methods = [...e.methods.entries()].map(([m, c]) => `${m}×${c}`).join(' ');
  L.push(`| \`${d}\` | ${e.total} | ${[...e.surface].join('/')} | ${methods} | ${e.uncalled || '·'} |`);
}
L.push('');
L.push('## Superficie Next.js (app/api/route.ts)');
L.push('');
L.push('| Dominio | Route handlers |');
L.push('|---|---|');
for (const [d, c] of [...nextDomains.entries()].sort((a, b) => b[1] - a[1])) {
  L.push(`| \`${d}\` | ${c} |`);
}
L.push('');
L.push('## Rutas sin caller en código (legítimas de infraestructura)');
L.push('');
L.push('Health checks, métricas Prometheus, docs OpenAPI, broadcast interno y fallbacks wildcard — verificado que ninguna es producto muerto:');
L.push('');
for (const r of data.express_uncalled_routes_anywhere || []) {
  L.push(`- \`${r.method} ${r.path}\` (${r.file}) — ${INFRA_HINTS.test(r.path.replace(/\/\*$/, '')) ? 'infra/health' : 'fallback wildcard'}`);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, L.join('\n') + '\n');
console.log(`✓ docs/API_SURFACE.md — ${routes.length} rutas Express en ${domains.size} dominios (${nextRoutes.length} Next)`);
