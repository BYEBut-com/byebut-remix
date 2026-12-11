#!/usr/bin/env node
/**
 * cargo-serial.mjs — Serializador Node de builds/tests de Rust para Windows.
 *
 * Equivalente en Node del wrapper PowerShell `$env:USERPROFILE\.cargo\bin\
 * cargo-serial.ps1` (mutex `Global\ByeBut.CargoBuild`). Los builds concurrentes
 * sobre `target/` se pisan en Windows; este wrapper garantiza que cada
 * invocación de cargo corra de a una por máquina.
 *
 * Diferencia con el .ps1: el lock es un archivo en os.tmpdir() (NO un mutex de
 * Windows), así que NO coordina con procesos que usen el .ps1. Son dos
 * mecanismos independientes — migrar los callers al wrapper que se elija.
 *
 * Comandos:
 *   node scripts/setup/cargo-serial.mjs status
 *   node scripts/setup/cargo-serial.mjs build|test|check [crate] [--release] [--bin NAME ...] [--dry-run]
 *
 * `crate` puede pasarse como argumento posicional o `--crate <nombre>`.
 * Sin crate corre TODOS los crates en orden fijo. `--dry-run` muestra qué
 * correría sin ejecutar cargo ni tomar el lock.
 *
 * Lock: <tmpdir>/byebut-cargo-serial.lock (JSON: pid, ts, cmd, host).
 *   - Adquisición atómica con open('wx').
 *   - Espera con backoff exponencial (500ms → 5s cap).
 *   - Stale-lock: PID muerto o lock >30min sin heartbeat → se roba.
 *   - Heartbeat cada 30s refresca `ts` mientras el proceso tiene el lock,
 *     así un build largo no se considera stale.
 *   - Timeout total: BYEBUT_CARGO_SERIAL_TIMEOUT_SEC (default 300, espejo
 *     del .ps1) o `--timeout-sec <n>`.
 *   - Release en finally + handlers SIGINT/SIGTERM/SIGHUP.
 *
 * Log: cada invocación de cargo appenda una línea JSON a reports/cargo-serial.log
 *   {ts, crate, cmd, duration_ms, exit_code}.
 */

import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir, hostname } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const REPORTS_DIR = join(ROOT, 'reports');
const LOG_FILE = join(REPORTS_DIR, 'cargo-serial.log');
const LOCK_PATH = join(tmpdir(), 'byebut-cargo-serial.lock');

const STALE_MS = 30 * 60 * 1000;
const HEARTBEAT_MS = 30 * 1000;
const POLL_MIN_MS = 500;
const POLL_MAX_MS = 5000;
const DEFAULT_TIMEOUT_SEC = 300;

// Orden fijo de crates. rust-device-agent es standalone (Cargo.lock propio,
// fuera del workspace raíz); el resto son miembros del workspace de ROOT.
// Manifests verificados contra disco — si falta uno, se reporta y se saltea.
const CRATES = [
  'rust-sidecar',
  'rust-sidecar-core',
  'rust-shared-modules',
  'rust-media-sidecar',
  'rust-autonomous-sidecar',
  'rust-prediction-sidecar',
  'rust-llm-sidecar',
  'rust-game-dev-sidecar',
  'rust-dev-core-gateway',
  'rust-device-agent',
];

// ---------- helpers (espejo de dev.mjs / local-ports.mjs) ----------

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function fmtDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function crateManifest(crateName) {
  return join(ROOT, crateName, 'Cargo.toml');
}

function loadCrates(selectedName) {
  if (!selectedName) return CRATES;
  if (!CRATES.includes(selectedName)) {
    throw new Error(
      `Crate desconocido: ${selectedName}. Disponibles: ${CRATES.join(', ')}`
    );
  }
  return [selectedName];
}

// ---------- lock ----------

function readLock() {
  try {
    return JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
  } catch {
    return null; // archivo inexistente o JSON corrupto → tratar como libre/stale
  }
}

function isLockStale(lock) {
  if (!lock || !Number.isInteger(lock.pid)) return true;
  if (!pidAlive(lock.pid)) return true;
  const ts = Date.parse(lock.ts);
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > STALE_MS;
}

function writeLockFile(info) {
  writeFileSync(LOCK_PATH, JSON.stringify({ ...info, host: hostname() }, null, 2));
}

/** Heartbeat: refresca ts solo si el lock sigue siendo nuestro. */
function startHeartbeat(lockInfo) {
  const timer = setInterval(() => {
    const current = readLock();
    if (current && current.pid === lockInfo.pid && current.id === lockInfo.id) {
      try {
        writeLockFile({ ...current, ts: new Date().toISOString() });
      } catch {
        /* lock removido por otro — el release tampoco tocará nada ajeno */
      }
    }
  }, HEARTBEAT_MS);
  timer.unref?.();
  return timer;
}

function acquireLock(description, timeoutSec) {
  const deadline = Date.now() + timeoutSec * 1000;
  const lockInfo = {
    pid: process.pid,
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    ts: new Date().toISOString(),
    cmd: description,
  };
  let poll = POLL_MIN_MS;
  let lastWarnMin = -1;

  return (async () => {
    for (;;) {
      try {
        const fd = openSync(LOCK_PATH, 'wx');
        writeFileSync(fd, JSON.stringify({ ...lockInfo, host: hostname() }, null, 2));
        return lockInfo;
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }

      const existing = readLock();
      if (isLockStale(existing)) {
        // PID muerto o lock viejo → robar. rmSync force cubre race con otro robador.
        rmSync(LOCK_PATH, { force: true });
        continue;
      }

      const remainingSec = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      if (Date.now() >= deadline) {
        throw new Error(
          `[cargo-serial] Timeout tras ${timeoutSec}s esperando el lock de cargo ` +
            `(lo tiene pid ${existing.pid}: "${existing.cmd ?? '?'}" desde ${existing.ts}). ` +
            'Revisá procesos cargo/rustc o subí BYEBUT_CARGO_SERIAL_TIMEOUT_SEC.'
        );
      }

      // Warning una vez por minuto de espera (espejo del .ps1).
      const elapsedSec = timeoutSec - remainingSec;
      const minuteMark = Math.floor(elapsedSec / 60);
      if (minuteMark !== lastWarnMin) {
        lastWarnMin = minuteMark;
        if (minuteMark === 0) {
          console.log('[cargo-serial] Otro cargo está activo — esperando el lock global.');
        } else {
          console.log(`[cargo-serial] Siguiendo en espera... ${remainingSec}s restantes.`);
        }
      }

      await sleep(Math.min(poll, remainingSec * 1000 || poll));
      poll = Math.min(poll * 2, POLL_MAX_MS);
    }
  })();
}

function releaseLock(lockInfo) {
  if (!lockInfo) return;
  const current = readLock();
  // Solo borramos si el lock sigue siendo nuestro (pudo ser robado como stale).
  if (current && current.pid === lockInfo.pid && current.id === lockInfo.id) {
    rmSync(LOCK_PATH, { force: true });
  }
}

// ---------- ejecución ----------

// Hijo cargo activo (para matar su árbol en señales). Un solo cargo corre a
// la vez por proceso, así que una referencia module-level alcanza.
let activeChild = null;

function killActiveTree() {
  if (!activeChild || !activeChild.pid) return;
  if (process.platform === 'win32') {
    // /T mata el árbol (cargo → rustc → link). /F por si ignora señales.
    spawnSync('taskkill', ['/PID', String(activeChild.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  } else {
    try {
      process.kill(-activeChild.pid, 'SIGTERM'); // process group si detached
    } catch {
      try {
        activeChild.kill('SIGTERM');
      } catch {
        /* noop */
      }
    }
  }
}

function runCargo(crateName, subcommand, release, bins) {
  const manifest = crateManifest(crateName);
  const args = [
    subcommand,
    ...(release ? ['--release'] : []),
    ...bins.flatMap((bin) => ['--bin', bin]),
    '--manifest-path',
    manifest,
  ];
  return new Promise((resolveRun) => {
    const started = Date.now();
    // Sin shell: cargo.exe está en PATH (~/.cargo/bin) y los args con espacios
    // ("ByeBut Remix") no se re-escapan mal como pasaría con cmd.exe.
    const child = spawn('cargo', args, {
      cwd: join(ROOT, crateName),
      stdio: 'inherit',
      env: process.env,
      detached: process.platform !== 'win32',
      windowsHide: true,
    });
    activeChild = child;
    child.on('error', (err) => {
      if (activeChild === child) activeChild = null;
      console.error(`[cargo-serial] No se pudo lanzar cargo para ${crateName}: ${err.message}`);
      resolveRun({ code: 1, durationMs: Date.now() - started });
    });
    child.on('exit', (code, signal) => {
      if (activeChild === child) activeChild = null;
      resolveRun({
        code: code ?? (signal ? 1 : 0),
        durationMs: Date.now() - started,
      });
    });
  });
}

function logOperation(crateName, subcommand, durationMs, exitCode) {
  try {
    mkdirSync(REPORTS_DIR, { recursive: true });
    appendFileSync(
      LOG_FILE,
      JSON.stringify({
        ts: new Date().toISOString(),
        crate: crateName,
        cmd: subcommand,
        duration_ms: durationMs,
        exit_code: exitCode,
      }) + '\n'
    );
  } catch {
    /* el log nunca debe romper el build */
  }
}

async function runOne(crateName, subcommand, { dryRun, timeoutSec, release, bins }) {
  const manifest = crateManifest(crateName);
  if (!existsSync(manifest)) {
    console.error(`[cargo-serial] ${crateName}: falta ${manifest} — se saltea.`);
    return 0;
  }

  const binArgs = bins.flatMap((bin) => ['--bin', bin]);
  const cargoCommand = [
    subcommand,
    ...(release ? ['--release'] : []),
    ...binArgs,
  ].join(' ');
  const description = `cargo ${cargoCommand} ${crateName}`;
  if (dryRun) {
    console.log(`[dry-run] cargo ${cargoCommand} --manifest-path ${manifest}`);
    return 0;
  }

  console.log(`\n[cargo-serial] ${description} — esperando lock...`);
  const lockInfo = await acquireLock(description, timeoutSec);
  const heartbeat = startHeartbeat(lockInfo);

  // Si llega una señal mientras corre cargo: matar el árbol del hijo, liberar
  // el lock y salir con el código convencional (128+signo). Si el release no
  // llega a correr, el stale-lock detection lo limpia (pid muerto).
  const onSignal = (sig, exitCode) => {
    killActiveTree();
    releaseLock(lockInfo);
    clearInterval(heartbeat);
    process.exit(exitCode);
  };
  const sigint = () => onSignal('SIGINT', 130);
  const sigterm = () => onSignal('SIGTERM', 143);
  const sighup = () => onSignal('SIGHUP', 129);
  process.on('SIGINT', sigint);
  process.on('SIGTERM', sigterm);
  process.on('SIGHUP', sighup);

  let result;
  try {
    result = await runCargo(crateName, subcommand, release, bins);
  } finally {
    clearInterval(heartbeat);
    releaseLock(lockInfo);
    process.off('SIGINT', sigint);
    process.off('SIGTERM', sigterm);
    process.off('SIGHUP', sighup);
    if (result) {
      logOperation(crateName, cargoCommand, result.durationMs, result.code);
    }
  }

  if (result.code !== 0) {
    console.error(`[cargo-serial] ${description} falló (exit ${result.code}, ${fmtDuration(result.durationMs)}).`);
  } else {
    console.log(`[cargo-serial] ${description} OK (${fmtDuration(result.durationMs)}).`);
  }
  return result.code;
}

// ---------- status ----------

function cmdStatus() {
  const lock = readLock();
  console.log('cargo-serial — estado del lock de builds Rust\n');
  console.log(`Lockfile: ${LOCK_PATH}`);
  if (!lock) {
    console.log('Estado: LIBRE (ningún cargo serializado corriendo)');
  } else {
    const alive = pidAlive(lock.pid);
    const ageMs = Date.now() - Date.parse(lock.ts ?? '');
    const stale = isLockStale(lock);
    console.log(`Estado: OCUPADO por pid ${lock.pid} (${alive ? 'vivo' : 'MUERTO'}) en ${lock.host ?? '?'}`);
    console.log(`  cmd: ${lock.cmd ?? '?'}`);
    console.log(`  desde: ${lock.ts} (${fmtDuration(Number.isNaN(ageMs) ? 0 : ageMs)} atrás)`);
    console.log(`  stale (se robaría): ${stale ? 'SÍ' : 'no'}`);
  }

  console.log(`\nCrates gestionados (${CRATES.length}):`);
  for (const c of CRATES) {
    const ok = existsSync(crateManifest(c));
    console.log(`  ${ok ? '✓' : '✗'} ${c}${ok ? '' : ' (sin Cargo.toml)'}`);
  }

  if (existsSync(LOG_FILE)) {
    const lines = readFileSync(LOG_FILE, 'utf8').trim().split('\n').filter(Boolean);
    const last = lines.slice(-5).map((l) => {
      try {
        const j = JSON.parse(l);
        return `  ${j.ts}  ${j.cmd.padEnd(5)} ${j.crate.padEnd(24)} ${fmtDuration(j.duration_ms).padStart(8)}  exit=${j.exit_code}`;
      } catch {
        return `  ${l}`;
      }
    });
    console.log(`\nÚltimas operaciones (reports/cargo-serial.log):`);
    console.log(last.join('\n'));
  }
}

// ---------- cli ----------

export function parseArgs(argv) {
  const args = {
    _: [],
    crate: null,
    bins: [],
    'dry-run': false,
    release: false,
    'timeout-sec': null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') {
      args['dry-run'] = true;
    } else if (a === '--release') {
      args.release = true;
    } else if (a === '--crate') {
      args.crate = argv[i + 1];
      i += 1;
    } else if (a === '--bin') {
      const bin = argv[i + 1];
      if (!bin || bin.startsWith('--')) throw new Error('--bin requiere un nombre');
      args.bins.push(bin);
      i += 1;
    } else if (a === '--timeout-sec') {
      args['timeout-sec'] = Number(argv[i + 1]);
      i += 1;
    } else if (a.startsWith('--')) {
      throw new Error(`Flag desconocido: ${a}`);
    } else {
      args._.push(a);
    }
  }
  return args;
}

const USAGE = `Uso:
  node scripts/setup/cargo-serial.mjs status
  node scripts/setup/cargo-serial.mjs <build|test|check> [crate] [--release] [--bin NAME ...] [--dry-run] [--timeout-sec N]

Sin crate corre todos en orden fijo. Env: BYEBUT_CARGO_SERIAL_TIMEOUT_SEC (default 300).`;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0];
  const positionalCrate = args._[1] ?? null;
  const selected = args.crate ?? positionalCrate;

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    console.log(USAGE);
    process.exit(command ? 0 : 1);
  }

  if (command === 'status') {
    cmdStatus();
    return;
  }

  if (!['build', 'test', 'check'].includes(command)) {
    console.error(`Comando desconocido: ${command}\n\n${USAGE}`);
    process.exit(1);
  }
  if (args.release && command !== 'build') {
    throw new Error('--release solo se puede usar con build');
  }

  const timeoutSec =
    args['timeout-sec'] ??
    (parseInt(process.env.BYEBUT_CARGO_SERIAL_TIMEOUT_SEC ?? '', 10) || DEFAULT_TIMEOUT_SEC);

  const crates = loadCrates(selected);
  const dryRun = args['dry-run'];
  if (dryRun) console.log(`[cargo-serial] dry-run: ${command} sobre ${crates.length} crate(s): ${crates.join(', ')}`);

  let failed = false;
  for (const crateName of crates) {
    const code = await runOne(crateName, command, {
      dryRun,
      timeoutSec,
      release: args.release,
      bins: args.bins,
    });
    if (code !== 0) {
      failed = true;
      break; // fail-fast: no seguir compilando si un crate rompe
    }
  }

  if (failed) process.exit(1);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
