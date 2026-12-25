#!/usr/bin/env node
/**
 * orchestrator.mjs — Pipeline de deploy self-hosted "ByeBut Deploy".
 *
 * Flujo: fetch → detectar drift (origin/main nuevo o HEAD movido) →
 * pull --ff-only si hace falta → clasificar paths → build/reload por
 * servicio → health-gate → ledger. Falla honesto: nunca fuerza pull
 * sobre dirty tree ni marca deployed-sha si el health-gate falla.
 *
 * Uso:
 *   node scripts/deploy/orchestrator.mjs [--dry-run] [--reason manual|poll|webhook]
 *   node scripts/deploy/orchestrator.mjs --rollback
 *   node scripts/deploy/orchestrator.mjs --status
 *
 * Estado (gitignored, .local-runtime/):
 *   deployed-sha          último SHA deployado OK
 *   deploy.lock           single-flight (pid + timestamp)
 *   deploy-ledger.jsonl   un registro por intento
 *   deploy-status.json    último resultado (para /status del server)
 */
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from '../setup/dev.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_DIR = join(ROOT, '.local-runtime');
const DEPLOYED_PATH = join(RUNTIME_DIR, 'deployed-sha');
const BASELINE_PATH = join(RUNTIME_DIR, 'baseline-sha');
const LOCK_PATH = join(RUNTIME_DIR, 'deploy.lock');
const LEDGER_PATH = join(RUNTIME_DIR, 'deploy-ledger.jsonl');
const STATUS_PATH = join(RUNTIME_DIR, 'deploy-status.json');
const IS_WINDOWS = process.platform === 'win32';
const DRY_RUN = process.argv.includes('--dry-run');
const ROLLBACK = process.argv.includes('--rollback');
const STATUS_ONLY = process.argv.includes('--status');
const reasonArgIdx = process.argv.indexOf('--reason');
const REASON = reasonArgIdx > -1 ? process.argv[reasonArgIdx + 1] : 'manual';
const LOCK_STALE_MS = 45 * 60 * 1000; // un deploy más largo que esto es sospechoso

// pm2 puede spawnear con env incompleto (sin USERPROFILE/HOME) → git no
// encuentra el credential manager y el fetch cuelga pidiendo auth.
// GIT_TERMINAL_PROMPT=0 hace que falle rápido en vez de colgar 60s.
function baseEnv() {
  const home = process.env.USERPROFILE || process.env.HOME || homedir();
  return {
    ...process.env,
    USERPROFILE: process.env.USERPROFILE || home,
    HOME: process.env.HOME || home,
    GIT_TERMINAL_PROMPT: '0',
  };
}

mkdirSync(RUNTIME_DIR, { recursive: true });

const logLines = [];
function log(msg) {
  const line = `[deploy ${new Date().toISOString()}] ${msg}`;
  console.log(line);
  logLines.push(line);
}

function git(args, opts = {}) {
  const res = spawnSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: IS_WINDOWS,
    windowsHide: true,
    env: baseEnv(),
    ...opts,
  });
  return {
    ok: res.status === 0,
    out: (res.stdout || '').trim(),
    err: (res.stderr || '').trim(),
  };
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

function acquireLock() {
  if (existsSync(LOCK_PATH)) {
    try {
      const st = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
      if (pidAlive(st.pid) && Date.now() - st.startedAt < LOCK_STALE_MS) {
        return { ok: false, holder: st };
      }
    } catch {
      /* lock ilegible → se roba */
    }
  }
  writeFileSync(LOCK_PATH, JSON.stringify({ pid: process.pid, startedAt: Date.now() }));
  return { ok: true };
}

function releaseLock() {
  try {
    const st = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
    if (st.pid === process.pid) rmSync(LOCK_PATH, { force: true });
  } catch {
    /* noop */
  }
}

function ledger(entry) {
  appendFileSync(LEDGER_PATH, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n');
}

function writeStatus(status) {
  writeFileSync(STATUS_PATH, JSON.stringify({ ...status, ts: new Date().toISOString() }, null, 2));
}

function readDeployedSha() {
  try {
    return readFileSync(DEPLOYED_PATH, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

function readBaselineSha() {
  try {
    return readFileSync(BASELINE_PATH, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

function httpOk(url, timeoutMs = 8000) {
  return new Promise((resolveOk) => {
    const req = request(url, { method: 'GET', timeout: timeoutMs }, (res) => {
      res.resume();
      resolveOk(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('timeout', () => {
      req.destroy();
      resolveOk(false);
    });
    req.on('error', () => resolveOk(false));
    req.end();
  });
}

/** Clasifica paths cambiados → acciones de deploy. */
function classify(changedPaths) {
  const actions = { sidecars: new Set(), apiReload: false, webBuild: false, notes: [] };
  const dirs = new Set();
  for (const p of changedPaths) {
    const top = p.split('/')[0];
    if (top === 'landing-next') actions.webBuild = true;
    else if (['server', 'packages'].includes(top) || p === 'package.json' || p === 'package-lock.json')
      actions.apiReload = true;
    else if (top === 'rust-shared-modules') SIDECARS.forEach((s) => dirs.add(s.dir));
    else if (/^rust-[^/]+$/.test(top) || top === 'rust-sidecar') dirs.add(top);
    else if (top === 'supabase') actions.notes.push('supabase: revisar migraciones manualmente');
    else actions.notes.push(`${top}: docs/config — sin rebuild`);
  }
  // dirs de crate → sidecars que viven ahí (varios pueden compartir dir)
  for (const d of dirs) {
    for (const s of SIDECARS.filter((s) => s.dir === d)) actions.sidecars.add(s.name);
  }
  return actions;
}

/** Paths con cambios sin commitear (dirty tree) que dispararían build.
 *  El deploy compila el working tree, no el commit: WIP ajeno sin
 *  commitear en dirs buildeables rompe el build (visto 2026-12-24:
 *  sidecar_auth WIP → cargo falló, deploy abortado). */
function dirtyBuildPaths() {
  const st = git(['status', '--porcelain']);
  if (!st.ok || !st.out) return [];
  const dirty = [];
  for (const line of st.out.split('\n')) {
    if (!line.trim()) continue;
    let p = line.slice(3).trim();
    const arrow = p.indexOf(' -> ');
    if (arrow > -1) p = p.slice(arrow + 4);
    dirty.push(p.replace(/^"|"$/g, ''));
  }
  return dirty.filter((p) => {
    const top = p.split('/')[0];
    return (
      top === 'landing-next' ||
      ['server', 'packages'].includes(top) ||
      p === 'package.json' ||
      p === 'package-lock.json' ||
      top === 'rust-shared-modules' ||
      /^rust-[^/]+$/.test(top)
    );
  });
}

async function runStep(name, fn) {
  log(`── step: ${name}`);
  const t0 = Date.now();
  const res = await fn();
  log(`   ${res.ok ? 'OK' : 'FAIL'} en ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return res;
}

/** Estados formales del pipeline (visibles en deploy-status.json). */
const DEPLOY_STATES = [
  'pending',
  'fetching',
  'gates',
  'sidecar_rebuild',
  'api_reload',
  'web_build',
  'health',
  'deployed',
  'failed',
  'rolled_back',
];

function setState(entry, state) {
  if (!DEPLOY_STATES.includes(state)) state = 'failed';
  entry.state = state;
  entry.phases = entry.phases || [];
  entry.phases.push({ state, at: new Date().toISOString() });
}

/** Health gate núcleo: servicios públicos/sidecars críticos siempre verificados,
 *  más cualquier sidecar modificado por el deploy. */
const CORE_HEALTH = [
  { name: 'byebut-landing', health: 'http://127.0.0.1:3100/' },
  { name: 'byebut-api', health: 'http://127.0.0.1:3102/health' },
  { name: 'rust-autonomous-sidecar', health: 'http://127.0.0.1:8084/health' },
  { name: 'rust-prediction-sidecar', health: 'http://127.0.0.1:8087/health' },
  { name: 'rust-media-sidecar', health: 'http://127.0.0.1:8083/health' },
  { name: 'rust-llm-sidecar', health: 'http://127.0.0.1:8092/health' },
  { name: 'rust-dev-core-gateway', health: 'http://127.0.0.1:4040/health' },
];

function runCmd(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: IS_WINDOWS,
    windowsHide: true,
    timeout: opts.timeoutMs,
    env: { ...baseEnv(), ...opts.env },
  });
  return {
    ok: res.status === 0,
    out: `${res.stdout || ''}\n${res.stderr || ''}`.trim(),
  };
}

async function healthCheckServices(sidecarNames) {
  const results = [];
  for (const name of sidecarNames) {
    const svc = SIDECARS.find((s) => s.name === name);
    if (!svc) continue;
    const ok = await httpOk(svc.health);
    results.push({ name, health: svc.health, ok });
    if (!ok) log(`   health FAIL ${name} (${svc.health})`);
  }
  return results;
}

async function main() {
  const startedAt = Date.now();
  const lock = acquireLock();
  if (!lock.ok) {
    console.log(`[deploy] otro deploy en curso (pid ${lock.holder?.pid}) — salgo`);
    process.exit(0);
  }

  const deployedSha = readDeployedSha();
  const headSha = git(['rev-parse', 'HEAD']).out;
  const entry = {
    reason: REASON,
    from: deployedSha,
    to: headSha,
    state: 'pending',
    phases: [],
    actions: [],
    ok: false,
    errors: [],
  };
  setState(entry, 'pending');

  try {
    if (STATUS_ONLY) {
      console.log(JSON.stringify({ deployed: deployedSha, baseline: readBaselineSha(), head: headSha, status: existsSync(STATUS_PATH) ? JSON.parse(readFileSync(STATUS_PATH, 'utf8')) : null }, null, 2));
      return;
    }

    if (ROLLBACK) {
      // Redeploy del estado conocido-bueno: revierte el RANGO deployedSha..HEAD
      // (no solo HEAD — cubre deploys con varios commits). El árbol resultante
      // equivale al último SHA sano; historial preservado, rama intacta.
      // Conflictos → aborta sin tocar nada (fail closed).
      const range = deployedSha ? `${deployedSha}..HEAD` : 'HEAD';
      const rev = git(['revert', '--no-edit', range]);
      if (!rev.ok) throw new Error(`git revert ${range} falló: ${rev.err.slice(0, 300)}`);
      log(`rollback: revert del rango ${range.slice(0, 20)} aplicado — árbol ≈ deployed-sha`);
      entry.actions.push(`git-revert:${range}`);
      setState(entry, 'rolled_back');
      // cae al flujo normal: HEAD cambió → diff deployedSha..HEAD incluye el revert
    }

    // 1. Fetch
    setState(entry, 'fetching');
    const fetchRes = runCmd('git', ['fetch', 'origin', '--prune'], { timeoutMs: 120_000 });
    if (!fetchRes.ok) {
      entry.errors.push(`git fetch falló: ${fetchRes.out.slice(0, 300)}`);
      throw new Error('fetch-failed');
    }

    // 2. ¿origin/main tiene commits que HEAD no tiene? → pull --ff-only
    const remoteSha = git(['rev-parse', 'origin/main']).out;
    const headNow = git(['rev-parse', 'HEAD']).out;
    const behind = git(['rev-list', '--count', 'HEAD..origin/main']).out;
    if (behind && parseInt(behind, 10) > 0) {
      if (DRY_RUN) {
        log(`[dry-run] origin/main está ${behind} commits adelante — haría pull --ff-only`);
      } else {
        const pull = git(['merge', '--ff-only', 'origin/main']);
        if (!pull.ok) {
          entry.errors.push(`pull --ff-only rechazado (¿dirty tree o divergencia?): ${pull.err.slice(0, 300)}`);
          throw new Error('pull-failed');
        }
        log(`pull --ff-only: +${behind} commits de origin/main`);
        entry.actions.push(`pull+${behind}`);
      }
    }

    const targetSha = git(['rev-parse', 'HEAD']).out;
    entry.to = targetSha;

    // 3. ¿Hay algo que deployar?
    if (!deployedSha) {
      // Baseline: se registra el SHA de referencia para el primer diff, pero
      // NO se marca como desplegado (no hubo build ni health check).
      if (!DRY_RUN) writeFileSync(BASELINE_PATH, targetSha);
      entry.ok = true;
      entry.actions.push('baseline-recorded (sin deploy)');
      setState(entry, 'deployed');
      log(`baseline: baseline-sha = ${targetSha.slice(0, 8)} (sin deploy — deployed-sha sigue vacío)`);
      return;
    }
    if (targetSha === deployedSha && !ROLLBACK) {
      entry.ok = true;
      entry.actions.push('no-changes');
      log('no-changes: HEAD == deployed-sha');
      return;
    }

    // 4. Clasificar
    setState(entry, 'gates');
    const diffBase = deployedSha || readBaselineSha() || 'HEAD~1';
    const diff = git(['diff', '--name-only', `${diffBase}..${targetSha}`]);
    if (!diff.ok) throw new Error(`git diff falló: ${diff.err}`);
    const changedPaths = diff.out ? diff.out.split('\n').filter(Boolean) : [];
    const actions = classify(changedPaths);
    log(`cambios: ${changedPaths.length} paths → sidecars=[${[...actions.sidecars].join(',')}] api=${actions.apiReload} web=${actions.webBuild}`);
    entry.changedPaths = changedPaths.length;

    // Sin acciones de build no hay nada que deployar — no marcar deployed-sha
    // sin haber buildeado/healthcheckeado (spec: baseline ≠ deployed).
    if (actions.sidecars.size === 0 && !actions.apiReload && !actions.webBuild) {
      entry.ok = true;
      entry.actions.push('no-changes');
      setState(entry, 'deployed');
      log('no-changes: diff sin paths buildeables — no se toca deployed-sha');
      return;
    }

    // 4b. Dirty-tree guard: si hay WIP sin commitear en paths buildeables,
    // el build compilaría código que no es el commit deployado → abortar.
    const dirty = dirtyBuildPaths();
    if (dirty.length > 0) {
      entry.dirtyPaths = dirty.slice(0, 50);
      if (DRY_RUN) {
        log(`[dry-run] dirty-tree: ${dirty.length} paths sin commitear buildeables → abortaría`);
      } else {
        entry.errors.push(`dirty-tree: ${dirty.length} paths sin commitear en dirs buildeables`);
        log(`dirty-tree: ${dirty.length} paths sin commitear buildeables → abort (commitear/stashear el WIP primero)`);
        log(`   ${dirty.slice(0, 10).join(', ')}${dirty.length > 10 ? '…' : ''}`);
        throw new Error('dirty-tree');
      }
    }

    if (DRY_RUN) {
      entry.ok = true;
      entry.actions.push('dry-run');
      log('[dry-run] clasificación hecha, no se ejecuta nada');
      return;
    }

    // 4c. Claims gate (truth gate): si el deploy toca superficie pública
    // (web build, api reload) o sidecars que pueden cambiar capacidades
    // visibles, un claim publicado roto frena el deploy.
    // BYEBUT_DEPLOY_SKIP_CLAIMS=1 lo bypasea (emergencias, claim ya corregido
    // en el próximo commit). Legal gate es warn — los pending son deuda
    // conocida, no bloquean.
    if (actions.webBuild || actions.apiReload || actions.sidecars.size > 0) {
      const claimsGate = await runStep('claims:verify gate', async () => {
        const res = runCmd('node', ['scripts/claims/verify-claims.mjs', '--json'], { timeoutMs: 120_000 });
        let counts = {};
        try {
          counts = JSON.parse(res.out).counts ?? {};
        } catch {
          /* JSON inválido → se trata como no-ejecutable, no como FAIL */
        }
        const fails = counts.FAIL ?? 0;
        return { ok: res.ok && fails === 0, detail: `PASS:${counts.PASS ?? '?'} WARN:${counts.WARN ?? '?'} FAIL:${fails} SKIP:${counts.SKIP ?? '?'}` };
      });
      entry.actions.push(`claims-gate:${claimsGate.ok ? 'ok' : 'FAIL'}`);
      if (!claimsGate.ok && process.env.BYEBUT_DEPLOY_SKIP_CLAIMS !== '1') {
        entry.errors.push('claims-gate: claims publicados rotos — deploy abortado (BYEBUT_DEPLOY_SKIP_CLAIMS=1 para bypasear)');
        log(`claims-gate FAIL (${claimsGate.detail}) → abort`);
        throw new Error('claims-gate');
      }
      if (!claimsGate.ok) log(`claims-gate FAIL bypaseado por BYEBUT_DEPLOY_SKIP_CLAIMS=1 (${claimsGate.detail})`);
      else log(`claims-gate ok (${claimsGate.detail})`);

      const legalGate = await runStep('legal:check (warn)', async () => {
        const res = runCmd('node', ['scripts/legal/legal-check.mjs', '--json'], { timeoutMs: 30_000 });
        try {
          const j = JSON.parse(res.out);
          const blockers = (j.rows ?? []).filter((r) => r.verdict === 'pending' || r.verdict === 'missing').length;
          return { ok: true, detail: `${blockers} verticales no publicables (deuda conocida)` };
        } catch {
          return { ok: true, detail: 'legal-check no devolvió JSON' };
        }
      });
      log(`legal-gate warn: ${legalGate.detail}`);
    }

    // 5. Ejecutar acciones
    const failures = [];

    if (actions.sidecars.size > 0) {
      setState(entry, 'sidecar_rebuild');
      const dirs = [...new Set(SIDECARS.filter((s) => actions.sidecars.has(s.name)).map((s) => s.dir))];
      const step = await runStep(`rebuild sidecars (${dirs.join(', ')})`, async () => {
        const res = runCmd('node', ['scripts/setup/rebuild-sidecar.mjs', ...dirs], { timeoutMs: 60 * 60 * 1000 });
        return { ok: res.ok, detail: res.out.slice(-2000) };
      });
      entry.actions.push(`rebuild:${dirs.join(',')}`);
      if (!step.ok) failures.push('sidecar-rebuild');
      const health = await healthCheckServices([...actions.sidecars]);
      entry.health = health;
      for (const h of health) if (!h.ok) failures.push(`health:${h.name}`);
    }

    if (actions.apiReload) {
      setState(entry, 'api_reload');
      const step = await runStep('reload byebut-api', async () => {
        const res = runCmd('pm2', ['reload', 'byebut-api', '--update-env'], { timeoutMs: 120_000 });
        return { ok: res.ok, detail: res.out.slice(-1000) };
      });
      entry.actions.push('reload:byebut-api');
      if (!step.ok) failures.push('api-reload');
      await new Promise((r) => setTimeout(r, 5000));
      const ok = await httpOk('http://127.0.0.1:3102/health');
      entry.health = [...(entry.health || []), { name: 'byebut-api', health: 'http://127.0.0.1:3102/health', ok }];
      if (!ok) failures.push('health:byebut-api');
    }

    if (actions.webBuild) {
      setState(entry, 'web_build');
      const step = await runStep('next build + reload byebut-landing', async () => {
        const build = runCmd('npm', ['run', 'build'], { timeoutMs: 45 * 60 * 1000 });
        if (!build.ok) return { ok: false, detail: build.out.slice(-2000) };
        const reload = runCmd('pm2', ['reload', 'byebut-landing', '--update-env'], { timeoutMs: 120_000 });
        return { ok: reload.ok, detail: reload.out.slice(-1000) };
      });
      entry.actions.push('build+reload:byebut-landing');
      if (!step.ok) failures.push('web-build');
      await new Promise((r) => setTimeout(r, 8000));
      const ok = await httpOk('http://127.0.0.1:3100/');
      entry.health = [...(entry.health || []), { name: 'byebut-landing', health: 'http://127.0.0.1:3100/', ok }];
      if (!ok) failures.push('health:byebut-landing');
    }

    // 6. Health gate final: núcleo siempre + sidecars modificados (dedup por health URL).
    setState(entry, 'health');
    {
      const healthSeen = new Set();
      const coreTargets = [...CORE_HEALTH];
      for (const name of actions.sidecars) {
        const svc = SIDECARS.find((s) => s.name === name);
        if (svc) coreTargets.push({ name: svc.name, health: svc.health });
      }
      for (const t of coreTargets) {
        if (healthSeen.has(t.health)) continue;
        healthSeen.add(t.health);
        const ok = await httpOk(t.health);
        entry.health = [...(entry.health || []), { name: t.name, health: t.health, ok }];
        if (!ok) {
          failures.push(`health:${t.name}`);
          log(`   health FAIL ${t.name} (${t.health})`);
        }
      }
    }

    entry.errors = failures;
    entry.ok = failures.length === 0;
    entry.durationMs = Date.now() - startedAt;
    setState(entry, entry.ok ? 'deployed' : 'failed');

    if (entry.ok) {
      writeFileSync(DEPLOYED_PATH, targetSha);
      log(`deploy OK → ${targetSha.slice(0, 8)} (${entry.durationMs}ms)`);
    } else {
      log(`deploy FAIL: ${failures.join(', ')} — deployed-sha NO se actualiza (reintenta en el próximo ciclo)`);
    }
  } catch (err) {
    entry.errors.push(String(err.message || err));
    entry.durationMs = Date.now() - startedAt;
    if (entry.state !== 'deployed') setState(entry, 'failed');
    log(`deploy abortado: ${err.message || err}`);
  } finally {
    if (!STATUS_ONLY) {
      ledger(entry);
      writeStatus({ ...entry, logTail: logLines.slice(-40) });
    }
    releaseLock();
  }

  process.exit(entry.ok ? 0 : 1);
}

main().catch((err) => {
  console.error('[deploy] error fatal:', err);
  process.exit(1);
});
