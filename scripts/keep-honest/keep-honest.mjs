#!/usr/bin/env node
/**
 * KeepHonest runner — verifica que las afirmaciones del sistema sigan siendo verdad.
 * Spec: docs/KEEP_HONEST.md · Registry: scripts/keep-honest/claims.json
 *
 * Uso:
 *   node scripts/keep-honest/keep-honest.mjs           → reporte consola + JSON
 *   node scripts/keep-honest/keep-honest.mjs --json    → solo JSON a stdout
 *   node scripts/keep-honest/keep-honest.mjs --md      → escribe reports/keep-honest-latest.md
 *   node scripts/keep-honest/keep-honest.mjs --fix     → aplica fixes whitelisted
 *
 * Exit code: 0 si todo ok/degraded-info, 1 si hay drift critical/high.
 */
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
import { signedFetch } from '../lib/sidecar-sign.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REGISTRY = path.join(ROOT, 'scripts', 'keep-honest', 'claims.json');
const args = new Set(process.argv.slice(2));
const TIMEOUT_MS = 30_000;

function loadEnvKey() {
  try {
    const env = readFileSync(path.join(ROOT, '.env'), 'utf8');
    const m = env.match(/^SIDECAR_API_KEY=(.+)$/m);
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
  } catch { return ''; }
}
const SIDECAR_KEY = loadEnvKey();

async function probeHttp(p) {
  const headers = {};
  if (SIDECAR_KEY) headers['x-sidecar-key'] = SIDECAR_KEY;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await signedFetch(p.url, { method: p.method || 'GET', headers, signal: ctrl.signal });
    const body = await res.text().catch(() => '');
    if (p.expect_status != null) {
      return res.status === p.expect_status ? { status: 'ok', detail: `HTTP ${res.status}` } : { status: 'drift', detail: `HTTP ${res.status} (esperado ${p.expect_status})` };
    }
    const re = new RegExp(p.expect || '.', 'i');
    return re.test(body) ? { status: 'ok', detail: 'body match' } : { status: 'drift', detail: 'body no match' };
  } catch (e) {
    return { status: 'error', detail: String(e.message || e).slice(0, 120) };
  } finally { clearTimeout(t); }
}

function probeFile(p, negate = false) {
  const fp = path.join(ROOT, p.path);
  if (!existsSync(fp)) return { status: 'error', detail: `no existe ${p.path}` };
  const content = readFileSync(fp, 'utf8');
  const re = new RegExp(p.pattern, 'm');
  const found = re.test(content);
  const ok = negate ? !found : found;
  return ok
    ? { status: 'ok', detail: negate ? 'ausente ✓' : 'match ✓' }
    : { status: 'drift', detail: negate ? `presente (prohibido): ${p.pattern}` : `sin match: ${p.pattern}` };
}

function probeCmd(p) {
  try {
    const out = execSync(p.cmd, {
      cwd: p.cwd ? path.join(ROOT, p.cwd) : ROOT,
      timeout: TIMEOUT_MS,
      encoding: 'utf8',
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const combined = `${out}`;
    if (p.expect != null) {
      const re = new RegExp(String(p.expect), 'i');
      return re.test(combined) ? { status: 'ok', detail: combined.trim().slice(0, 100) } : { status: 'drift', detail: `output sin expect "${p.expect}": ${combined.trim().slice(0, 100)}` };
    }
    return { status: 'ok', detail: combined.trim().slice(0, 100) };
  } catch (e) {
    return { status: 'error', detail: String(e.message || e).slice(0, 160) };
  }
}

function applyFix(claim) {
  const f = claim.fix;
  if (!f) return { applied: false, reason: 'sin fix declarado' };
  if (f.type === 'append_env_example') {
    const fp = path.join(ROOT, '.env.example');
    const content = existsSync(fp) ? readFileSync(fp, 'utf8') : '';
    if (content.includes(f.var)) return { applied: false, reason: 'ya declarada' };
    appendFileSync(fp, `\n# AUTO-DECLARED by keep-honest (${new Date().toISOString().slice(0, 10)})\n${f.var}=\n`);
    return { applied: true, detail: `${f.var} agregada a .env.example` };
  }
  return { applied: false, reason: `fix type desconocido: ${f.type}` };
}

async function runProbe(claim) {
  const p = claim.probe || {};
  switch (p.type) {
    case 'http': return probeHttp(p);
    case 'file_contains': return probeFile(p, false);
    case 'file_not_contains': return probeFile(p, true);
    case 'cmd': return probeCmd(p);
    default: return { status: 'error', detail: `probe type desconocido: ${p.type}` };
  }
}

async function main() {
  const registry = JSON.parse(readFileSync(REGISTRY, 'utf8'));
  const results = [];
  for (const claim of registry.claims) {
    const r = await runProbe(claim);
    let status = r.status;
    // ttl_days: si el claim es un riesgo aceptado y su probe sigue "ok", queda ok;
    // el ttl solo informa caducidad del aceptado (revisión periódica humana/agente).
    if (args.has('--fix') && status === 'drift') {
      const fx = applyFix(claim);
      if (fx.applied) { status = 'fixed'; r.detail += ` | fix: ${fx.detail}`; }
    }
    results.push({ id: claim.id, claim: claim.claim, lense: claim.lense, severity: claim.severity, status, detail: r.detail, ttl_days: claim.ttl_days || null });
  }
  const order = { drift: 0, error: 1, fixed: 2, ok: 3 };
  results.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  const bad = results.filter(r => (r.status === 'drift' || r.status === 'error') && ['critical', 'high'].includes(r.severity));
  const summary = {
    generated_at: new Date().toISOString(),
    total: results.length,
    ok: results.filter(r => r.status === 'ok').length,
    drift: results.filter(r => r.status === 'drift').length,
    error: results.filter(r => r.status === 'error').length,
    fixed: results.filter(r => r.status === 'fixed').length,
    blocking: bad.length,
    results,
  };
  if (args.has('--json')) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    for (const r of results) console.log(`[${r.status.toUpperCase().padEnd(5)}] ${r.id} — ${r.detail}`);
    console.log(`\n${summary.ok} ok · ${summary.drift} drift · ${summary.error} error · ${summary.fixed} fixed · ${summary.blocking} blocking`);
  }
  if (args.has('--md')) {
    const md = `# KeepHonest — ${summary.generated_at}\n\n| Estado | Claim | Lente | Sev | Detalle |\n|---|---|---|---|---|\n` +
      results.map(r => `| ${r.status} | ${r.id} | ${r.lense} | ${r.severity} | ${r.detail.replace(/\|/g, '/')} |`).join('\n');
    writeFileSync(path.join(ROOT, 'reports', 'keep-honest-latest.md'), md);
  }
  process.exit(bad.length ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
