#!/usr/bin/env node
/**
 * session-next.mjs — Onboarding guiado: qué atacar en esta sesión.
 *
 * Lee las fuentes de verdad volátiles y devuelve una lista priorizada de
 * trabajo, en este orden:
 *   1. Críticos de infra (session-check --json)
 *   2. Compass: verdict + aprobaciones pendientes + campo más débil
 *   3. Escuadra: squareness + findings
 *   4. PENDIENTES.md: top items por bucket (🔧 código / 🧭 decisión / 👤 humano / ⏳ externo)
 *   5. Última sesión registrada en STATE.md (contexto)
 *
 * No ejecuta nada — solo recomienda. El humano (o el agente) decide.
 *
 * Uso:
 *   node scripts/setup/session-next.mjs          # reporte humano
 *   node scripts/setup/session-next.mjs --json   # JSON
 *   node scripts/setup/session-next.mjs --top 10 # más items de PENDIENTES
 *
 * Exit code: siempre 0 (es advisor, no gate).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const JSON_OUT = process.argv.includes('--json');
const topIdx = process.argv.indexOf('--top');
const TOP_N = topIdx > -1 ? Number(process.argv[topIdx + 1]) || 6 : 6;

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

// ---------- 1. session-check ----------

function runSessionCheck() {
  const res = spawnSync(process.execPath, [join(ROOT, 'scripts', 'setup', 'session-check.mjs'), '--quick', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60000,
    windowsHide: true,
  });
  if (res.error || res.status === null) return { available: false, note: res.error?.message ?? 'sin salida' };
  try {
    return JSON.parse(res.stdout);
  } catch {
    return { available: false, note: 'session-check devolvió JSON inválido' };
  }
}

// ---------- 2/3. Compass + Escuadra ----------

function readCompassSquare() {
  const compass = readJson(join(ROOT, '.agents', 'data', 'compass', 'state-latest.json'));
  const square = readJson(join(ROOT, '.agents', 'data', 'square', 'state-latest.json'));
  const weakest = Array.isArray(compass?.fields)
    ? compass.fields.reduce((min, f) => (!min || (f.score ?? 101) < (min.score ?? 101) ? f : min), null)
    : null;
  return {
    compass: compass
      ? {
          verdict: compass.verdict?.verdict ?? null,
          reasons: compass.verdict?.reasons ?? [],
          pendingApprovals: compass.verdict?.pending_approvals ?? null,
          mode: compass.mode ?? null,
          weakestField: weakest ? { id: weakest.id, score: weakest.score, status: weakest.status } : null,
          ageMin: ageMin(join(ROOT, '.agents', 'data', 'compass', 'state-latest.json')),
        }
      : { missing: true },
    square: square
      ? {
          squareness: square.squareness ?? null,
          status: square.status ?? null,
          findingsTotal: square.findings_total ?? null,
          ageMin: ageMin(join(ROOT, '.agents', 'data', 'square', 'state-latest.json')),
        }
      : { missing: true },
  };
}

function ageMin(path) {
  try {
    return Math.round((Date.now() - statSync(path).mtimeMs) / 60000);
  } catch {
    return null;
  }
}

// ---------- 3b. Claims + legal (verdad del producto) ----------

function readClaimsLegal() {
  const claimsPath = join(ROOT, '.local-runtime', 'claims-latest.json');
  const claims = readJson(claimsPath);
  const claimsAgeMin = claimsPath ? ageMin(claimsPath) : null;
  // legal-check es instantáneo (lee facts.json + legal-gate.json, sin red).
  const res = spawnSync(process.execPath, [join(ROOT, 'scripts', 'legal', 'legal-check.mjs'), '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 20000,
    windowsHide: true,
  });
  let legal = null;
  try {
    legal = res.status === 0 || res.stdout ? JSON.parse(res.stdout) : null;
  } catch {
    legal = null;
  }
  return { claims, claimsAgeMin, legal };
}

// ---------- 4. PENDIENTES ----------

const BUCKETS = [
  { header: '🔧 Código', key: 'code', max: TOP_N },
  { header: '🧭 Decisión', key: 'decision', max: 3 },
  { header: '👤 Humano', key: 'human', max: 2 },
  { header: '⏳ Externo', key: 'external', max: 2 },
];

function parsePendientes() {
  const path = join(ROOT, 'docs', 'PENDIENTES.md');
  if (!existsSync(path)) return { available: false };
  const lines = readFileSync(path, 'utf8').split('\n');
  const buckets = {};
  let current = null;
  let section = '';
  for (const line of lines) {
    const h2 = line.match(/^## (.+)/);
    if (h2) {
      current = BUCKETS.find((b) => h2[1].startsWith(b.header))?.key ?? null;
      section = '';
      continue;
    }
    const h3 = line.match(/^### (.+)/);
    if (h3) {
      section = h3[1].slice(0, 80);
      continue;
    }
    if (!current) continue;
    const item = line.match(/^\s*- \[([ x~])\]\s*(.+)/);
    if (!item) continue;
    const done = item[1] === 'x';
    const partial = item[1] === '~';
    if (done) continue;
    const text = item[2].replace(/\*\*/g, '').replace(/~~/g, '').replace(/^[🔧🧭👤⏳✅❌\s]+/, '').trim();
    if (!text || text.startsWith('Sesión') || /^\[x\]/.test(text)) continue;
    (buckets[current] ??= []).push({ text: text.slice(0, 160), partial, section });
  }
  return { available: true, buckets };
}

// ---------- 5. STATE última sesión ----------

function lastStateEntry() {
  const path = join(ROOT, 'docs', 'STATE.md');
  if (!existsSync(path)) return null;
  const lines = readFileSync(path, 'utf8').split('\n');
  for (const line of lines) {
    const m = line.match(/^## (.+)/);
    if (m) return m[1].slice(0, 140);
  }
  return null;
}

// ---------- recomendación ----------

function buildPlan(check, cs, pendientes, stateLast, truth) {
  const plan = [];
  const critical = check?.critical ?? [];

  if (critical.length) {
    plan.push({
      priority: 0,
      title: 'Primero: levantar infraestructura crítica',
      detail: critical.join(' · '),
      action: 'pm2 resurrect / dev.mjs up / docker compose up — ver salida de session:check',
    });
    return plan; // sin infra sana no tiene sentido priorizar features
  }

  // Verdad del producto: claims rotos y bloqueos legales van antes que features.
  const fails = truth?.claims?.fails ?? [];
  const claimsAge = truth?.claimsAgeMin;
  if (fails.length) {
    plan.push({
      priority: 1,
      title: `Claims rotos: ${fails.length} promesa(s) pública(s) sin evidencia`,
      detail: fails.join(', ') + (claimsAge != null ? ` (verify hace ${claimsAge}min — correr npm run claims:verify)` : ''),
      action: 'arreglar el producto o bajar el claim — npm run claims:verify',
    });
  } else if (truth?.claims && claimsAge != null && claimsAge > 360) {
    plan.push({
      priority: 8,
      title: `Claims ledger sin verificar hace ${Math.round(claimsAge / 60)}h`,
      detail: 'el último claims:verify puede estar stale',
      action: 'npm run claims:verify -- --md',
    });
  }
  const legalBlockers = (truth?.legal?.rows ?? []).filter((r) => r.verdict === 'pending' || r.verdict === 'missing');
  if (legalBlockers.length) {
    plan.push({
      priority: 3,
      title: `Legal gate: ${legalBlockers.length} verticales no publicables como terminadas`,
      detail: legalBlockers.slice(0, 4).map((b) => b.id).join(', ') + (legalBlockers.length > 4 ? '…' : ''),
      action: 'resolver decisiones 🧭 legales o bajar el copy — npm run legal:check',
    });
  }

  if (cs.compass && !cs.compass.missing) {
    if (cs.compass.pendingApprovals) {
      plan.push({
        priority: 1,
        title: `Compass: ${cs.compass.pendingApprovals} aprobaciones pendientes`,
        detail: (cs.compass.reasons ?? []).join(' · ') || 'review queue del swarm',
        action: 'revisar approvals antes de seguir iterando',
      });
    }
    if (cs.compass.weakestField && (cs.compass.weakestField.score ?? 100) < 70) {
      plan.push({
        priority: 2,
        title: `Compass campo débil: ${cs.compass.weakestField.id} (${cs.compass.weakestField.score}/${cs.compass.weakestField.status})`,
        detail: 'el observador detectó la zona más débil del sistema',
        action: 'atacar ese campo antes que features nuevas',
      });
    }
  }

  if (cs.square && !cs.square.missing && cs.square.status && cs.square.status !== 'ok' && cs.square.status !== 'healthy') {
    plan.push({
      priority: 2,
      title: `Escuadra: squareness ${cs.square.squareness ?? '?'} (${cs.square.status})`,
      detail: `findings: ${JSON.stringify(cs.square.findingsTotal ?? {})}`,
      action: 'npm run keep:honest y revisar findings critical/warning',
    });
  }

  const code = pendientes?.buckets?.code ?? [];
  const decision = pendientes?.buckets?.decision ?? [];

  code.slice(0, TOP_N).forEach((item, i) => {
    plan.push({
      priority: 10 + i,
      title: `🔧 ${item.text}`,
      detail: item.section ? `sección: ${item.section}${item.partial ? ' · [~] parcial' : ''}` : '',
      action: 'swarm-first si aplica (AGENTS.md §1.2); si no, directo con verify',
    });
  });

  if (decision.length && plan.length < 8) {
    plan.push({
      priority: 5,
      title: `🧭 ${decision.length} decisiones tuyas pendientes`,
      detail: decision[0].text,
      action: 'decidir — destraban varios 🔧 de golpe',
    });
  }

  return plan;
}

// ---------- main ----------

const check = runSessionCheck();
const cs = readCompassSquare();
const truth = readClaimsLegal();
const pendientes = parsePendientes();
const stateLast = lastStateEntry();
const plan = buildPlan(check, cs, pendientes, stateLast, truth);

if (JSON_OUT) {
  console.log(JSON.stringify({ generated_at: new Date().toISOString(), check_ok: check?.ok ?? null, compass_square: cs, truth, pendientes, last_state_entry: stateLast, plan }, null, 2));
} else {
  console.log('=== ByeBut session-next — qué atacar esta sesión ===\n');
  if (stateLast) console.log(`Última sesión: ${stateLast}\n`);

  console.log('Plan priorizado:');
  for (const step of plan) {
    console.log(`\n  [P${step.priority}] ${step.title}`);
    if (step.detail) console.log(`       ${step.detail}`);
    if (step.action) console.log(`       → ${step.action}`);
  }

  const buckets = pendientes?.buckets ?? {};
  const counts = Object.fromEntries(Object.entries(buckets).map(([k, v]) => [k, v.length]));
  console.log(`\nPendientes abiertos: 🔧${counts.code ?? 0} 🧭${counts.decision ?? 0} 👤${counts.human ?? 0} ⏳${counts.external ?? 0}`);
  console.log('\nReferencias: docs/PENDIENTES.md · docs/STATE.md · npm run session:check');
}

process.exit(0);
