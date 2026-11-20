#!/usr/bin/env node

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const workspaceRoot = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run') || args.includes('-n');
const force = args.includes('--force') || args.includes('-f');
const thresholdIdx = args.indexOf('--threshold-gb');
const thresholdGB = thresholdIdx !== -1 ? Number(args[thresholdIdx + 1]) : 0;
// Guard anti-build: si el archivo más nuevo del directorio es más reciente
// que esta ventana, se asume build/dev-server activo y NO se borra.
// `next dev` escribe .next constantemente; `cargo build` escribe target/
// durante toda la compilación. Pasada la ventana sin escrituras, el
// artefacto se considera stale y es limpiable.
const windowIdx = args.indexOf('--active-window-min');
const ACTIVE_WINDOW_MS =
  windowIdx !== -1 ? Math.max(0, Number(args[windowIdx + 1])) * 60 * 1000 : 10 * 60 * 1000;

// Directorios que NUNCA se exploran al buscar `target` anidados:
// sus contenidos no son artefactos nuestros o son enormes por naturaleza.
const PRUNE_DIRS = new Set(['node_modules', '.git', '.venv', '.worktrees']);

// Artefactos de build/cache seguros de borrar (se regeneran solos).
// Los `target/` de Cargo se descubren dinámicamente (ver discoverTargets).
const fixedTargets = [
  { rel: 'landing-next/.next', reason: 'Next.js build cache and dev artifacts' },
  { rel: 'landing-next/out', reason: 'Static export output' },
  { rel: 'playwright-report', reason: 'Playwright HTML report' },
  { rel: 'test-results', reason: 'Playwright test results' },
  { rel: 'e2e-test-results', reason: 'Legacy E2E test results' },
  { rel: 'coverage', reason: 'Coverage output' },
  { rel: 'dist', reason: 'Distribution build output' },
  { rel: 'build', reason: 'Build output' },
  { rel: '.vitest', reason: 'Vitest cache/output' },
];

function assertWorkspaceRoot(root) {
  const markers = ['package.json', 'server', 'landing-next', 'docs'];
  for (const marker of markers) {
    if (!fs.existsSync(path.join(root, marker))) {
      throw new Error(`Workspace root check failed: missing ${marker} under ${root}`);
    }
  }
}

function isInsideRoot(targetPath, root) {
  const relative = path.relative(root, targetPath);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

// Busca recursivamente carpetas llamadas `target` (artefactos de Cargo),
// podando node_modules/.git/.venv/.worktrees para no recorrer lo irrelevante.
async function discoverTargets(root) {
  const found = [];
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      if (PRUNE_DIRS.has(entry.name)) continue;
      if (entry.name === 'target') {
        found.push(path.relative(root, full));
        continue; // no descendemos dentro de un target
      }
      stack.push(full);
    }
  }
  return found.sort();
}

// Suma recursiva del tamaño + mtime más reciente bajo dirPath.
// El mtime máximo alimenta el guard anti-build (ver ACTIVE_WINDOW_MS).
async function dirStats(dirPath) {
  let total = 0;
  let lastMtimeMs = 0;
  const stack = [dirPath];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        try {
          const st = await fsp.stat(full);
          total += st.size;
          if (st.mtimeMs > lastMtimeMs) lastMtimeMs = st.mtimeMs;
        } catch {
          // archivo bloqueado o desaparecido: no afecta la decisión
        }
      }
    }
  }
  return { bytes: total, lastMtimeMs };
}

// Borrado tolerante a locks (Windows): si un archivo está en uso por un
// proceso (ej. un sidecar corriendo desde target/debug/*.exe) se saltea y
// se sigue con el resto. Devuelve { files, bytes, locked }.
async function removePathResilient(targetPath) {
  const stats = { files: 0, bytes: 0, locked: 0 };
  const stack = [targetPath];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = await fsp.readdir(current, { withFileTypes: true });
    } catch {
      stats.locked += 1;
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
        continue;
      }
      if (!entry.isFile()) continue;
      try {
        const size = (await fsp.stat(full)).size;
        await fsp.rm(full, { force: true });
        stats.files += 1;
        stats.bytes += size;
      } catch {
        stats.locked += 1; // en uso por otro proceso: se reintenta en la próxima pasada
      }
    }
  }
  // Poda de directorios vacíos, de más profundo a menos profundo.
  const dirs = [];
  const collect = async (dir) => {
    let ents;
    try {
      ents = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      if (e.isDirectory()) {
        const full = path.join(dir, e.name);
        dirs.push(full);
        await collect(full);
      }
    }
  };
  await collect(targetPath);
  for (const d of dirs.sort((a, b) => b.length - a.length)) {
    try {
      await fsp.rmdir(d);
    } catch {
      // no vacío o bloqueado
    }
  }
  try {
    await fsp.rmdir(targetPath);
  } catch {
    // quedan archivos bloqueados: el dir sobrevive hasta la próxima pasada
  }
  return stats;
}

function formatGB(bytes) {
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

async function main() {
  assertWorkspaceRoot(workspaceRoot);

  const discovered = await discoverTargets(workspaceRoot);
  const targets = [
    ...discovered.map((rel) => ({ rel, reason: 'Cargo build artifacts (target/)' })),
    ...fixedTargets,
  ];

  console.log(`Workspace root: ${workspaceRoot}`);
  console.log(dryRun ? 'Mode: dry-run' : 'Mode: cleanup');
  if (thresholdGB > 0) {
    console.log(`Threshold: ${thresholdGB} GB (skip si el total de caches es menor)`);
  }

  // Umbral: si la suma de caches existentes no llega al límite, no borrar nada.
  const existing = [];
  const skippedActive = [];
  let totalBytes = 0;
  const now = Date.now();
  for (const target of targets) {
    const absPath = path.resolve(workspaceRoot, target.rel);
    if (!isInsideRoot(absPath, workspaceRoot)) continue;
    if (!fs.existsSync(absPath)) continue;
    const stats = await dirStats(absPath);
    totalBytes += stats.bytes;
    // Guard anti-build: artefacto escrito hace menos de ACTIVE_WINDOW_MS
    // → probablemente hay un build o dev-server activo; se saltea.
    if (ACTIVE_WINDOW_MS > 0 && now - stats.lastMtimeMs < ACTIVE_WINDOW_MS) {
      skippedActive.push({ target, absPath, stats });
      continue;
    }
    existing.push({ target, absPath, size: stats.bytes });
  }

  for (const { target, stats } of skippedActive) {
    console.log(
      `SKIP  ${target.rel} (${target.reason}) — escritura activa hace ` +
        `${Math.round((now - stats.lastMtimeMs) / 1000)}s (posible build en curso)`
    );
  }

  console.log(`Cache total detectado: ${formatGB(totalBytes)} en ${existing.length} ruta(s)`);
  if (thresholdGB > 0 && !force && totalBytes < thresholdGB * 1024 * 1024 * 1024) {
    console.log(`Por debajo del umbral de ${thresholdGB} GB — no se borra nada.`);
    return;
  }

  let failed = false;
  let freedBytes = 0;
  let lockedFiles = 0;

  for (const { target, absPath, size } of existing) {
    if (dryRun) {
      console.log(`DRY   ${target.rel} (${target.reason}) — ${formatGB(size)}`);
      continue;
    }
    try {
      const stats = await removePathResilient(absPath);
      freedBytes += stats.bytes;
      lockedFiles += stats.locked;
      console.log(
        `DONE  ${target.rel} (${target.reason}) — ` +
          `${formatGB(stats.bytes)} liberados` +
          (stats.locked > 0 ? `, ${stats.locked} archivo(s) bloqueados` : '')
      );
    } catch (error) {
      failed = true;
      const message = error instanceof Error ? error.message : String(error);
      console.log(`LOCK  ${target.rel} (${target.reason}) -> ${message}`);
    }
  }

  if (dryRun) {
    return;
  }

  console.log(`Total liberado: ${formatGB(freedBytes)}`);
  if (lockedFiles > 0) {
    console.log(`${lockedFiles} archivo(s) quedaron bloqueados por procesos en ejecución; se reintentan en la próxima pasada.`);
  }
  if (failed) {
    process.exitCode = 1;
    console.log('');
    console.log('One or more paths could not be removed.');
    console.log('If landing-next/.next is locked, close the running Next.js process and rerun this script.');
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
