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
 *   sidecars  → los 9 servicios Rust en background (detached), con estado en
 *               .local-runtime/devup-<session>.json para status/down.
 *   all       → sidecars en background + stack web en foreground.
 *
 * `--detach-web` (solo perfil web/all): en vez de foreground, spawnea
 * start-local.mjs detached — el comando retorna y el stack web queda en
 * background. Sus servicios se registran en .local-runtime/services-*.json
 * (supervisor ps1) y `down --all` los frena vía stop-local.ps1 (mata el
 * árbol de procesos). En POSIX el supervisor bash no escribe state file:
 * el detach funciona pero `down` no puede trackearlo — usar foreground.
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
// Exportado para scripts/setup/session-check.mjs (preflight de sesión).
export const SIDECARS = [
  {
    name: 'byebut-sidecar',
    portEnv: 'RUST_SIDECAR_PORT',
    dir: 'rust-sidecar',
    bin: 'byebut-sidecar',
    port: 8080,
    health: 'http://127.0.0.1:8080/health',
    // HOST loopback + NODE_ENV dev + RAILWAY_ENVIRONMENT vacío: el monolito
    // carga ../.env (raíz) vía dotenvy, que trae RAILWAY_ENVIRONMENT=production.
    // Sin estos overrides entra en modo producción → bindea 0.0.0.0 y NO monta
    // /api/v1/autonomous/* (solo en dev). Espejo de start-local.ps1.
    env: {
      HOST: '127.0.0.1',
      NODE_ENV: 'development',
      RAILWAY_ENVIRONMENT: '',
      RUST_SIDECAR_PORT: '8080',
      RUST_LOG: 'info',
    },
  },
  {
    name: 'rust-ws-server',
    portEnv: 'WS_PORT',
    dir: 'rust-sidecar',
    bin: 'ws-server',
    port: 8085,
    health: 'http://127.0.0.1:8085/health',
    env: { WS_PORT: '8085', WS_HOST: '127.0.0.1', RUST_LOG: 'info' },
  },
  {
    name: 'rust-media-sidecar',
    portEnv: 'RUST_MEDIA_SIDECAR_PORT',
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
    portEnv: 'RUST_AUTONOMOUS_SIDECAR_PORT',
    dir: 'rust-autonomous-sidecar',
    bin: 'rust-autonomous-sidecar',
    port: 8084,
    health: 'http://127.0.0.1:8084/health',
    env: {
      HOST: '127.0.0.1',
      RUST_AUTONOMOUS_SIDECAR_PORT: '8084',
      RUST_LOG: 'info',
      BATTERY_VERIFIER_INTERVAL_SECS: '21600',
      // Semantic RAG rebuild (embeddings Ollama): 4 workers saturaban el
      // CPU y congelaban actix (requests encolados >15s, health muerto).
      // 1 worker = rebuild más lento pero el sidecar sigue respondiendo.
      BYEBUT_EMBED_WORKERS: '1',
      // Writers (PatchAgent, WorkspaceWriterAgent, etc.) corren sin aprobación;
      // 'destructive' (disk_cleanup, etc.) siempre pide aprobación igual.
      BYEBUT_REPAIR_REQUIRE_APPROVAL: 'off',
      // Swarm Trainer: auto-entrenamiento continuo con gamificación
      // Intervalo en segundos (default 300=5min, 0=off)
      // OFF por defecto: quemaba ~2.500 runs/día de LLM en toys sintéticos.
      // Configurable en caliente: POST /api/v1/subagents/trainer/config {"interval_secs": N}
      BYEBUT_SWARM_TRAINER_INTERVAL_SECS: '0',
      // Multi-root del swarm: OptiCode queda registrado como workspace
      // escribible (`workspace:"opiticode"` en tasks/pipelines).
      BYEBUT_WORKSPACE_ROOTS:
        'abisalis=C:/Users/byebu/Desktop/AbisaliS;orbita=C:/Users/byebu/Desktop/ssgrok-workspace;opiticode=C:/Users/byebu/Downloads/opiticode;kova=C:/Users/byebu/Downloads/kova-club;nomad=C:/Users/byebu/Downloads/nomad-hacker-kit;aurelia=C:/Users/byebu/Downloads/aurelia-xr-casino;superarita=C:/Users/byebu/Downloads/superarita',
    },
  },
  {
    name: 'rust-prediction-sidecar',
    portEnv: 'RUST_PREDICTION_SIDECAR_PORT',
    dir: 'rust-prediction-sidecar',
    bin: 'rust-prediction-sidecar',
    port: 8087,
    health: 'http://127.0.0.1:8087/health',
    env: { HOST: '127.0.0.1', RUST_PREDICTION_SIDECAR_PORT: '8087', RUST_LOG: 'info' },
  },
  {
    name: 'rust-sidecar-core',
    portEnv: 'RUST_SIDECAR_CORE_PORT',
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
    portEnv: 'GAME_DEV_SIDECAR_PORT',
    dir: 'rust-game-dev-sidecar',
    bin: 'rust-game-dev-sidecar',
    port: 8090,
    health: 'http://127.0.0.1:8090/health',
    env: {},
  },
  {
    name: 'rust-dev-core-gateway',
    portEnv: 'GATEWAY_PORT',
    dir: 'rust-dev-core-gateway',
    bin: 'rust-dev-core-gateway',
    port: 4040,
    health: 'http://127.0.0.1:4040/health',
    env: {
      GATEWAY_HOST: '127.0.0.1',
      GATEWAY_PORT: '4040',
      RUST_LOG: 'info',
      // Workspace root = repo root: el sensor JSONL escribe en
      // .agents/data/gateway/ y el debt watcher escanea el monorepo.
      GATEWAY_WORKSPACE_ROOT: ROOT,
      // Filtro GUARDIAN: audit (default) — los findings HIGH se loguean
      // y persisten pero no bloquean hasta calibrar falsos positivos.
      GATEWAY_ENFORCE_MODE: 'audit',
      // Upstreams reales del stack (3100/3102/8091 — el gateway no carga .env).
      EXPRESS_BACKEND_URL: 'http://127.0.0.1:3102',
      NEXT_FRONTEND_URL: 'http://127.0.0.1:3100',
      RUST_SIDECAR_CORE_URL: 'http://127.0.0.1:8091',
    },
  },
  {
    name: 'rust-llm-sidecar',
    portEnv: 'BYEBUT_LLM_SIDECAR_PORT',
    dir: 'rust-llm-sidecar',
    bin: 'rust-llm-sidecar',
    port: 8092,
    health: 'http://127.0.0.1:8092/health',
    // cwd=ROOT a propósito (espejo PM2): su DB viva es ./llm_sidecar.db —
    // desde rust-llm-sidecar/ crearía una DB vacía nueva.
    cwd: '.',
    env: {
      BYEBUT_LLM_SIDECAR_HOST: '127.0.0.1',
      BYEBUT_LLM_SIDECAR_PORT: '8092',
      RUST_LOG: 'info',
    },
  },
  {
    // TECH_LEAD — director técnico autónomo: observa agentes del swarm,
    // diagnostica su código Rust, propone/mejora/verifica (cargo check)
    // y registra en battery. Puerto 8094 (8093 = analytics-engine).
    name: 'rust-tech-lead-sidecar',
    portEnv: 'BYEBUT_TECHLEAD_PORT',
    dir: 'rust-tech-lead-sidecar',
    bin: 'rust-tech-lead-sidecar',
    port: 8094,
    health: 'http://127.0.0.1:8094/health',
    env: {
      BYEBUT_TECHLEAD_HOST: '127.0.0.1',
      BYEBUT_TECHLEAD_PORT: '8094',
      RUST_LOG: 'info',
      // Mode auto: aplica patches que pasan cargo check; risk=high va a
      // aprobación humana. Kill-switch: BYEBUT_TECHLEAD=off o HALT file.
      BYEBUT_TECHLEAD_MODE: 'auto',
      BYEBUT_TECHLEAD_INTERVAL_SECS: '1800',
    },
  },
  {
    // SUPERARITA — gemelo digital robótico 3D con Bevy game engine.
    // Puerto 8096 (8095 = stt_server.py whisper; 8093 = analytics-engine).
    name: 'rust-superarita-sidecar',
    portEnv: 'SUPERARITA_SIDECAR_PORT',
    dir: 'rust-superarita-sidecar',
    bin: 'rust-superarita-sidecar',
    port: 8096,
    health: 'http://127.0.0.1:8096/health',
    env: {
      HOST: '127.0.0.1',
      SUPERARITA_SIDECAR_PORT: '8096',
      RUST_LOG: 'info',
    },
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

/** Mata un pid y su árbol de procesos (cmd.exe → binario real en launches WMI). */
function killTree(pid) {
  if (IS_WINDOWS) {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    return;
  }
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    /* noop */
  }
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

/**
 * Estado de los supervisores existentes (start-local.ps1 → services-*.json,
 * start-all-sidecars.ps1 → sidecars-*.json). ConvertTo-Json de PS puede
 * emitir objeto suelto cuando hay 1 solo servicio — normalizamos a array.
 */
function loadSupervisorStates() {
  if (!existsSync(RUNTIME_DIR)) return [];
  const out = [];
  for (const f of readdirSync(RUNTIME_DIR)) {
    const m = /^(services|sidecars)-(.+)\.json$/.exec(f);
    if (!m) continue;
    try {
      const raw = JSON.parse(readFileSync(join(RUNTIME_DIR, f), 'utf8'));
      const services = (Array.isArray(raw) ? raw : [raw]).filter(Boolean);
      out.push({ kind: m[1] === 'services' ? 'web' : 'sidecars', file: join(RUNTIME_DIR, f), services });
    } catch {
      /* state file corrupto — se ignora */
    }
  }
  return out;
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
      const key = a === '--detach' ? 'detach-web' : a.slice(2);
      if (key === 'build' || key === 'no-build' || key === 'all' || key === 'web' || key === 'detach-web') {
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
    console.log(`\nSesión dev.mjs ${data.session}:`);
    for (const svc of data.services) {
      const alive = pidAlive(svc.pid);
      const healthy = alive && svc.healthUrl ? await httpOk(svc.healthUrl) : false;
      const state = svc.kind === 'web-supervisor'
        ? alive ? 'corriendo (supervisor web)' : 'dead'
        : healthy ? 'healthy' : alive ? 'running (sin health)' : 'dead';
      const port = svc.port ? `:${svc.port}` : '';
      console.log(`  ${svc.name.padEnd(26)} pid:${String(svc.pid).padEnd(7)} ${port.padEnd(6)} ${state}`);
    }
  }

  // Supervisores externos (start-local.mjs / start-all-sidecars.ps1), incl. los
  // lanzados con --detach-web o manualmente con npm run dev:all.
  const sup = loadSupervisorStates();
  if (sup.length > 0) {
    console.log('\nSupervisores del stack (services-*.json / sidecars-*.json):');
    for (const s of sup) {
      const aliveCount = s.services.filter((sv) => pidAlive(sv.pid)).length;
      console.log(`  [${s.kind}] ${s.file.split(/[\\/]/).pop()} — ${aliveCount}/${s.services.length} procesos vivos`);
      for (const sv of s.services) {
        const alive = pidAlive(sv.pid);
        const healthy = alive && sv.healthUrl ? await httpOk(sv.healthUrl) : false;
        const state = healthy ? 'healthy' : alive ? 'running' : 'dead';
        const port = sv.port ? `:${sv.port}` : '';
        console.log(`    ${String(sv.name).padEnd(24)} pid:${String(sv.pid).padEnd(7)} ${port.padEnd(6)} ${state}`);
      }
    }
  } else {
    console.log('\nSin supervisores web/sidecars activos en .local-runtime/.');
  }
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
      if (svc.kind === 'web-supervisor') {
        // El wrapper solo monitorea; los servicios reales los frena
        // stop-local.ps1 sobre services-*.json (se procesa después). Acá
        // basta con matar el wrapper para que no quede colgado.
        if (pidAlive(svc.pid)) {
          killTree(svc.pid);
          console.log(`  detenido supervisor web wrapper (pid ${svc.pid})`);
        }
        continue;
      }
      if (!pidAlive(svc.pid)) {
        console.log(`  ${svc.name}: ya no corría (pid ${svc.pid})`);
        continue;
      }
      killTree(svc.pid);
      // Grace corto y SIGKILL si sigue vivo (POSIX).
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
  if (states.length === 0) console.log('No hay sesiones dev.mjs que detener.');

  // Stacks administrados por los supervisores ps1 (web y sidecars fijos),
  // incluidos los levantados con --detach-web o npm run dev:all.
  // stop-local.ps1 hace Stop-ProcessTree — mata hijos (next dev, tsx, cargo).
  const sup = args.all || args.web ? loadSupervisorStates() : [];
  if (sup.length > 0) {
    if (!IS_WINDOWS) {
      console.log('Nota: stop-local.ps1 solo existe en Windows; en POSIX frená el stack web desde su terminal (Ctrl+C).');
    } else {
      const ps1 = join(ROOT, 'scripts', 'setup', 'stop-local.ps1');
      for (const s of sup) {
        const alive = s.services.filter((sv) => pidAlive(sv.pid)).length;
        if (alive === 0) {
          rmSync(s.file, { force: true });
          continue;
        }
        console.log(`  deteniendo supervisor [${s.kind}] ${s.file.split(/[\\/]/).pop()} (${alive} procesos)...`);
        spawnSync('pwsh', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1, '-Quiet', '-StateFile', s.file], {
          cwd: ROOT,
          stdio: 'inherit',
        });
      }
    }
  } else {
    console.log('Nota: el stack web en foreground se detiene con Ctrl+C en su terminal.');
  }

  // Locks de supervisores muertos (quedan si el ps1 fue matado a la fuerza).
  if (existsSync(RUNTIME_DIR)) {
    for (const f of readdirSync(RUNTIME_DIR).filter((n) => /^(supervisor|supervisor-sidecars)-.*\.lock$/.test(n))) {
      const lockPid = parseInt(readFileSync(join(RUNTIME_DIR, f), 'utf8').trim(), 10);
      if (!Number.isInteger(lockPid) || !pidAlive(lockPid)) {
        rmSync(join(RUNTIME_DIR, f), { force: true });
      }
    }
  }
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

/**
 * Apps pm2 que supervisan un binario (match por basename del exe, misma
 * técnica que pm2AppsForSidecar en auto-remediate.mjs): cubre
 * <bin>.exe, <bin>-blue.exe y <bin>-green.exe (slots blue-green).
 * Devuelve [] si pm2 no responde — el caller decide el fallback.
 */
function pm2AppsForBin(bin) {
  const exe = IS_WINDOWS ? '.exe' : '';
  const names = new Set([`${bin}${exe}`, `${bin}-blue${exe}`, `${bin}-green${exe}`]);
  const res = IS_WINDOWS
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'pm2 jlist'], { encoding: 'utf8', timeout: 20000, windowsHide: true })
    : spawnSync('pm2', ['jlist'], { encoding: 'utf8', timeout: 20000 });
  if (res.error || res.status !== 0) return [];
  try {
    const list = JSON.parse(res.stdout);
    return (Array.isArray(list) ? list : []).filter((p) => {
      const execPath = p.pm2_env?.pm_exec_path;
      return typeof execPath === 'string' && names.has(execPath.split(/[\\/]/).pop());
    });
  } catch {
    return [];
  }
}

function pm2(args) {
  return IS_WINDOWS
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `pm2 ${args.join(' ')}`], { encoding: 'utf8', timeout: 30000, windowsHide: true })
    : spawnSync('pm2', args, { encoding: 'utf8', timeout: 30000 });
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

    // pm2 canónico primero: si ecosystem.config.cjs ya gestiona este
    // binario, `dev.mjs up` NO debe spawnear un duplicado detached — ese
    // binario queda fuera de pm2 y el orphan-sweeper (auto-remediate) lo
    // mata como squatter en cuanto detecta el puerto de servicio, abriendo
    // una guerra kill→respawn→kill (incidente 2026-12-17). Si el health
    // falla pero hay app pm2, el lifecycle correcto es `pm2 restart`.
    const pm2Apps = pm2AppsForBin(svc.bin);
    if (pm2Apps.length > 0) {
      const names = pm2Apps.map((a) => a.name ?? a.pm2_env?.name).filter(Boolean);
      for (const name of names) {
        const st = pm2Apps.find((a) => (a.name ?? a.pm2_env?.name) === name)?.pm2_env?.status;
        console.log(`  ${svc.name}: pm2 gestiona ${name} (status ${st ?? '?'}) — restart canónico, sin spawn detached`);
        pm2(['restart', name]);
      }
      const okDeadline = Date.now() + 60_000;
      while (Date.now() < okDeadline) {
        if (await httpOk(svc.health)) {
          console.log(`  ${svc.name}: healthy en :${svc.port} tras pm2 restart.`);
          break;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      if (!(await httpOk(svc.health))) {
        console.error(`  ${svc.name}: pm2 restart no levantó :${svc.port} — revisar pm2 logs ${names.join(',')}`);
      }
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
    // cwd del proceso: svc.cwd permite override (ej. llm-sidecar corre desde
    // ROOT porque su DB ./llm_sidecar.db vive ahí — espejo de ecosystem.config).
    const svcCwd = join(ROOT, svc.cwd ?? svc.dir);

    let pid;
    let via;
    if (IS_WINDOWS) {
      // Launcher .cmd vía WMI: sobrevive a la limpieza del runner y permite
      // setear el env del servicio (Win32_Process.Create no acepta env propio).
      const envLines = Object.entries(svc.env).map(([k, v]) => `set "${k}=${v}"`);
      const { pid: wmiPid } = spawnDetachedCmd(`${svc.name}-devup-${session}`, [
        `cd /d "${svcCwd}"`,
        ...envLines,
        `"${binPath}" >> "${logBase}.out.log" 2>> "${logBase}.err.log"`,
      ]);
      pid = wmiPid;
      via = 'wmi-cmd';
    } else {
      const outFd = openSync(`${logBase}.out.log`, 'a');
      const errFd = openSync(`${logBase}.err.log`, 'a');
      const child = spawn(binPath, [], {
        cwd: svcCwd,
        env: { ...process.env, ...svc.env },
        detached: true,
        stdio: ['ignore', outFd, errFd],
      });
      child.unref();
      pid = child.pid;
    }

    spawned.push({ name: svc.name, pid, port: svc.port, healthUrl: svc.health, via, startedAt: new Date().toISOString() });
    console.log(`  ${svc.name}: iniciado pid ${pid} en :${svc.port} (logs: ${logBase}.*.log)`);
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

/**
 * WMI Win32_Process.Create — el proceso queda como hijo del servicio WMI,
 * fuera del árbol de este comando, inmune a la limpieza del runner.
 * Devuelve el pid del proceso creado (el cmd.exe del launcher).
 */
function wmiCreateProcess(commandLine) {
  const ps = [
    '$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{',
    `  CommandLine = '${commandLine.replace(/'/g, "''")}'`,
    '};',
    'if ($r.ReturnValue -ne 0) { exit $r.ReturnValue }',
    'Write-Output $r.ProcessId',
  ].join('\n');
  const res = spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
  const pid = parseInt((res.stdout || '').trim().split(/\r?\n/).pop() ?? '', 10);
  if (res.status !== 0 || !Number.isInteger(pid)) {
    throw new Error(`WMI Win32_Process.Create falló: ${res.stderr || res.stdout}`);
  }
  return pid;
}

/**
 * Escribe un launcher .cmd en .local-runtime y lo lanza vía WMI, OCULTO.
 *
 * Un `cmd.exe /c` directo vía Win32_Process.Create abre una consola
 * visible en el escritorio que persiste mientras viva el servicio.
 * Envoltura wscript+VBS (mismo patrón que disk-guardian-hidden.vbs):
 * `sh.Run ..., 0, True` corre el .cmd sin ventana y waitOnReturn=True
 * mantiene al wscript vivo durante toda la vida del servicio — el pid
 * devuelto sigue siendo válido para status/down (taskkill /T mata el
 * árbol wscript → cmd → binario).
 */
function spawnDetachedCmd(tag, lines) {
  mkdirSync(RUNTIME_DIR, { recursive: true });
  const stamp = Date.now().toString(36);
  const batPath = join(RUNTIME_DIR, `${tag}-${stamp}.cmd`);
  writeFileSync(batPath, ['@echo off', ...lines, ''].join('\r\n'));
  const vbsPath = join(RUNTIME_DIR, `${tag}-${stamp}.vbs`);
  writeFileSync(
    vbsPath,
    ['Set sh = CreateObject("Wscript.Shell")', `sh.Run "cmd /c ""${batPath}""", 0, True`, ''].join('\r\n')
  );
  const pid = wmiCreateProcess(`wscript.exe "${vbsPath}"`);
  return { pid, launcher: batPath };
}

/**
 * Lanza start-local.mjs detached. En Windows usa WMI (sobrevive a la
 * limpieza del runner); en POSIX usa nohup + detached.
 */
function spawnWebDetached() {
  const logBase = join(RUNTIME_DIR, 'web-supervisor');
  const cmdPath = join(ROOT, 'scripts', 'setup', 'start-local.mjs');

  if (IS_WINDOWS) {
    const { pid } = spawnDetachedCmd('web-detach', [
      `cd /d "${ROOT}"`,
      `node "${cmdPath}" >> "${logBase}.out.log" 2>> "${logBase}.err.log"`,
    ]);
    return {
      name: 'web-stack (start-local.mjs)',
      kind: 'web-supervisor',
      pid,
      via: 'wmi-cmd',
      log: `${logBase}.log`,
      startedAt: new Date().toISOString(),
    };
  }

  const outFd = openSync(`${logBase}.out.log`, 'a');
  const errFd = openSync(`${logBase}.err.log`, 'a');
  const child = spawn('nohup', ['node', cmdPath], {
    cwd: ROOT,
    detached: true,
    stdio: ['ignore', outFd, errFd],
    env: { ...process.env, BYEBUT_DEV_WRAPPER: '1' },
  });
  child.unref();
  return {
    name: 'web-stack (start-local.mjs)',
    kind: 'web-supervisor',
    pid: child.pid,
    log: `${logBase}.log`,
    startedAt: new Date().toISOString(),
  };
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
    if (args['detach-web']) {
      if (!IS_WINDOWS) {
        console.warn('Aviso: en POSIX el supervisor bash no escribe services-*.json — `dev:down` no podrá frenar el stack web. Considerá foreground.');
      }
      const entry = spawnWebDetached();
      const session = `web-${Date.now().toString(36)}-${process.pid}`;
      saveState(session, [entry]);
      console.log(`\nStack web lanzado en background (wrapper pid ${entry.pid}).`);
      console.log('El supervisor escribe .local-runtime/services-*.json al asignar puertos (~1-2 min para Next.js).');
      console.log('`dev.mjs status` muestra el progreso; `dev.mjs down --all` lo frena.');
      console.log(`Logs: ${RUNTIME_DIR}/web-supervisor.*.log`);
    } else {
      runWebForeground();
    }
  } else {
    console.log('Perfil sidecars: el stack web NO se levantó. Para web+sidecars usá --profile all.');
  }
}

// ---------- main ----------

// Guard: solo corre el CLI cuando se invoca directo (los imports —
// ej. session-check.mjs — no disparan comandos).
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const [command, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);

  const commands = { up: cmdUp, status: cmdStatus, down: cmdDown, list: cmdList };

  if (!command || command === 'help' || command === '--help') {
    console.log('Uso: node scripts/setup/dev.mjs <up|status|down|list> [opciones]');
    console.log('  up      [--profile web|sidecars|all] [--only a,b] [--build|--no-build] [--detach-web]');
    console.log('  status  Estado de sesiones dev.mjs + supervisores + health checks.');
    console.log('  down    [--session <id>|--all] [--web] Detiene sidecars y stacks registrados.');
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
}
