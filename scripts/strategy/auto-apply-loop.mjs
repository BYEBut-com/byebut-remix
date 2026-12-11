#!/usr/bin/env node
// auto-apply-loop.mjs — Puente propose→apply 100% delegado al swarm:
//   DebtTrackerAgent (DIANA scan) → auto_patches can_auto_apply
//   → PatchAgent (edits concretos + backup .bak + match único)
//   → verificación cargo check por crate afectado
//   → rollback automático desde backup si verify falla
// SIN LLM. Uso: node scripts/strategy/auto-apply-loop.mjs --scope rust-shared-modules [--max 30] [--dry-run]
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = process.cwd();
const BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084';
const args = process.argv.slice(2);
const SCOPE = args[args.indexOf('--scope') + 1] || 'rust-shared-modules';
const MAX = parseInt(args[args.indexOf('--max') + 1] || '30', 10);
const DRY = args.includes('--dry-run');
const TS = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = `reports/auto-apply-${TS}.json`;

try { process.loadEnvFile('.env'); } catch {}
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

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

const t0 = Date.now();
console.log(`auto-apply scope=${SCOPE} max=${MAX} dry=${DRY}`);

// 1. SCAN — DebtTrackerAgent/DIANA
// DIANA/WalkDir resuelve relativo al CWD del sidecar — pasar absoluto.
const SCOPE_ABS = path.isAbsolute(SCOPE) ? SCOPE : path.join(ROOT, SCOPE);
const scan = await exec('DebtTrackerAgent', 'debt_scan',
  { target_path: SCOPE_ABS }, `auto-apply-${TS}-scan`);
const report = scan.body?.result?.diana_report;
if (!report) { console.error('scan falló:', JSON.stringify(scan.body).slice(0, 400)); process.exit(1); }
const all = (report.auto_patches || []).filter(p => p.can_auto_apply).slice(0, MAX);
console.log(`DIANA: ${report.total_scanned_items} items, ${report.available_auto_patches} auto-patches, usando ${all.length}`);

// 2. Agrupar por archivo + filtrar edits con match único
const byFile = new Map();
const skipped = [];
for (const p of all) {
  const fpAbs = (p.file_path || '').replace(/\\/g, '/');
  const abs = path.isAbsolute(fpAbs) ? fpAbs : path.join(ROOT, fpAbs);
  const fp = path.relative(ROOT, abs).replace(/\\/g, '/'); // repo-relative para PatchAgent
  if (!existsSync(abs)) { skipped.push({ patch: p.patch_id, reason: 'file_not_found', file: fp }); continue; }
  const content = readFileSync(abs, 'utf8');
  const occurrences = content.split(p.original_content).length - 1;
  if (occurrences !== 1) { skipped.push({ patch: p.patch_id, reason: `search_occurrences=${occurrences}`, file: fp }); continue; }
  if (!byFile.has(fp)) byFile.set(fp, { abs, edits: [], patches: [] });
  byFile.get(fp).edits.push({ search: p.original_content, replace: p.patched_content });
  byFile.get(fp).patches.push(p.patch_id);
}
console.log(`${byFile.size} archivos con edits aplicables, ${skipped.length} patches skipped`);
if (DRY) {
  for (const [fp, g] of byFile) console.log(`  ${fp}: ${g.edits.length} edits`);
  process.exit(0);
}

// 3. APPLY — PatchAgent por archivo, edits chunked ≤18 (cap del contrato es 20).
//    backups encadenados: guardamos el del PRIMER chunk por archivo = original real.
const applied = [];
const failed = [];
const CHUNK = 18;
// Archivos distintos en paralelo; chunks del mismo archivo secuenciales
// (cada chunk depende del estado que dejó el anterior).
async function applyFile(fp, g) {
  let fileBackup = null;
  let fileEdits = 0;
  for (let i = 0; i < g.edits.length; i += CHUNK) {
    const chunk = g.edits.slice(i, i + CHUNK);
    const res = await exec('PatchAgent', 'code_patch',
      { file_path: fp, edits: chunk }, `auto-apply-${TS}-${fp}-c${i / CHUNK}`);
    const r = res.body?.result || {};
    if (res.ok && (r.edits_applied ?? 0) > 0) {
      fileEdits += r.edits_applied;
      if (!fileBackup) fileBackup = r.rollback?.backup || null;
    } else {
      return { file: fp, edits_applied_before_failure: fileEdits, error: JSON.stringify(res.body).slice(0, 300) };
    }
  }
  return { file: fp, edits: fileEdits, backup: fileBackup, patches: g.patches };
}
const fileResults = await Promise.all([...byFile.entries()].map(([fp, g]) => applyFile(fp, g)));
for (const r of fileResults) {
  if (r.error) {
    failed.push({ file: r.file, edits_applied_before_failure: r.edits_applied_before_failure, error: r.error });
    console.log(`  FAIL ${r.file}: ${r.error.slice(0, 160)}`);
  } else {
    applied.push(r);
    console.log(`  OK ${r.file}: ${r.edits} edits`);
  }
}

// 4. VERIFY — cargo check por crate afectado (.rs solamente)
const crates = new Set();
for (const a of applied) {
  const m = a.file.match(/^([^/]+)\/.*\.rs$/);
  if (m) crates.add(m[1]);
}
const verify = {};
for (const crate of crates) {
  const manifest = path.join(ROOT, crate, 'Cargo.toml');
  if (!existsSync(manifest)) { verify[crate] = 'no_manifest'; continue; }
  try {
    execFileSync('cargo', ['check', '--manifest-path', manifest, '--quiet'],
      { cwd: ROOT, timeout: 300000, stdio: 'pipe', windowsHide: true });
    verify[crate] = 'ok';
    console.log(`  verify ${crate}: cargo check OK`);
  } catch (e) {
    verify[crate] = `FAILED: ${String(e.stderr || e.message).slice(0, 500)}`;
    console.log(`  verify ${crate}: FAILED → rollback`);
    // rollback: restaurar backups de archivos de ese crate
    for (const a of applied.filter(x => x.file.startsWith(crate + '/'))) {
      if (a.backup) {
        const bakAbs = path.join(ROOT, a.backup);
        if (existsSync(bakAbs)) { copyFileSync(bakAbs, path.join(ROOT, a.file)); console.log(`    rollback ${a.file}`); }
      }
    }
  }
}

// 5. Reporte
mkdirSync('reports', { recursive: true });
const out = { ts: TS, scope: SCOPE, wall_ms: Date.now() - t0, scanned: report.total_scanned_items, auto_patches: report.available_auto_patches, applied, failed, skipped, verify };
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(`\nlisto en ${out.wall_ms}ms — ${applied.length} archivos aplicados, ${failed.length} fallidos, ${skipped.length} skipped`);
console.log(`reporte: ${OUT}`);
