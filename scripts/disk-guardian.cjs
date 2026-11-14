#!/usr/bin/env node
/**
 * disk-guardian.cjs — Vigilante de disco del workspace ByeBut.
 *
 * Pensado para correr cada 10 minutos vía Task Scheduler (ByeButDiskGuardian):
 *
 *   schtasks /Create /TN "ByeButDiskGuardian" /SC MINUTE /MO 10 ^
 *     /TR "\"node\" \"<repo>\scripts\disk-guardian.cjs\"" /F
 *
 * Lógica:
 *   1. Si hay una compilación activa (cargo/rustc/linker) → no hace nada.
 *      Mientras compila el repo puede crecer a ~140 GB sin problema.
 *   2. Si no hay build corriendo → delega en cleanup-workspace.cjs con
 *      --threshold-gb (default 50, override: BYEBUT_DISK_THRESHOLD_GB).
 *      Borra solo si la suma de caches (target/, .next, dist, ...) supera
 *      el umbral. Los sidecars corriendo desde target/debug/*.exe bloquean
 *      solo su propio ejecutable; el resto se libera igual.
 *
 * Log: logs/disk-guardian.log (una línea por ejecución).
 */

const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const logDir = path.join(root, 'logs');
const logFile = path.join(logDir, 'disk-guardian.log');
const thresholdGB = Number(process.env.BYEBUT_DISK_THRESHOLD_GB || 50);

// Procesos que indican compilación en curso. NO incluir rust-analyzer:
// vive siempre en el IDE y no compila de forma continua.
const BUILD_PROCS = new Set([
  'cargo.exe',
  'rustc.exe',
  'link.exe',
  'lld-link.exe',
  'clang.exe',
  'clang-cl.exe',
]);

function log(line) {
  const stamped = `${new Date().toISOString()} ${line}`;
  console.log(stamped);
  try {
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(logFile, stamped + '\n');
  } catch {
    // sin log no es fatal
  }
}

function activeBuildProcesses() {
  let out;
  try {
    out = execFileSync('tasklist', ['/FO', 'CSV', '/NH'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 15000,
    });
  } catch (error) {
    // Si tasklist falla no bloqueamos la limpieza: mejor liberar disco.
    log(`WARN tasklist falló (${error.message}); se asume que no hay build`);
    return [];
  }
  const found = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^"([^"]+)"/);
    if (m && BUILD_PROCS.has(m[1].toLowerCase())) found.push(m[1]);
  }
  return found;
}

function main() {
  const busy = activeBuildProcesses();
  if (busy.length > 0) {
    log(`SKIP build en curso (${[...new Set(busy)].join(', ')}) — se reintenta en la próxima pasada`);
    return;
  }

  log(`RUN cleanup --threshold-gb ${thresholdGB}`);
  const cleaner = path.join(__dirname, 'cleanup-workspace.cjs');
  const res = spawnSync(process.execPath, [cleaner, '--threshold-gb', String(thresholdGB)], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30 * 60 * 1000, // una pasada sobre ~100 GB puede tardar varios minutos
    maxBuffer: 32 * 1024 * 1024,
  });

  const output = `${res.stdout || ''}${res.stderr || ''}`.trim();
  for (const line of output.split(/\r?\n/)) {
    if (line.trim()) log(`  ${line.trim()}`);
  }
  if (res.error) {
    log(`ERROR ${res.error.message}`);
    process.exitCode = 1;
  } else if (res.status !== 0) {
    log(`WARN cleanup salió con código ${res.status}`);
  } else {
    log('OK');
  }
}

main();
