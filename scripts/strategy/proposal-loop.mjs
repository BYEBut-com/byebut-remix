#!/usr/bin/env node
// proposal-loop.mjs — cierra el loop scan→proposals→execute→verify→learn
// 100% delegado al swarm (:8084). Sin LLM.
//
//   1. ImprovementDiscoveryAgent mode=scan → proposals rankeadas
//   2. AutoRepairAgent recibe parameters.proposal (contrato nuevo:
//      evidence.files[0] → file_path, mode=propose forzado)
//   3. ImprovementDiscoveryAgent mode=record_outcome → el predictor aprende
//
// Ejecutores sin contrato proposal aún (PatchAgent/UnitTestAgent/etc.) se
// reportan como skipped — no se ejecutan a ciegas ni se les falsea outcome.
//
// Uso: node scripts/strategy/proposal-loop.mjs [--top 3] [--dry-run]
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

try { process.loadEnvFile('.env'); } catch {}
const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const args = process.argv.slice(2);
const TOP = parseInt(args[args.indexOf('--top') + 1] || '3', 10);
const DRY = args.includes('--dry-run');
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

async function exec(agent_name, task_type, parameters, task_id) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`${BASE}/api/v1/subagents/execute`, {
        method: 'POST', headers: H,
        body: JSON.stringify({ agent_name, task_type, parameters, task_id }),
      });
      const j = await r.json().catch(() => ({}));
      return { http: r.status, ok: j.success === true || !!j.result, body: j };
    } catch (e) {
      if (attempt === 2) return { http: 0, ok: false, body: { error: String(e?.cause?.code || e.message) } };
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}

console.log(`proposal-loop top=${TOP} dry=${DRY}`);
const t0 = Date.now();

// 1. SCAN
const scan = await exec('ImprovementDiscoveryAgent', 'improvement',
  { mode: 'scan', max_files: 250, max_proposals: TOP + 3, include_reports: true },
  `proposal-loop-${TS}-scan`);
const proposals = scan.body?.result?.proposals || scan.body?.result?.top_proposals || [];
console.log(`scan: ${proposals.length} proposals (${scan.body?.execution_time_ms ?? '?'}ms)`);
if (!proposals.length) { console.log('sin proposals — nada que encadenar'); process.exit(0); }

const results = [];
// Circuit breaker: patrones con racha de fallos sin ningún implemented
// se saltan — no quemar 90s+ por iteración en ejecutores que ya demostraron
// no poder (p.ej. UnitTestAgent sobre el monolito rust-sidecar).
// Threshold 4: deja UNA oportunidad a patrones con executor nuevo.
const STATS_PATH = path.join(ROOT, 'reports', 'improvement-pattern-stats.json');
const patternStats = existsSync(STATS_PATH)
  ? JSON.parse(readFileSync(STATS_PATH, 'utf8')).patterns || {}
  : {};
const FORCED = args.includes('--force-pattern')
  ? (args[args.indexOf('--force-pattern') + 1] || '').split(',')
  : [];
function circuitOpen(patternId) {
  if (FORCED.includes(patternId)) return false;
  const s = patternStats[patternId];
  return !!s && (s.failed || 0) >= 4 && (s.implemented || 0) === 0;
}
// Remap de ejecutores: deprecated_module_referenced → WarningCleanerAgent
// (clippy --fix resuelve deprecaciones mecánicamente; PatchAgent no puede
// sintetizar edits de migración de API de forma determinista).
const EXECUTOR_OVERRIDE = { deprecated_module_referenced: 'WarningCleanerAgent' };
// Mapeo proposal → params nativos por ejecutor (contratos verificados
// contra disco 2026-12-04). PatchAgent queda fuera: necesita edits[]
// concretos que una proposal no puede sintetizar determinísticamente.
function paramsFor(execName, p) {
  const rawFile = Array.isArray(p.files) ? p.files[0] : (Array.isArray(p.evidence?.files) ? p.evidence.files[0] : null);
  const file = typeof rawFile === 'string' ? rawFile.split(' (')[0] : null;
  const crateRoot = file ? file.split('/')[0] : null;          // "rust-sidecar" (Cargo.toml)
  const crateSrc = file ? file.split('/').slice(0, 2).join('/') : null; // "rust-sidecar/src" (dir con .rs)
  switch (execName) {
    case 'AutoRepairAgent':
      return { agent: 'AutoRepairAgent', type: 'auto_repair', params: { proposal: p, mode: 'propose', file_path: file || undefined } };
    case 'SemanticReviewAgent':
      // No toma target: re-corre el orphan-analysis y emite veredictos.
      return { agent: 'SemanticReviewAgent', type: 'semantic_review', params: { max_files: 400 } };
    case 'CodeAnalysisAgent':
      // WalkDir resuelve relativo al CWD del sidecar (no repo root) → absoluto.
      return { agent: 'CodeAnalysisAgent', type: 'code_analysis', params: { target_path: path.join(ROOT, crateSrc || crateRoot || '.') } };
    case 'UnitTestAgent':
      // target_path = raíz del crate (Cargo.toml). Para Rust: ecosystem=cargo
      // + test_scope=lib → `cargo test --lib -- <filter>` (solo unit tests de
      // la lib — sin --lib compila ~30 bins y supera el timeout; warm cache
      // del lib test lo deja en ~20s). Para rust-sidecar (~35K líneas): usar
      // cargo_package con el nombre del crate si el archivo está en un subcrate.
      // JS/otros ecosistemas: detección normal.
      const isRustSidecar = crateRoot === 'rust-sidecar';
      return {
        agent: 'UnitTestAgent', type: 'unit_test',
        params: {
          target_path: crateRoot || '.',
          test_filter: file ? file.split('/').pop().replace(/\.(rs|ts|tsx|js|jsx)$/, '') : undefined,
          timeout_secs: isRustSidecar ? 120 : 90, // Más budget para monolito
          ...(file && file.endsWith('.rs') ? { ecosystem: 'cargo', test_scope: 'lib' } : {}),
          // Para rust-sidecar, scope por subdirectorio si es posible
          ...(isRustSidecar && crateSrc ? { 
            test_target: crateSrc.split('/').pop() // Ej: "subagents" → tests/subagents.rs
          } : {}),
        },
      };
    case 'WarningCleanerAgent':
      // clippy --fix / rustfmt sobre el crate que contiene el archivo.
      // target_path absoluto (sidecar CWD ≠ repo root).
      return {
        agent: 'WarningCleanerAgent', type: 'warning_clean',
        params: { target_path: path.join(ROOT, crateRoot || '.') },
      };
    case 'PatchAgent':
      // Contrato proposal implementado 2026-12-04: proposal.edits/patches
      // (con {search,replace} u {original_content,patched_content}) +
      // files[0]→file_path. Si la proposal no trae edits → falla honesto.
      return { agent: 'PatchAgent', type: 'patch', params: { proposal: p } };
    default:
      return null;
  }
}

for (const [i, p] of proposals.slice(0, TOP).entries()) {
  const execName = EXECUTOR_OVERRIDE[p.pattern_id] || p.suggested_executor || 'AutoRepairAgent';
  console.log(`\n[${i + 1}/${Math.min(TOP, proposals.length)}] ${execName} ← ${p.pattern_id} (score ${p.score}, risk ${p.risk})`);

  if (circuitOpen(p.pattern_id)) {
    console.log(`  → circuit_open: ${p.pattern_id} failed=${patternStats[p.pattern_id]?.failed} implemented=0 — skip`);
    results.push({ proposal: p.id, pattern_id: p.pattern_id, executor: execName, skipped: 'circuit_open' });
    continue;
  }
  const mapped = paramsFor(execName, p);
  if (!mapped) {
    console.log(`  → skipped: ${execName} sin mapeo proposal→params`);
    results.push({ proposal: p.id, pattern_id: p.pattern_id, executor: execName, skipped: true });
    continue;
  }
  if (DRY) { results.push({ proposal: p.id, executor: execName, dry: true }); continue; }

  const ex = await exec(mapped.agent, mapped.type, mapped.params, `proposal-loop-${TS}-p${i}`);
  const out = ex.body?.result || {};
  const patches = out.suggested_patches?.length ?? out.patches?.length ?? 0;
  const findings = out.optimization_findings?.length ?? out.verdicts?.length ?? out.issues?.length
    ?? out.files_reviewed ?? out.report?.verdicts?.length ?? 0;
  const detail = execName === 'AutoRepairAgent' ? ` file=${out.file_path} src=${out.content_source}` : '';
  console.log(`  → ok=${ex.ok}${detail} patches=${patches} findings=${findings} ms=${ex.body?.execution_time_ms ?? '?'} ${ex.body?.error || ''}`);
  if (patches > 0) console.log(`  → patch[0]: ${JSON.stringify(out.suggested_patches[0]).slice(0, 200)}`);

  // outcome honesto: implemented solo si el ejecutor produjo trabajo real
  const produced = patches > 0 || findings > 0 || (out.passed === true) || (out.success === true && execName !== 'AutoRepairAgent');
  const outcome = !ex.ok ? 'failed' : produced ? 'implemented' : 'rejected';
  const rec = await exec('ImprovementDiscoveryAgent', 'improvement',
    { mode: 'record_outcome', pattern_id: p.pattern_id, outcome },
    `proposal-loop-${TS}-rec${i}`);
  console.log(`  → record_outcome(${p.pattern_id}, ${outcome}) ok=${rec.ok}`);
  results.push({ proposal: p.id, pattern_id: p.pattern_id, executor: execName, ok: ex.ok, patches, findings, outcome, record_ok: rec.ok });
}

const wall = Date.now() - t0;
mkdirSync('reports', { recursive: true });
const report = { ts: TS, wall_ms: wall, top: TOP, dry: DRY, proposals_seen: proposals.length, results };
writeFileSync(`reports/proposal-loop-${TS}.json`, JSON.stringify(report, null, 2));
console.log(`\nloop completo en ${(wall / 1000).toFixed(1)}s → reports/proposal-loop-${TS}.json`);
for (const r of results) console.log(` - ${r.pattern_id}: ${r.executor} ${r.skipped ? 'skipped' : `ok=${r.ok} patches=${r.patches} outcome=${r.outcome}`}`);
