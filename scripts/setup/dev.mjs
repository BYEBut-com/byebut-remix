#!/usr/bin/env node
/**
 * dev.mjs — Orquestador de desarrollo local multiplataforma para ByeBut.
 *
 * Comandos:
 *   node scripts/setup/dev.mjs up [--profile web|sidecars|all] [--only a,b] [--build|--no-build]
 *   node scripts/setup/dev.mjs status
 *   node scripts/setup/dev.mjs down [--session <id>|--all]
 *   node scripts/setup/dev.mjs list
 *
 * Perfiles:
 *   web       → stack web completo en foreground (start-local.mjs: Next.js +
 *               Express + rust-sidecar). Ctrl+C detiene todo. Es el mismo
 *               comportamiento que `npm run dev:all`.
 *   sidecars  → los 8 servicios Rust en background (detached), con estado en
 *               .local-runtime/devup-<session>.json para status/down.
 *   all       → sidecars en background + stack web en foreground.
 *
 * `--only nombre1,nombre2` filtra qué sidecars levantar (ver `list`).
 * `--build` fuerza `cargo build` de los seleccionados; por defecto solo se
 * compila lo que no tenga binario en target/debug. `--no-build` falla si falta.
 *
 * Estado: .local-runtime/ (gitignored). Los sidecars ya sanos en su puerto se
 * reutilizan y NO se registran como propios (no los mata `down`).
 */

import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_DIR = join(ROOT, '.local-runtime');
const IS_WINDOWS = process.platform === 'win32';
const EXE = IS_WINDOWS ? '.exe' : '';

// Espejo de scripts/setup/start-all-sidecars.ps1 — mantener sincronizado.
const SIDECARS = [
  {
    name: 'byebut-sidecar',
    dir: 'rust-sidecar',
    bin: 'byebut-sidecar',
    port: 8080,
    health: 'http://127.0.0.1:8080/health',
    env: { RUST_SIDECAR_PORT: '8080', RUST_LOG: 'info' },
  },
  {
    name: 'rust-ws-server',
    dir: 'rust-sidecar',
    bin: 'ws-server',
    port: 8085,
    health: 'http://127.0.0.1:8085/health',
    env: { WS_PORT: '8085', WS_HOST: '127.0.0.1', RUST_LOG: 'info' },
  },
  {
    name: 'rust-media-sidecar',
    dir: 'rust-media-sidecar',
    bin: 'rust-media-sidecar',
    port: 8083,
    health: 'http://127.0.0.1:8083/health',
    env: {
      RUST_MEDIA_SIDECAR_HOST: '127.0.0.1',
      RUST_MEDIA_SIDECAR_PORT: '8083',
      RUST_LOG: 'info',
    },
  },
  {
    name: 'rust-autonomous-sidecar',
    dir: 'rust-autonomous-sidecar',
    bin: 'rust-autonomous-sidecar',
    port: 8084,
    health: 'http://127.0.0.1:8084/health',
    env: {
      HOST: '127.0.0.1',
      RUST_AUTONOMOUS_SIDECAR_PORT: '8084',
      RUST_LOG: 'info',
      BATTERY_VERIFIER_INTERVAL_SECS: '600',
      // Writers (PatchAgent, WorkspaceWriterAgent, etc.) corren sin aprobación;
      // 'destructive' (disk_cleanup, etc.) siempre pide aprobación igual.
      BYEBUT_REPAIR_REQUIRE_APPROVAL: 'off',
    },
  },
  {
    name: 'rust-prediction-sidecar',
    dir: 'rust-prediction-sidecar',
    bin: 'rust-prediction-sidecar',
    port: 8087,
    health: 'http://127.0.0.1:8087/health',
    env: { HOST: '127.0.0.1', RUST_PREDICTION_SIDECAR_PORT: '8087', RUST_LOG: 'info' },
  },
  {
    name: 'rust-sidecar-core',
    dir: 'rust-sidecar-core',
    bin: 'rust-sidecar-core',
    port: 8091,
    health: 'http://127.0.0.1:8091/health',
    env: {
      HOST: '127.0.0.1',
      // 8091 canónico: 8080 es del monolito byebut-sidecar (mirror + L1).
      RUST_SIDECAR_CORE_PORT: '8091',
      RUST_MEDIA_SIDECAR_URL: 'http://127.0.0.1:8083',
      RUST_LOG: 'info',
    },
  },
  {
    name: 'rust-game-dev-sidecar',
    dir: 'rust-game-dev-sidecar',
    bin: 'rust-game-dev-sidecar',
    port: 8090,
    health: 'http://127.0.0.1:8090/health',
    env: {},
  },
  {
    name: 'rust-dev-core-gateway',
    dir: 'rust-dev-core-gateway',
    bin: 'rust-dev-core-gateway',
    port: 4040,
    health: 'http://127.0.0.1:4040/health',
    env: { GATEWAY_HOST: '127.0.0.1', GATEWAY_PORT: '4040', RUST_LOG: 'info' },
  },
];

// ---------- helpers ----------

function httpOk(url, timeoutMs = 2000) {
  return new Promise((resolveOk) => {
    const req = request(url, { method: 'GET', timeout: timeoutMs }, (res) => {
      res.resume();
      resolveOk(res.statusCode === 200);
    });
    req.on('timeout', () => {
      req.destroy();
      resolveOk(false);
    });
    req.on('error', () => resolveOk(false));
    req.end();
  });
}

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

function findBinary(svc) {
  const candidates = [
    join(ROOT, 'target', 'debug', `${svc.bin}${EXE}`),
    join(ROOT, svc.dir, 'target', 'debug', `${svc.bin}${EXE}`),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

function hasJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) return true;
  for (const envFile of [join(ROOT, '.env'), join(ROOT, 'rust-sidecar-core', '.env')]) {
    if (!existsSync(envFile)) continue;
    if (/^\s*JWT_SECRET\s*=\s*\S/m.test(readFileSync(envFile, 'utf8'))) return true;
  }
  return false;
}

function loadStateFiles() {
  if (!existsSync(RUNTIME_DIR)) return [];
  return readdirSync(RUNTIME_DIR)
    .filter((f) => /^devup-.+\.json$/.test(f))
    .map((f) => ({ file: join(RUNTIME_DIR, f), data: JSON.parse(readFileSync(join(RUNTIME_DIR, f), 'utf8')) }));
}

function saveState(session, services) {
  mkdirSync(RUNTIME_DIR, { recursive: true });
  writeFileSync(join(RUNTIME_DIR, `devup-${session}.json`), JSON.stringify({ session, services }, null, 2));
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (key === 'build' || key === 'no-build' || key === 'all') {
        args[key] = true;
      } else {
        args[key] = argv[i + 1];
        i += 1;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

// ---------- comandos ----------

async function cmdList() {
  console.log('Sidecars Rust disponibles (estado = health check en vivo):\n');
  for (const svc of SIDECARS) {
    const healthy = await httpOk(svc.health);
    const bin = findBinary(svc);
    console.log(
      `  ${svc.name.padEnd(26)} :${String(svc.port).padEnd(5)} ` +
        `${healthy ? 'UP     ' : 'down   '} ` +
        `bin:${bin ? 'sí' : 'NO (falta cargo build)'}`
    );
  }
}

async function cmdStatus() {
  const states = loadStateFiles();
  if (states.length === 0) {
    console.log('No hay sesiones dev.mjs registradas (.local-runtime/devup-*.json).');
  }
  for (const { file, data } of states) {
    console.log(`\nSesión ${data.session} (${file}):`);
    for (const svc of data.services) {
      const alive = pidAlive(svc.pid);
      const healthy = alive ? await httpOk(svc.healthUrl) : false;
      const state = healthy ? 'healthy' : alive ? 'running (sin health)' : 'dead';
      console.log(`  ${svc.name.padEnd(26)} pid:${String(svc.pid).padEnd(7)} :${svc.port}  ${state}`);
    }
  }
  console.log('\nStack web (Next.js + Express + rust-sidecar):');
  console.log('  Estado vía: npm run local:status:win  (Windows) — en POSIX revisar la terminal de `dev.mjs up --profile web`.');
}

async function cmdDown(args) {
  let states = loadStateFiles();
  if (args.session) {
    states = states.filter((s) => s.data.session === args.session);
    if (states.length === 0) {
      console.error(`Sesión no encontrada: ${args.session}`);
      process.exit(1);
    }
  } else if (!args.all && states.length > 1) {
    console.error('Hay varias sesiones dev.mjs. Usá --session <id> o --all.');
    process.exit(1);
  }

  for (const { file, data } of states) {
    for (const svc of data.services) {
      if (!pidAlive(svc.pid)) {
        console.log(`  ${svc.name}: ya no corría (pid ${svc.pid})`);
        continue;
      }
      try {
        process.kill(svc.pid, 'SIGTERM');
      } catch {
        /* noop */
      }
      // Grace corto y SIGKILL si sigue vivo.
      await sleep(1500);
      if (pidAlive(svc.pid)) {
        try {
          process.kill(svc.pid, 'SIGKILL');
        } catch {
          /* noop */
        }
      }
      console.log(`  detenido ${svc.name} (pid ${svc.pid})`);
    }
    rmSync(file, { force: true });
    console.log(`Sesión ${data.session} eliminada.`);
  }
  if (states.length === 0) console.log('No hay sesiones que detener.');
  console.log('Nota: el stack web no lo administra dev.mjs; se detiene con Ctrl+C en su terminal o npm run local:stop:win.');
}

async function buildSidecar(svc) {
  const manifest = join(ROOT, svc.dir, 'Cargo.toml');
  if (!existsSync(manifest)) {
    throw new Error(`No existe ${manifest}`);
  }
  console.log(`  compilando ${svc.name} (cargo build --bin ${svc.bin})...`);
  const res = spawnSync('cargo', ['build', '--manifest-path', manifest, '--bin', svc.bin], {
    cwd: join(ROOT, svc.dir),
    stdio: 'inherit',
    env: process.env,
  });
  if (res.status !== 0) {
    throw new Error(`cargo build de ${svc.name} falló (exit ${res.status})`);
  }
}

async function startSidecars(selected, { build, noBuild }) {
  if (!hasJwtSecret() && selected.some((s) => s.name === 'rust-sidecar-core')) {
    throw new Error('rust-sidecar-core requiere JWT_SECRET en el entorno o en .env (raíz o rust-sidecar-core/.env).');
  }

  const session = `${Date.now().toString(36)}-${process.pid}`;
  const spawned = [];

  for (const svc of selected) {
    if (await httpOk(svc.health)) {
      console.log(`  ${svc.name}: ya healthy en :${svc.port} — se reutiliza (no se registra).`);
      continue;
    }

    let binPath = findBinary(svc);
    if (!binPath) {
      if (noBuild) throw new Error(`${svc.name}: falta binario y se pasó --no-build. Corré sin --no-build o \`cargo build\` manual.`);
      await buildSidecar(svc);
      binPath = findBinary(svc);
      if (!binPath) throw new Error(`${svc.name}: cargo build terminó pero no se encontró el binario.`);
    } else if (build) {
      await buildSidecar(svc);
      binPath = findBinary(svc);
    }

    mkdirSync(RUNTIME_DIR, { recursive: true });
    const logBase = join(RUNTIME_DIR, `${svc.name}-devup-${session}`);
    const outFd = openSync(`${logBase}.out.log`, 'a');
    const errFd = openSync(`${logBase}.err.log`, 'a');

    const child = spawn(binPath, [], {
      cwd: join(ROOT, svc.dir),
      env: { ...process.env, ...svc.env },
      detached: true,
      stdio: ['ignore', outFd, errFd],
    });
    child.unref();
    spawned.push({ name: svc.name, pid: child.pid, port: svc.port, healthUrl: svc.health, startedAt: new Date().toISOString() });
    console.log(`  ${svc.name}: iniciado pid ${child.pid} en :${svc.port} (logs: ${logBase}.*.log)`);
  }

  if (spawned.length > 0) saveState(session, spawned);

  // Health wait (máx 120s total, como start-all-sidecars.ps1).
  const pending = [...spawned];
  const deadline = Date.now() + 120_000;
  while (pending.length > 0 && Date.now() < deadline) {
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      const svc = pending[i];
      const record = spawned.find((s) => s.name === svc.name);
      if (!pidAlive(record.pid)) {
        console.error(`  ${svc.name}: el proceso murió durante el arranque. Revisá ${RUNTIME_DIR}/${svc.name}-devup-${session}.err.log`);
        pending.splice(i, 1);
        continue;
      }
      if (await httpOk(svc.healthUrl)) {
        console.log(`  ${svc.name}: healthy`);
        pending.splice(i, 1);
      }
    }
    if (pending.length > 0) await sleep(2000);
  }
  for (const svc of pending) {
    console.error(`  ${svc.name}: NO respondió /health en 120s (sigue corriendo; logs en .local-runtime/).`);
  }

  return session;
}

function runWebForeground() {
  console.log('\nStack web: delegando en scripts/setup/start-local.mjs (Ctrl+C detiene todo).\n');
  const child = spawn(process.execPath, [join(ROOT, 'scripts', 'setup', 'start-local.mjs')], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, BYEBUT_DEV_WRAPPER: '1' },
  });
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => child.kill(sig));
  }
  child.on('exit', (code) => process.exit(code ?? 0));
}

async function cmdUp(args) {
  const profile = args.profile ?? 'all';
  const valid = ['web', 'sidecars', 'all'];
  if (!valid.includes(profile)) {
    console.error(`Perfil inválido: ${profile}. Usá: ${valid.join(', ')}`);
    process.exit(1);
  }

  const only = args.only ? args.only.split(',').map((s) => s.trim()).filter(Boolean) : null;
  let selected = SIDECARS;
  if (only) {
    const unknown = only.filter((n) => !SIDECARS.some((s) => s.name === n));
    if (unknown.length) {
      console.error(`Sidecars desconocidos: ${unknown.join(', ')}. Ver \`dev.mjs list\`.`);
      process.exit(1);
    }
    selected = SIDECARS.filter((s) => only.includes(s.name));
  }

  const wantsSidecars = profile === 'sidecars' || profile === 'all';
  const wantsWeb = profile === 'web' || profile === 'all';

  if (wantsSidecars) {
    console.log(`\n=== Levantando sidecars Rust (perfil: ${profile}${only ? `, only: ${only.join(',')}` : ''}) ===`);
    const build = args.build === true;
    const noBuild = args['no-build'] === true;
    await startSidecars(selected, { build, noBuild });
    console.log('\nListo. `node scripts/setup/dev.mjs status` para ver estado, `down --all` para frenar.');
  }

  if (wantsWeb) {
    runWebForeground();
  } else {
    console.log('Perfil sidecars: el stack web NO se levantó. Para web+sidecars usá --profile all.');
  }
}

// ---------- main ----------

const [command, ...rest] = process.argv.slice(2);
const args = parseArgs(rest);

const commands = { up: cmdUp, status: cmdStatus, down: cmdDown, list: cmdList };

if (!command || command === 'help' || command === '--help') {
  console.log('Uso: node scripts/setup/dev.mjs <up|status|down|list> [opciones]');
  console.log('  up      [--profile web|sidecars|all] [--only a,b] [--build|--no-build]');
  console.log('  status  Estado de sesiones dev.mjs + health checks.');
  console.log('  down    [--session <id>|--all] Detiene sidecars registrados.');
  console.log('  list    Lista sidecars con estado en vivo.');
  process.exit(command ? 0 : 1);
}

if (!commands[command]) {
  console.error(`Comando desconocido: ${command}`);
  process.exit(1);
}

commands[command](args).catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
