#!/usr/bin/env node
/**
 * build-contract.mjs — Wiring Contract de ByeBut.
 *
 * Convierte el último reports/wiring-audit-*.json en un contrato
 * machine-readable de "qué está conectado y qué no", y detecta
 * archivos candidatos a poda (todos sus items pub son huérfanos).
 *
 * Salidas:
 *   reports/wiring-contract-latest.json   (contrato actual)
 *   reports/wiring-contract-<ts>.json      (snapshot con fecha)
 *
 * Uso:
 *   node scripts/wiring-contract/build-contract.mjs            # contrato
 *   node scripts/wiring-contract/build-contract.mjs --baseline # fija baseline.json
 *
 * Sin dependencias. Node >= 18.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.dirname(fileURLToPath(import.meta.url));
const BASELINE = path.join(DIR, 'baseline.json');
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const REFRESH = process.argv.includes('--refresh');

function latestAudit() {
  const dir = path.join(ROOT, 'reports');
  const files = fs.readdirSync(dir).filter((f) => f.startsWith('wiring-audit-') && f.endsWith('.json'));
  // preferir reportes fechados (wiring-audit-YYYY-MM-DD.json) sobre exports de agentes
  // (wiring-audit-agent-*.json); si solo hay exports, desenvolver el wrapper `result`
  const dated = files.filter((f) => /^wiring-audit-\d{4}-\d{2}-\d{2}/.test(f)).sort();
  const pick = dated.length ? dated[dated.length - 1] : files.sort().pop();
  if (!pick) return null;
  const raw = JSON.parse(fs.readFileSync(path.join(dir, pick), 'utf8'));
  const data = raw?.result && typeof raw.result === 'object' && !raw.summary ? raw.result : raw;
  return { file: `reports/${pick}`, data };
}

function gitSha() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { return 'unknown'; }
}

// items pub declarados en un archivo .rs (heurística por regex)
const PUB_RE = /pub(?:\([^)]*\))?\s+(?:async\s+)?(?:unsafe\s+)?(?:fn|struct|enum|trait|type|const|static|mod|use)\s+([A-Za-z_][A-Za-z0-9_]*)/g;

function pubItemsInFile(absPath) {
  try {
    const src = fs.readFileSync(absPath, 'utf8');
    const names = new Set();
    let m;
    while ((m = PUB_RE.exec(src))) names.add(m[1]);
    return names;
  } catch { return new Set(); }
}

function main() {
  if (REFRESH) {
    console.log('→ corriendo audit-wiring ...');
    execFileSync('node', [path.join(ROOT, 'scripts', 'wiring-audit', 'audit-wiring.mjs')], { cwd: ROOT, stdio: 'inherit', timeout: 300_000 });
  }
  const audit = latestAudit();
  if (!audit || !audit.data) {
    console.error('no hay reports/wiring-audit-*.json — corré WiringAuditAgent o audit-wiring.mjs primero');
    process.exit(1);
  }
  const a = audit.data;
  const s = a.summary || {};

  // --- huérfanos por sidecar + agrupación por archivo ---
  const orphansByFile = new Map(); // file -> [{sidecar,name}]
  const bySidecar = {};
  let orphanTotal = 0;
  for (const [sc, data] of Object.entries(a.rust_orphans || {})) {
    const items = Array.isArray(data?.orphans) ? data.orphans : [];
    // el audit capa la lista `orphans` en 200 por sidecar pero guarda el
    // total real en `orphan_count` — el total va a las métricas y la
    // lista (muestra) solo al detalle por archivo
    const realCount = typeof data?.orphan_count === 'number' ? data.orphan_count : items.length;
    bySidecar[sc] = {
      total_public_items: data?.total_public_items ?? null,
      wired: data?.wired_in_main_or_lib ?? null,
      orphans: realCount,
      orphans_listed: items.length,
      detail_capped: realCount > items.length,
    };
    orphanTotal += realCount;
    for (const it of items) {
      if (!it?.file) continue;
      if (!orphansByFile.has(it.file)) orphansByFile.set(it.file, []);
      orphansByFile.get(it.file).push({ sidecar: sc, name: it.name });
    }
  }

  // --- candidatos a poda: archivos donde TODOS los pub items son huérfanos ---
  // (heurística: names del archivo ⊆ names huérfanos del archivo)
  const pruneCandidates = [];
  const orphanFiles = [...orphansByFile.entries()].sort((x, y) => y[1].length - x[1].length);
  for (const [relFile, items] of orphanFiles) {
    const abs = path.join(ROOT, relFile);
    if (!fs.existsSync(abs)) continue;
    const pubNames = pubItemsInFile(abs);
    if (pubNames.size === 0) continue;
    const orphanNames = new Set(items.map((i) => i.name));
    const allOrphan = [...pubNames].every((n) => orphanNames.has(n));
    const dir = path.posix.dirname(relFile.replace(/\\/g, '/'));
    pruneCandidates.push({
      file: relFile.replace(/\\/g, '/'),
      orphan_items: items.length,
      pub_items: pubNames.size,
      sidecars: [...new Set(items.map((i) => i.sidecar))],
      top_dir: dir.split('/').slice(0, 3).join('/'),
      dead_file_candidate: allOrphan,
    });
  }
  pruneCandidates.sort((x, y) => y.orphan_items - x.orphan_items);

  // --- contrato ---
  const contract = {
    schema: 'wiring-contract/v1',
    generated_at: new Date().toISOString(),
    git_sha: gitSha(),
    audit_file: audit.file,
    metrics: {
      rust_orphans_total: orphanTotal,
      rust_orphans_by_sidecar: bySidecar,
      express_routes: s.express_routes ?? a.express_routes?.length ?? null,
      express_routes_uncalled_by_frontend: s.express_routes_uncalled_by_frontend ?? null,
      frontend_api_calls: s.frontend_api_calls ?? null,
      frontend_calls_missing_backend: s.frontend_calls_missing_backend ?? null,
      next_api_routes: s.next_api_routes ?? null,
      env_vars_missing: s.env_vars_missing ?? null,
      env_vars_default_only: s.env_vars_default_only ?? null,
      files_with_orphans: orphanFiles.length,
      dead_file_candidates: pruneCandidates.filter((p) => p.dead_file_candidate).length,
      prune_files_top20: pruneCandidates.slice(0, 20),
    },
    prune_plan: {
      waves: groupWaves(pruneCandidates.filter((p) => p.dead_file_candidate)),
      note: 'dead_file_candidate = heurística: todos los pub items del archivo aparecen como huérfanos. Verificar con cargo check antes de borrar.',
    },
  };

  // --- orphan-analysis real (token-index reachability) si existe ---
  // el audit de arriba cuenta "no mencionado en main/lib" (inflado);
  // el análisis profundo separa falsos positivos de deuda real
  const oaPath = path.join(ROOT, 'reports', 'orphan-analysis-latest.json');
  if (fs.existsSync(oaPath)) {
    try {
      const oa = JSON.parse(fs.readFileSync(oaPath, 'utf8'));
      const bb = oa.totals?.by_bucket || {};
      contract.metrics.rust_dead_items_real =
        (bb.dead_island || 0) + (bb.dead_undeclared_module || 0) + (bb.unreachable || 0);
      contract.metrics.rust_dead_island = bb.dead_island || 0;
      contract.metrics.rust_dead_undeclared = bb.dead_undeclared_module || 0;
      contract.metrics.rust_unreachable_items = bb.unreachable || 0;
      contract.metrics.rust_false_positive_orphans =
        (bb.crate_internal || 0) + (bb.module_internal || 0) + (bb.cross_crate || 0) + (bb.test_only || 0);
      contract.metrics.orphan_analysis_file = 'reports/orphan-analysis-latest.json';
      contract.metrics.orphan_analysis_at = oa.generated_at || null;
    } catch { /* analysis corrupto — se omite */ }
  }

  const outLatest = path.join(ROOT, 'reports', 'wiring-contract-latest.json');
  const outTs = path.join(ROOT, 'reports', `wiring-contract-${TS}.json`);
  fs.writeFileSync(outLatest, JSON.stringify(contract, null, 2));
  fs.writeFileSync(outTs, JSON.stringify(contract, null, 2));

  if (process.argv.includes('--baseline')) {
    fs.writeFileSync(BASELINE, JSON.stringify({ schema: 'wiring-baseline/v1', set_at: contract.generated_at, git_sha: contract.git_sha, metrics: contract.metrics }, null, 2));
    console.log(`baseline fijado en scripts/wiring-contract/baseline.json`);
  }

  console.log(`✓ wiring-contract ${contract.git_sha}`);
  console.log(`  audit:        ${audit.file}`);
  console.log(`  rust_orphans: ${orphanTotal} (en ${orphanFiles.length} archivos)`);
  console.log(`  dead_files:   ${contract.metrics.dead_file_candidates} candidatos a poda total`);
  console.log(`  express:      ${contract.metrics.express_routes} rutas · ${contract.metrics.express_routes_uncalled_by_frontend} sin consumidor`);
  console.log(`  outputs:      reports/wiring-contract-latest.json · reports/wiring-contract-${TS}.json`);
}

// agrupa candidatos en waves por directorio top-level (poda segura por módulo)
function groupWaves(cands) {
  const byDir = new Map();
  for (const c of cands) {
    const key = c.top_dir;
    if (!byDir.has(key)) byDir.set(key, { dir: key, files: 0, orphan_items: 0, files_list: [] });
    const w = byDir.get(key);
    w.files++; w.orphan_items += c.orphan_items;
    if (w.files_list.length < 10) w.files_list.push(c.file);
  }
  return [...byDir.values()].sort((a, b) => b.orphan_items - a.orphan_items).slice(0, 15);
}

main();
