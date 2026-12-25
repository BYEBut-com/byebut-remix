#!/usr/bin/env node
/**
 * chaos-drill.mjs — Scorecard de resiliencia: ¿cuántos fallos aguanta cada
 * servicio antes de caer?
 *
 * Modo probe (default, NO destructivo):
 *   - Sondea /health|/live|/ de cada servicio gestionado por pm2
 *   - Cruza con pm2 jlist: status, restart_time, uptime
 *   - Clasifica: robusto | frágil | crítico | asleep
 *   - Responde: qué servicios tienen historial de caídas, cuáles responden
 *     lento, cuáles ni siquiera tienen health endpoint sondeable.
 *
 * Modo kill (destructivo, OPT-IN):
 *   node scripts/resilience/chaos-drill.mjs --kill <pm2-name> --yes
 *     → pm2 stop <name>, mide tiempo hasta que el health vuelve a 200,
 *       luego pm2 start <name>. Reporta self-heal time real.
 *     → --timeout <seg> (default 120). Si no vuelve, intenta pm2 restart
 *       y lo reporta como NO self-healed.
 *
 * Uso:
 *   node scripts/resilience/chaos-drill.mjs              # scorecard humano
 *   node scripts/resilience/chaos-drill.mjs --json       # JSON
 *   node scripts/resilience/chaos-drill.mjs --md         # + reports/resilience-latest.md
 *   node scripts/resilience/chaos-drill.mjs --strict     # exit 1 si hay críticos
 *   node scripts/resilience/chaos-drill.mjs --kill byebut-api --yes --timeout 90
 *
 * Exit code: 0 salvo --strict con críticos, o error de uso.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIDECARS } from '../setup/dev.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const JSON_OUT = process.argv.includes('--json');
const MD_OUT = process.argv.includes('--md');
const STRICT = process.argv.includes('--strict');
const killIdx = process.argv.indexOf('--kill');
const KILL_NAME = killIdx > -1 ? process.argv[killIdx + 1] : null;
const YES = process.argv.includes('--yes');
const timeoutIdx = process.argv.indexOf('--timeout');
const KILL_TIMEOUT_S = timeoutIdx > -1 ? Number(process.argv[timeoutIdx + 1]) || 120 : 120;

// ---------- helpers ----------

function pm2(args, timeoutMs = 20000) {
  const isWin = process.platform === 'win32';
  const res = isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `pm2 ${args.join(' ')}`], { encoding: 'utf8', timeout: timeoutMs, windowsHide: true })
    : spawnSync('pm2', args, { encoding: 'utf8', timeout: timeoutMs });
  return res;
}

function pm2Jlist() {
  const res = pm2(['jlist'], 20000);
  if (res.error || res.status !== 0) return [];
  try {
    return JSON.parse(res.stdout);
  } catch {
    return [];
  }
}

function httpStatus(url, timeoutMs = 3000) {
  return new Promise((resolveStatus) => {
    const mod = url.startsWith('https') ? httpsRequest : httpRequest;
    let settled = false;
    const finish = (r) => {
      if (settled) return;
      settled = true;
      resolveStatus(r);
    };
    let req;
    try {
      req = mod(url, { method: 'GET', timeout: timeoutMs }, (res) => {
        res.resume();
        finish({ statusCode: res.statusCode ?? null });
      });
    } catch (e) {
      finish({ error: String(e?.message ?? e) });
      return;
    }
    req.on('timeout', () => {
      req.destroy();
      finish({ error: 'timeout' });
    });
    req.on('error', (e) => finish({ error: e.code || 'request_failed' }));
    req.end();
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Solo pm2 apps que NO están en SIDECARS (sidecars, gateway :4040 y ws :8085
// ya salen de dev.mjs — duplicarlos acá ensuciaba el scorecard).
const EXTRA_TARGETS = [
  { pm2: 'byebut-landing', name: 'landing-next', urls: ['http://127.0.0.1:3100'] },
  { pm2: 'byebut-api', name: 'express-api', urls: ['http://127.0.0.1:3102'] },
  { pm2: 'byebut-cloudflared', name: 'cloudflared', urls: [] }, // tunnel: sin health http local
  { pm2: 'byebut-deploy', name: 'deploy-server', urls: ['http://127.0.0.1:4041'] },
];

function targets() {
  const sidecarTargets = SIDECARS.map((s) => ({
    pm2: guessPm2Name(s.name),
    name: s.name,
    urls: [s.health],
    kind: 'sidecar',
  }));
  return [...sidecarTargets, ...EXTRA_TARGETS.map((t) => ({ ...t, kind: 'service' }))];
}

// pm2 nombra las apps distinto a los crates (byebut-*). Mapeo explícito para
// los sidecars; si no matchea, el scorecard igual reporta por nombre de crate.
const PM2_NAME_MAP = {
  'rust-autonomous-sidecar': 'byebut-autonomous-sidecar',
  'rust-prediction-sidecar': 'byebut-prediction-sidecar',
  'rust-media-sidecar': 'byebut-media-sidecar',
  'rust-llm-sidecar': 'byebut-llm-sidecar',
  'rust-sidecar-core': 'byebut-sidecar-core',
  'rust-game-dev-sidecar': 'byebut-game-dev-sidecar',
  'rust-dev-core-gateway': 'byebut-dev-gateway',
  'rust-analytics-engine': 'byebut-analytics-engine',
  'rust-tech-lead-sidecar': 'byebut-tech-lead',
  'rust-superarita-sidecar': 'byebut-superarita',
};

function guessPm2Name(crateName) {
  if (PM2_NAME_MAP[crateName]) return PM2_NAME_MAP[crateName];
  if (crateName === 'rust-sidecar') return 'byebut-sidecar-l1';
  return `byebut-${crateName.replace(/^rust-/, '')}`;
}

async function probeService(target) {
  // Targets sin URL declarada (p.ej. cloudflared, tunnel saliente) no tienen
  // health http local sondeable — se reportan como sin_probe, no como down.
  if (!target.urls?.length) return { ok: false, error: 'sin_url_local' };
  const urls = [];
  for (const u of target.urls) {
    const base = u.replace(/\/+$/, '');
    urls.push(u, `${base}/live`, `${base}/`);
  }
  let last = { error: 'sin_probe' };
  for (const url of urls) {
    const started = Date.now();
    const r = await httpStatus(url, 3000);
    const ms = Date.now() - started;
    if (r.statusCode === 200) return { ok: true, url, latencyMs: ms };
    last = { url, statusCode: r.statusCode ?? null, error: r.error ?? null, latencyMs: ms };
  }
  return { ok: false, ...last };
}

// ---------- clasificación ----------

function classify({ pm2Proc, probe, asleep }) {
  if (asleep) return 'asleep';
  if (probe.error === 'sin_url_local') return 'sin-sondeo';
  const restarts = pm2Proc?.pm2_env?.restart_time ?? 0;
  const status = pm2Proc?.pm2_env?.status ?? 'unknown';
  if (status === 'errored' || status === 'stopped' || status === 'launching' || !probe.ok) {
    return restarts >= 20 ? 'crítico' : 'frágil';
  }
  if (restarts >= 20) return 'crítico';
  if (restarts >= 5 || (probe.latencyMs ?? 0) > 800) return 'frágil';
  return 'robusto';
}

// ---------- kill mode ----------

async function killDrill(name) {
  const list = pm2Jlist();
  const proc = list.find((p) => p.name === name);
  if (!proc) {
    console.error(`pm2 no conoce "${name}". Apps: ${list.map((p) => p.name).join(', ')}`);
    process.exit(2);
  }
  const target = targets().find((t) => t.pm2 === name) ?? {
    name,
    urls: [`http://127.0.0.1:${proc.pm2_env?.PORT ?? ''}`].filter((u) => !u.endsWith(':')),
  };
  const healthUrls = target.urls?.length ? target.urls : [`http://127.0.0.1:${proc.pm2_env?.PORT ?? 0}/health`];

  console.log(`Chaos drill: ${name}`);
  console.log(`  pm2 status antes: ${proc.pm2_env?.status} · restarts: ${proc.pm2_env?.restart_time}`);

  const t0 = Date.now();
  pm2(['stop', name]);
  // esperar a que el health realmente caiga (o timeout corto)
  await sleep(1500);

  const deadline = Date.now() + KILL_TIMEOUT_S * 1000;
  let recoveredMs = null;
  let lastErr = '';
  while (Date.now() < deadline) {
    for (const url of healthUrls) {
      const r = await httpStatus(url, 2000);
      if (r.statusCode === 200) {
        recoveredMs = Date.now() - t0;
        break;
      }
      lastErr = `${url} → ${r.statusCode ?? r.error}`;
    }
    if (recoveredMs != null) break;
    await sleep(1000);
  }

  // Asegurar que quede arriba aunque no se haya recuperado solo
  const after = pm2Jlist().find((p) => p.name === name);
  if (!after || after.pm2_env?.status !== 'online') {
    console.log('  ⚠ no volvió solo — pm2 start de rescate');
    pm2(['start', name]);
    await sleep(3000);
  }
  const finalProc = pm2Jlist().find((p) => p.name === name);
  const verdict = recoveredMs == null ? 'NO-SELF-HEALED' : recoveredMs < 15000 ? 'self-healed rápido' : recoveredMs < 60000 ? 'self-healed lento' : 'self-healed muy lento';

  console.log(`  resultado: ${verdict}`);
  console.log(`  downtime medido: ${recoveredMs == null ? `>${KILL_TIMEOUT_S}s (${lastErr})` : `${(recoveredMs / 1000).toFixed(1)}s`}`);
  console.log(`  pm2 status después: ${finalProc?.pm2_env?.status ?? '?'} · restarts: ${finalProc?.pm2_env?.restart_time ?? '?'}`);
  process.exit(recoveredMs == null ? 1 : 0);
}

// ---------- main ----------

if (KILL_NAME) {
  if (!YES) {
    console.error('Modo kill es destructivo: requiere --yes. Uso: --kill <pm2-name> --yes [--timeout <seg>]');
    process.exit(2);
  }
  await killDrill(KILL_NAME);
}

const list = pm2Jlist();
const byName = new Map(list.map((p) => [p.name, p]));
const rows = [];

for (const t of targets()) {
  const pm2Proc = byName.get(t.pm2) ?? null;
  const probe = await probeService(t);
  // asleep: pm2 stopped pero el governor lo tiene dormido a propósito —
  // no hay forma barata de distinguirlo acá; se marca frágil/stopped y el
  // humano cruza con session:check (power status).
  const asleep = pm2Proc?.pm2_env?.status === 'stopped' && /sidecar|gateway/.test(t.name);
  const cls = classify({ pm2Proc, probe, asleep });
  rows.push({
    name: t.name,
    pm2: t.pm2,
    pm2Status: pm2Proc?.pm2_env?.status ?? 'sin-proceso-pm2',
    restarts: pm2Proc?.pm2_env?.restart_time ?? null,
    uptimeS: pm2Proc?.pm2_env?.pm_uptime ? Math.round((Date.now() - pm2Proc.pm2_env.pm_uptime) / 1000) : null,
    probe: probe.ok ? `200 ${probe.latencyMs}ms` : `${probe.statusCode ?? probe.error ?? '?'}`,
    classification: cls,
  });
}

const counts = {};
for (const r of rows) counts[r.classification] = (counts[r.classification] ?? 0) + 1;
const criticals = rows.filter((r) => r.classification === 'crítico');

if (JSON_OUT) {
  console.log(JSON.stringify({ generated_at: new Date().toISOString(), counts, rows }, null, 2));
} else {
  console.log('=== ByeBut chaos-drill — scorecard de resiliencia ===\n');
  console.log(`${'servicio'.padEnd(26)} ${'pm2'.padEnd(14)} ${'restarts'.padEnd(8)} ${'probe'.padEnd(12)} clase`);
  console.log('-'.repeat(78));
  for (const r of rows) {
    const mark = { robusto: '🟢', frágil: '🟡', 'crítico': '🔴', asleep: '💤', 'sin-sondeo': '⚪' }[r.classification] ?? '⚪';
    console.log(`${r.name.padEnd(26)} ${(r.pm2Status ?? '?').padEnd(14)} ${String(r.restarts ?? '-').padEnd(8)} ${String(r.probe).padEnd(12)} ${mark} ${r.classification}`);
  }
  console.log('-'.repeat(78));
  console.log(`Resumen: ${Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' · ')}`);
  if (criticals.length) {
    console.log(`\nCríticos: ${criticals.map((c) => c.name).join(', ')}`);
    console.log('Probar self-heal real: node scripts/resilience/chaos-drill.mjs --kill <pm2-name> --yes');
  }
}

if (MD_OUT) {
  mkdirSync(join(ROOT, 'reports'), { recursive: true });
  const md = [
    `# Resilience scorecard — ${new Date().toISOString()}`,
    '',
    `Resumen: ${Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' · ')}`,
    '',
    '| Servicio | pm2 | Restarts | Probe | Clase |',
    '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.name} | ${r.pm2Status} | ${r.restarts ?? '-'} | ${r.probe} | ${r.classification} |`),
    '',
  ];
  writeFileSync(join(ROOT, 'reports', 'resilience-latest.md'), md.join('\n'));
  if (!JSON_OUT) console.log('\nReporte MD: reports/resilience-latest.md');
}

process.exit(STRICT && criticals.length ? 1 : 0);
