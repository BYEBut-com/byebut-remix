#!/usr/bin/env node
/**
 * pipeline-loop.mjs — Runner determinista fail-fast para las fases de verificación (1, 4 y 5)
 * de docs/PIPELINE_LOOP.md.
 *
 * Uso:
 *   node scripts/pipeline-loop.mjs
 *   node scripts/pipeline-loop.mjs --dry-run
 *   node scripts/pipeline-loop.mjs --stages=1,4,5
 *   node scripts/pipeline-loop.mjs --skip=test:unit
 *   node scripts/pipeline-loop.mjs --changed
 *   node scripts/pipeline-loop.mjs --include-optional
 *   node scripts/pipeline-loop.mjs --no-fail-fast --json
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const STAGES = [
  {
    number: 1,
    id: '1_configure_normalize',
    goal: 'Validar entorno, migraciones y completitud antes de tocar estado',
    steps: [
      { id: 'env:audit:strict', script: 'env:audit:strict', optional: false },
      { id: 'db:migrate:dry', script: 'db:migrate:dry', optional: false },
      { id: 'session:check', script: 'session:check', optional: true },
    ],
  },
  {
    number: 4,
    id: '4_wire_sync',
    goal: 'Verificar cableado entre capas y sincronización',
    steps: [
      { id: 'wiring:gate', script: 'wiring:gate', optional: false },
      { id: 'audit:wiring', script: 'audit:wiring', optional: false },
      { id: 'sync:canonical', script: 'sync:canonical', optional: true },
    ],
  },
  {
    number: 5,
    id: '5_compile_verify',
    goal: 'Chequear tipos, correr pruebas unitarias y verificar probes',
    steps: [
      { id: 'contracts:check', script: 'contracts:check', optional: false },
      { id: 'type-check:core', script: 'type-check:core', optional: false },
      { id: 'test:unit', script: 'test:unit', optional: false },
      { id: 'keep:honest', script: 'keep:honest', optional: true },
      { id: 'docs:verify', script: 'docs:verify', optional: true },
    ],
  },
];

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    failFast: true,
    includeOptional: false,
    changed: false,
    json: false,
    stages: [1, 4, 5],
    skip: new Set(),
  };

  for (const arg of argv) {
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--no-fail-fast') {
      opts.failFast = false;
    } else if (arg === '--include-optional') {
      opts.includeOptional = true;
    } else if (arg === '--changed') {
      opts.changed = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg.startsWith('--stages=')) {
      const raw = arg.slice('--stages='.length).trim();
      const parsed = raw
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      if (parsed.length > 0) opts.stages = parsed;
    } else if (arg.startsWith('--skip=')) {
      const raw = arg.slice('--skip='.length).trim();
      for (const item of raw.split(',')) {
        const key = item.trim();
        if (key) opts.skip.add(key);
      }
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Uso: node scripts/pipeline-loop.mjs [opciones]',
          '',
          'Opciones:',
          '  --dry-run           Muestra el plan sin ejecutar comandos',
          '  --stages=1,4,5      Ejecuta solo las fases indicadas (1, 4, 5)',
          '  --skip=id1,id2      Omite pasos puntuales por id',
          '  --changed           Limita checks pesados (test:unit) a archivos tocados en git diff',
          '  --include-optional  Incluye checks opcionales (session:check, sync:canonical, keep:honest, docs:verify)',
          '  --no-fail-fast      No frena en el primer fallo',
          '  --json              Emite el resumen final en JSON',
        ].join('\n'),
      );
      process.exit(0);
    }
  }

  return opts;
}

function loadPackageScripts() {
  const pkgPath = path.join(REPO_ROOT, 'package.json');
  if (!existsSync(pkgPath)) {
    throw new Error(`No se encontró package.json en ${pkgPath}`);
  }
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  return pkg.scripts ?? {};
}

function getChangedFiles() {
  const files = new Set();
  const cmds = [
    ['diff', '--name-only', '--diff-filter=ACMR', 'HEAD'],
    ['ls-files', '--others', '--exclude-standard'],
  ];
  for (const args of cmds) {
    const res = spawnSync('git', args, {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (res.status === 0 && res.stdout) {
      for (const line of res.stdout.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) files.add(trimmed.replace(/\\/g, '/'));
      }
    }
  }
  return [...files];
}

function runCommand(cmd, args) {
  const isWin = process.platform === 'win32';
  const startedAt = Date.now();
  const result = spawnSync(cmd, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    shell: isWin,
    env: process.env,
  });
  const durationMs = Date.now() - startedAt;
  const exitCode = result.status ?? (result.error ? 1 : 0);
  return { exitCode, durationMs, error: result.error?.message ?? null };
}

function runNpmScript(scriptName) {
  const isWin = process.platform === 'win32';
  return runCommand(isWin ? 'npm.cmd' : 'npm', ['run', scriptName]);
}

function runChangedUnitTests(changedJsFiles) {
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'npx.cmd' : 'npx';
  const quoted = changedJsFiles.map((f) => (isWin && f.includes(' ') ? `"${f}"` : f));
  return runCommand(cmd, ['vitest', 'related', '--run', '--config', 'vitest.config.ts', ...quoted]);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const scripts = loadPackageScripts();
  const selectedStages = STAGES.filter((s) => opts.stages.includes(s.number));
  const changedFiles = opts.changed ? getChangedFiles() : [];
  const changedJsFiles = changedFiles.filter((f) => /\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(f));

  if (selectedStages.length === 0) {
    console.error(`Ninguna fase válida seleccionada (--stages=${opts.stages.join(',')}). Disponibles: 1, 4, 5.`);
    process.exit(1);
  }

  const results = [];
  let aborted = false;

  if (!opts.json) {
    console.log(
      `[pipeline-loop] repo=${REPO_ROOT} stages=${selectedStages.map((s) => s.number).join(',')} failFast=${opts.failFast} dryRun=${opts.dryRun} optional=${opts.includeOptional} changed=${opts.changed}${opts.changed ? ` (${changedFiles.length} archivos, ${changedJsFiles.length} js/ts)` : ''}`,
    );
  }

  for (const stage of selectedStages) {
    if (aborted) break;
    if (!opts.json) {
      console.log(`\n=== Fase ${stage.id} — ${stage.goal} ===`);
    }

    for (const step of stage.steps) {
      if (aborted) break;

      if (step.optional && !opts.includeOptional) {
        results.push({ stage: stage.id, step: step.id, status: 'skipped', reason: 'optional', durationMs: 0 });
        continue;
      }

      if (opts.skip.has(step.id)) {
        results.push({ stage: stage.id, step: step.id, status: 'skipped', reason: 'flag:--skip', durationMs: 0 });
        if (!opts.json) console.log(`  [skip] ${step.id} (--skip)`);
        continue;
      }

      if (!Object.prototype.hasOwnProperty.call(scripts, step.script)) {
        results.push({
          stage: stage.id,
          step: step.id,
          status: 'fail',
          reason: `script "${step.script}" no existe en package.json`,
          durationMs: 0,
        });
        if (!opts.json) console.error(`  [fail] ${step.id} — script faltante en package.json`);
        if (opts.failFast) aborted = true;
        continue;
      }

      if (opts.changed && step.id === 'test:unit') {
        if (changedJsFiles.length === 0) {
          results.push({
            stage: stage.id,
            step: step.id,
            status: 'skipped',
            reason: 'flag:--changed (sin archivos js/ts modificados)',
            durationMs: 0,
          });
          if (!opts.json) console.log(`  [skip] ${step.id} (--changed: sin archivos js/ts modificados)`);
          continue;
        }
        if (opts.dryRun) {
          results.push({
            stage: stage.id,
            step: step.id,
            status: 'dry-run',
            command: `npx vitest related --run --config vitest.config.ts (${changedJsFiles.length} archivos)`,
            durationMs: 0,
          });
          if (!opts.json) {
            console.log(`  [dry-run] npx vitest related --run --config vitest.config.ts (${changedJsFiles.length} archivos)`);
          }
          continue;
        }
        if (!opts.json) {
          console.log(`  [run] npx vitest related --run --config vitest.config.ts (${changedJsFiles.length} archivos)`);
        }
        const outcome = runChangedUnitTests(changedJsFiles);
        const ok = outcome.exitCode === 0;
        results.push({
          stage: stage.id,
          step: step.id,
          status: ok ? 'ok' : 'fail',
          mode: 'changed',
          exitCode: outcome.exitCode,
          durationMs: outcome.durationMs,
          error: outcome.error,
        });
        if (!opts.json) {
          console.log(`  [${ok ? 'ok' : 'fail'}] ${step.id} [changed] (${outcome.durationMs}ms, exit=${outcome.exitCode})`);
        }
        if (!ok && opts.failFast) {
          aborted = true;
          if (!opts.json) {
            console.error(`\n[pipeline-loop] fail-fast activado en ${stage.id} / ${step.id}. Se aborta el resto del loop.`);
          }
        }
        continue;
      }

      if (opts.dryRun) {
        results.push({ stage: stage.id, step: step.id, status: 'dry-run', command: `npm run ${step.script}`, durationMs: 0 });
        if (!opts.json) console.log(`  [dry-run] npm run ${step.script}`);
        continue;
      }

      if (!opts.json) console.log(`  [run] npm run ${step.script}`);
      const outcome = runNpmScript(step.script);
      const ok = outcome.exitCode === 0;
      results.push({
        stage: stage.id,
        step: step.id,
        status: ok ? 'ok' : 'fail',
        exitCode: outcome.exitCode,
        durationMs: outcome.durationMs,
        error: outcome.error,
      });

      if (!opts.json) {
        console.log(`  [${ok ? 'ok' : 'fail'}] ${step.id} (${outcome.durationMs}ms, exit=${outcome.exitCode})`);
      }

      if (!ok && opts.failFast) {
        aborted = true;
        if (!opts.json) {
          console.error(`\n[pipeline-loop] fail-fast activado en ${stage.id} / ${step.id}. Se aborta el resto del loop.`);
        }
      }
    }
  }

  const failed = results.filter((r) => r.status === 'fail');
  const summary = {
    repo: 'byebut-remix',
    dryRun: opts.dryRun,
    failFast: opts.failFast,
    changed: opts.changed,
    changedFilesCount: changedFiles.length,
    aborted,
    total: results.length,
    ok: results.filter((r) => r.status === 'ok').length,
    failed: failed.length,
    skipped: results.filter((r) => r.status === 'skipped').length,
    dryRunSteps: results.filter((r) => r.status === 'dry-run').length,
    results,
  };

  if (opts.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(
      `\n[pipeline-loop] resumen: ok=${summary.ok} fail=${summary.failed} skip=${summary.skipped} dry=${summary.dryRunSteps} aborted=${summary.aborted}`,
    );
  }

  process.exit(failed.length > 0 ? 1 : 0);
}

main();
