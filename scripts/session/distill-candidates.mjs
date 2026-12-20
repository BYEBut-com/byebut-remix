#!/usr/bin/env node
/**
 * distill-candidates.mjs — helper de cierre de sesión.
 *
 * Lista lo que cambió desde el último commit/push para alimentar el
 * skill byebut-knowledge-distill: commits recientes, records nuevos en
 * la canonical battery por dominio, reportes generados hoy.
 *
 * Uso: node scripts/session/distill-candidates.mjs [--since "24 hours ago"]
 *      [--json]
 */
import { execSync } from 'node:child_process';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const since = args.includes('--since') ? args[args.indexOf('--since') + 1] : '24 hours ago';
const asJson = args.includes('--json');

function sh(cmd) {
  try { return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim(); }
  catch { return ''; }
}

// 1) Commits recientes
const log = sh(`git log --since="${since}" --pretty=format:"%h %ad %s" --date=format:"%m-%d %H:%M"`);
const commits = log ? log.split('\n').filter(Boolean) : [];

// 2) Records nuevos por archivo canonical (mtime < since aprox por mtime hoy)
const canonDir = path.join(ROOT, '.agents/training/canonical/self_generated');
const battery = {};
try {
  for (const f of readdirSync(canonDir).filter((f) => f.endsWith('.jsonl'))) {
    const p = path.join(canonDir, f);
    const st = statSync(p);
    const ageH = (Date.now() - st.mtimeMs) / 3600000;
    if (ageH <= 48) {
      // contar líneas y dominios de las últimas 200
      const lines = readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).slice(-200);
      const domains = {};
      for (const l of lines) {
        try {
          const j = JSON.parse(l);
          const d = (j.domain || j.metadata?.type || 'unknown').split(':')[0];
          domains[d] = (domains[d] || 0) + 1;
        } catch { /* skip */ }
      }
      battery[f] = { mtime_h: Math.round(ageH * 10) / 10, sampled_lines: lines.length, top_domains: domains };
    }
  }
} catch { /* dir missing */ }

// 3) Reportes de hoy
const reportsDir = path.join(ROOT, 'reports');
const today = new Date().toISOString().slice(0, 10);
let reportsToday = [];
try {
  reportsToday = readdirSync(reportsDir)
    .filter((f) => f.includes(today) || statSync(path.join(reportsDir, f)).mtime.toISOString().slice(0, 10) === today)
    .slice(0, 40);
} catch { /* */ }

// 4) Working tree sucio (candidatos a commit)
const dirty = sh('git status --porcelain').split('\n').filter(Boolean);

const out = {
  since,
  commits: { count: commits.length, items: commits.slice(0, 15) },
  canonical_battery_touched_48h: battery,
  reports_today: reportsToday,
  dirty_files: dirty.length,
  hint: 'Si algún commit/report/battery file contiene root cause, decisión de arquitectura o técnica reusable → invocar skill byebut-knowledge-distill con --strict.',
};

if (asJson) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`=== Destill candidates (since: ${since}) ===`);
  console.log(`Commits: ${commits.length}`);
  commits.slice(0, 10).forEach((c) => console.log(`  ${c}`));
  console.log(`\nBattery files tocados (<48h): ${Object.keys(battery).length}`);
  for (const [f, b] of Object.entries(battery)) {
    console.log(`  ${f} (hace ${b.mtime_h}h) top: ${Object.entries(b.top_domains).sort((a, c) => c[1] - a[1]).slice(0, 4).map(([d, n]) => `${d}:${n}`).join(', ')}`);
  }
  console.log(`\nReports hoy: ${reportsToday.length}`);
  reportsToday.slice(0, 15).forEach((r) => console.log(`  ${r}`));
  console.log(`\nDirty files: ${dirty.length}`);
  console.log(`\n${out.hint}`);
}
