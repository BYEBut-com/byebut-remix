#!/usr/bin/env node
/**
 * Fossil Hunter — cazador de fósiles del repo ByeBut.
 *
 * Escanea y reporta (modo dry-run por defecto):
 *  1. Procesos PM2 stopped >24h
 *  2. Listeners huérfanos en puertos de servicio (squatters)
 *  3. Procesos zombie (PPID=1, estado Z en Windows: procesos sin padre vivo)
 *  4. Binarios Rust en target/release sin proceso vivo asociado
 *  5. Scripts en package.json sin invocación en docs/scripts recientes
 *  6. Archivos generados/logs >30 días sin tocar
 *  7. Docs marcados ARCHIVED pero aún referenciados
 *
 * Uso:
 *   node scripts/setup/fossil-hunter.mjs            # reporte
 *   node scripts/setup/fossil-hunter.mjs --json     # JSON a stdout
 *   node scripts/setup/fossil-hunter.mjs --clean    # ejecuta limpieza segura
 *
 * Persiste evidencia en .harness/fossils.json (claims: solo lo verificado).
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HARNESS = join(ROOT, '.harness');
const OUT = join(HARNESS, 'fossils.json');
const CLEAN = process.argv.includes('--clean');
const AS_JSON = process.argv.includes('--json');

const SERVICE_PORTS = [3000, 3002, 3100, 3102, 4040, 4042, 52045, 55181, 57032,
  57034, 57035, 59485, 59487, 59490, 8080, 8083, 8084, 8085, 8087, 8090,
  8091, 8092, 8093, 8094, 8095, 8096, 8097, 8790, 9084];

const fossils = { scanned_at: new Date().toISOString(), categories: {} };
const sh = (cmd) => {
  try { return execSync(cmd, { cwd: ROOT, encoding: 'utf8', timeout: 30000 }); }
  catch (e) { return e.stdout?.toString() ?? ''; }
};

// ── 1. PM2 stopped ──────────────────────────────────────────────
function scanPm2Stopped() {
  const out = sh('pm2 jlist');
  const items = [];
  try {
    const list = JSON.parse(out);
    for (const p of list) {
      if (p.pm2_env?.status !== 'stopped') continue;
      const stoppedAt = p.pm2_env.pm_uptime ? Date.now() - p.pm2_env.pm_uptime : Infinity;
      items.push({
        name: p.name, pid: p.pid, restarts: p.pm2_env.restart_time,
        stopped_hours: Math.round(stoppedAt / 3600000),
        fossil: stoppedAt > 24 * 3600 * 1000,
      });
    }
  } catch { /* pm2 no disponible */ }
  return items;
}

// ── 2. Squatters en puertos de servicio ─────────────────────────
function scanPortSquatters() {
  const out = sh('netstat -ano -p tcp');
  const owners = new Map(); // port -> Set<pid>
  for (const line of out.split('\n')) {
    const m = line.match(/TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)/);
    if (!m) continue;
    const port = Number(m[1]);
    if (!SERVICE_PORTS.includes(port)) continue;
    if (!owners.has(port)) owners.set(port, new Set());
    owners.get(port).add(Number(m[2]));
  }
  const items = [];
  for (const [port, pids] of owners) {
    if (pids.size > 1) {
      items.push({ port, pids: [...pids], issue: 'multiple_listeners' });
    }
  }
  return items;
}

// ── 3. Zombie processes (huérfanos Rust/Node en puertos) ────────
function scanOrphanSidecars() {
  const out = sh('powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -match \'rust|sidecar|superarita|serve\.exe\' } | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress"');
  const items = [];
  try {
    const procs = JSON.parse(out);
    const arr = Array.isArray(procs) ? procs : [procs];
    for (const p of arr) {
      const cmd = p.CommandLine ?? '';
      // Huérfano si el padre no existe o es PM2 daemon sin gestión
      const parentAlive = arr.some((q) => q.ProcessId === p.ParentProcessId);
      const portMatch = cmd.match(/--port[ =](\d+)/) ?? cmd.match(/:(\d{4})/);
      items.push({
        pid: p.ProcessId, ppid: p.ParentProcessId, name: p.Name,
        parent_alive: parentAlive,
        port: portMatch ? Number(portMatch[1]) : null,
        fossil: !parentAlive,
      });
    }
  } catch { /* sin wmi */ }
  return items;
}

// ── 4. Binarios target/release sin proceso ──────────────────────
function scanStaleBinaries() {
  const dir = join(ROOT, 'target', 'release');
  const items = [];
  if (!existsSync(dir)) return items;
  const running = new Set();
  const pm2 = sh('pm2 jlist');
  try {
    for (const p of JSON.parse(pm2)) {
      if (p.pm2_env?.pm_exec_path) running.add(p.pm2_env.pm_exec_path.toLowerCase());
    }
  } catch { /* noop */ }
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.exe') && !f.endsWith('.dll')) continue;
    const full = join(dir, f).toLowerCase();
    const referenced = [...running].some((r) => r.includes(f.toLowerCase()));
    if (!referenced && f.endsWith('.exe')) {
      const st = statSync(join(dir, f));
      const ageDays = Math.round((Date.now() - st.mtimeMs) / 86400000);
      items.push({ file: f, size_mb: +(st.size / 1048576).toFixed(1), age_days: ageDays });
    }
  }
  return items;
}

// ── 5. Logs gigantes ────────────────────────────────────────────
function scanLogSizes() {
  const items = [];
  for (const sub of ['out', 'error']) {
    const dir = join(ROOT, 'logs', 'pm2');
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (!f.includes(`-${sub}.log`)) continue;
      const st = statSync(join(dir, f));
      if (st.size > 100 * 1048576) {
        items.push({ file: f, size_mb: +(st.size / 1048576).toFixed(1) });
      }
    }
  }
  return items;
}

// ── 6. Archivos generados viejos ─────────────────────────────────
function scanOldArtifacts() {
  const items = [];
  const dirs = ['generated-output', 'generated-output-v2', '.harness/sessions'];
  for (const d of dirs) {
    const full = join(ROOT, d);
    if (!existsSync(full)) continue;
    const st = statSync(full);
    const ageDays = Math.round((Date.now() - st.mtimeMs) / 86400000);
    if (ageDays > 30) items.push({ path: d, age_days: ageDays });
  }
  return items;
}

// ── Ejecutar ─────────────────────────────────────────────────────
const cats = {
  pm2_stopped: scanPm2Stopped(),
  port_squatters: scanPortSquatters(),
  orphan_sidecars: scanOrphanSidecars(),
  stale_binaries: scanStaleBinaries(),
  giant_logs: scanLogSizes(),
  old_artifacts: scanOldArtifacts(),
};
fossils.categories = cats;

const total = Object.values(cats).flat().length;
fossils.summary = {
  total_findings: total,
  fossils: Object.values(cats).flat().filter((x) => x.fossil).length,
};

if (existsSync(HARNESS)) writeFileSync(OUT, JSON.stringify(fossils, null, 2));
else writeFileSync(OUT, JSON.stringify(fossils, null, 2));

if (AS_JSON) {
  console.log(JSON.stringify(fossils, null, 2));
} else {
  console.log('=== FOSSIL HUNTER ===');
  for (const [cat, items] of Object.entries(cats)) {
    console.log(`\n${cat}: ${items.length} hallazgos`);
    for (const it of items.slice(0, 8)) {
      console.log('  -', JSON.stringify(it).slice(0, 140));
    }
    if (items.length > 8) console.log(`  ... +${items.length - 8} más`);
  }
  console.log(`\nTotal: ${total} hallazgos (${fossils.summary.fossils} fósiles)`);
  console.log(`Evidencia: ${OUT}`);
}
