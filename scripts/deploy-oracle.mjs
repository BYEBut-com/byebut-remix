#!/usr/bin/env node
/**
 * Deploy Oracle — oráculo de pre-deploy.
 *
 * Antes de buildear/deployar, simula y predice qué va a fallar:
 * corre checks determinísticos, puntúa el riesgo con matemática exacta
 * y devuelve un veredicto GO / CAUTION / NO-GO.
 *
 * Checks (cada uno aporta score 0..100 y peso):
 *   typecheck   — tsc --noEmit -p tsconfig.core.json        peso 0.30
 *   session     — session:check (sidecars/stack/db)        peso 0.20
 *   sidecars    — health probes :8080/:8084/:8092/:3102     peso 0.15
 *   vulns       — npm audit --omit=dev (prod)              peso 0.15
 *   wiring      — wiring:gate                              peso 0.15
 *   dirty       — git status (informativo, peso 0.05)
 *
 * Veredicto: score>=80 GO | 50..79 CAUTION | <50 NO-GO
 * Salida: .agents/data/deploy-oracle/latest.json + resumen stdout.
 *
 * Uso: node scripts/deploy-oracle.mjs [--quick] [--json]
 *   --quick  salta wiring:gate y npm audit (solo checks rápidos)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, '.agents', 'data', 'deploy-oracle');
const QUICK = process.argv.includes('--quick');
const JSON_ONLY = process.argv.includes('--json');

function run(cmd, args, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    // npm es .cmd en Windows — spawn directo falla sin shell
    const isWin = process.platform === 'win32';
    const isNpm = cmd === 'npm';
    const bin = isWin && isNpm ? 'npm.cmd' : cmd;
    const p = spawn(bin, args, { cwd: ROOT, shell: isWin && isNpm, windowsHide: true });
    let out = '';
    const t = setTimeout(() => {
      p.kill('SIGKILL');
      resolve({ ok: false, ms: Date.now() - started, out: out.slice(-800), error: 'timeout' });
    }, timeoutMs);
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      clearTimeout(t);
      resolve({ ok: code === 0, code, ms: Date.now() - started, out: out.slice(-1200) });
    });
    p.on('error', (e) => {
      clearTimeout(t);
      resolve({ ok: false, ms: Date.now() - started, out: '', error: e.message });
    });
  });
}

async function probe(url, timeoutMs = 5000) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return { url, ok: r.status < 500, status: r.status, ms: Date.now() - t0 };
  } catch (e) {
    return { url, ok: false, status: 0, ms: Date.now() - t0, error: e.message };
  }
}

function clamp(v) {
  return Math.max(0, Math.min(100, v));
}

async function checkTypecheck() {
  const r = await run('npm', ['run', 'type-check:core'], 240000);
  const errors = (r.out.match(/error TS\d+/g) || []).length;
  // score: 100 sin errores, -15 por error, piso 0
  return {
    name: 'typecheck',
    ok: r.ok,
    ms: r.ms,
    score: r.ok ? 100 : clamp(100 - errors * 15),
    detail: r.ok ? 'sin errores' : `${errors} errores TS`,
    tail: r.out.slice(-300),
  };
}

async function checkSession() {
  const r = await run('node', ['scripts/setup/session-check.mjs'], 120000);
  const critical = (r.out.match(/CRITICAL|caído|down/gi) || []).length;
  return {
    name: 'session',
    ok: r.ok,
    ms: r.ms,
    score: r.ok ? 100 : clamp(100 - critical * 20 - 30),
    detail: r.ok ? 'session ok' : `exit ${r.code} — ${critical} críticos`,
    tail: r.out.slice(-300),
  };
}

async function checkSidecars() {
  const urls = [
    'http://127.0.0.1:8080/health',
    'http://127.0.0.1:8084/health',
    'http://127.0.0.1:8092/health',
    'http://127.0.0.1:3102/health',
  ];
  const probes = await Promise.all(urls.map((u) => probe(u)));
  const up = probes.filter((p) => p.ok).length;
  return {
    name: 'sidecars',
    ok: up === urls.length,
    ms: Math.max(...probes.map((p) => p.ms)),
    score: clamp((up / urls.length) * 100),
    detail: `${up}/${urls.length} healthy`,
    probes,
  };
}

async function checkVulns() {
  const r = await run('npm', ['audit', '--omit=dev', '--json'], 120000);
  let high = 0;
  let critical = 0;
  let total = 0;
  try {
    const j = JSON.parse(r.out);
    const v = j.metadata?.vulnerabilities || {};
    high = (v.high || 0) + (v.critical || 0);
    critical = v.critical || 0;
    total = (v.info || 0) + (v.low || 0) + (v.moderate || 0) + high;
  } catch {
    // npm audit puede devolver no-JSON si falla
  }
  const score = clamp(100 - critical * 30 - (high - critical) * 10 - Math.min(10, total));
  return {
    name: 'vulns',
    ok: critical === 0,
    ms: r.ms,
    score,
    detail: `${total} vulns prod (${critical} critical, ${high - critical} high)`,
  };
}

async function checkWiring() {
  const r = await run('npm', ['run', 'wiring:gate'], 180000);
  const fails = (r.out.match(/FAIL|✗|error/gi) || []).length;
  return {
    name: 'wiring',
    ok: r.ok,
    ms: r.ms,
    score: r.ok ? 100 : clamp(100 - fails * 10 - 40),
    detail: r.ok ? 'gate verde' : `exit ${r.code}`,
    tail: r.out.slice(-300),
  };
}

function checkDirty() {
  return run('git', ['status', '--porcelain'], 15000).then((r) => {
    const files = r.out.split('\n').filter(Boolean).length;
    return {
      name: 'dirty',
      ok: true,
      ms: r.ms,
      score: 100, // informativo — no penaliza
      detail: `${files} archivos sin commitear`,
    };
  });
}

const WEIGHTS = { typecheck: 0.3, session: 0.2, sidecars: 0.15, vulns: 0.15, wiring: 0.15, dirty: 0.05 };

async function main() {
  const checks = [];
  console.log('deploy-oracle: corriendo checks' + (QUICK ? ' (quick)' : ''));

  checks.push(await checkTypecheck());
  console.log(`  typecheck  ${checks.at(-1).ok ? '✓' : '✗'} ${checks.at(-1).detail} (${checks.at(-1).ms}ms)`);

  checks.push(await checkSidecars());
  console.log(`  sidecars   ${checks.at(-1).ok ? '✓' : '✗'} ${checks.at(-1).detail}`);

  checks.push(await checkSession());
  console.log(`  session    ${checks.at(-1).ok ? '✓' : '✗'} ${checks.at(-1).detail} (${checks.at(-1).ms}ms)`);

  if (!QUICK) {
    checks.push(await checkVulns());
    console.log(`  vulns      ${checks.at(-1).ok ? '✓' : '✗'} ${checks.at(-1).detail} (${checks.at(-1).ms}ms)`);
    checks.push(await checkWiring());
    console.log(`  wiring     ${checks.at(-1).ok ? '✓' : '✗'} ${checks.at(-1).detail} (${checks.at(-1).ms}ms)`);
  } else {
    // en quick, redistribuir pesos sobre los checks corridos
    delete WEIGHTS.vulns;
    delete WEIGHTS.wiring;
  }

  checks.push(await checkDirty());
  console.log(`  dirty      ${checks.at(-1).detail}`);

  // renormalizar pesos sobre checks presentes
  const wsum = checks.reduce((a, c) => a + (WEIGHTS[c.name] || 0), 0);
  const score = checks.reduce((a, c) => a + c.score * ((WEIGHTS[c.name] || 0) / wsum), 0);
  const verdict = score >= 80 ? 'GO' : score >= 50 ? 'CAUTION' : 'NO-GO';

  const report = {
    generated_at: new Date().toISOString(),
    score: +score.toFixed(2),
    verdict,
    quick: QUICK,
    checks,
    weights: WEIGHTS,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'latest.json'), JSON.stringify(report, null, 2));

  if (!JSON_ONLY) {
    console.log(`\ndeploy-oracle: score=${score.toFixed(1)} verdict=${verdict}`);
    for (const c of checks) {
      console.log(`  ${c.name.padEnd(10)} score=${String(c.score.toFixed(0)).padStart(3)}  ${c.detail}`);
    }
    console.log(`reporte: ${path.join(OUT_DIR, 'latest.json')}`);
  } else {
    console.log(JSON.stringify(report));
  }
  process.exit(verdict === 'NO-GO' ? 2 : 0);
}

main().catch((e) => {
  console.error('deploy-oracle fatal:', e.message);
  process.exit(1);
});
