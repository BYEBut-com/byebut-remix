#!/usr/bin/env node
/**
 * automation-scan.mjs — radar de automatización.
 *
 * Responde: "¿qué se sigue haciendo a mano que podría correr solo?"
 *
 * Detecta 4 clases de oportunidad:
 *   1. gate-manual   — script npm de verificación/gate que NO corre en
 *                      ningún scheduler (cron in-app, pm2 cron_restart,
 *                      session:check, deploy orchestrator, hooks).
 *   2. script-huerfano — archivo en scripts/ que no es invocado por
 *                      package.json, server/, docs/ ni otros scripts.
 *   3. artefacto-stale — JSON en .local-runtime/ que alimenta
 *                      session:next / Chat Hub y lleva >24h sin refrescar
 *                      (el gate que lo genera nadie lo corre).
 *   4. doc-manual    — `npm run X` mencionado en docs/MANUALES/OPERACIONES.md
 *                      que no está cubierto por ningún scheduler.
 *
 * Salida: .local-runtime/automation-radar.json + reports/automation-radar.md
 * Uso:    node scripts/setup/automation-scan.mjs [--json]
 */

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const JSON_OUT = process.argv.includes('--json');
const OUT_JSON = join(ROOT, '.local-runtime', 'automation-radar.json');
const OUT_MD = join(ROOT, 'reports', 'automation-radar.md');
const STALE_MS = 24 * 3600 * 1000;

const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
const walk = (dir, ext, out = []) => {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', 'dist', '.git', 'target'].includes(e.name)) continue;
      walk(p, ext, out);
    } else if (ext.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
};

// Corpus "que ya está automatizado": cualquier mención del nombre del script
// en schedulers, session-check, orchestrator, hooks o package.json same-name.
const AUTOMATED_SOURCES = [
  'server/index.ts',
  'server/cron',
  'ecosystem.config.cjs',
  'scripts/setup/session-check.mjs',
  'scripts/setup/session-next.mjs',
  'scripts/deploy/orchestrator.mjs',
  'scripts/deploy/deploy-server.mjs',
  '.devin/hooks.v1.json',
];

function automatedCorpus() {
  let corpus = '';
  for (const s of AUTOMATED_SOURCES) {
    const p = join(ROOT, s);
    if (existsSync(p) && statSync(p).isDirectory()) {
      for (const f of walk(p, ['.ts', '.js', '.mjs', '.cjs'])) corpus += read(f) + '\n';
    } else corpus += read(p) + '\n';
  }
  return corpus;
}

const pkg = JSON.parse(read(join(ROOT, 'package.json')) || '{}');
const scripts = pkg.scripts ?? {};
const corpus = automatedCorpus();

const opportunities = [];

// 1. Gates manuales: scripts de verificación no cubiertos por schedulers.
const GATE_RE = /(verify|check|audit|gate|honest|claims|legal|hmac|wiring|docs)/i;
const EXEMPT_RE = /^(dev|build|start|test|lint|format|clean|seed|demo|backup|deploy:check$)|dry/i;
for (const [name, cmd] of Object.entries(scripts)) {
  if (EXEMPT_RE.test(name) || !GATE_RE.test(name)) continue;
  // ¿El comando subyacente aparece en el corpus automatizado?
  const base = cmd.replace(/^npm (run )?/, '').split('&&')[0].trim();
  const covered = corpus.includes(name) || corpus.includes(base);
  const sessionCheck = read(join(ROOT, 'scripts/setup/session-check.mjs'));
  const inSessionCheck = sessionCheck.includes(base) || sessionCheck.includes(name);
  if (!covered && !inSessionCheck) {
    opportunities.push({
      kind: 'gate-manual',
      target: `npm run ${name}`,
      evidence: `script "${name}" → ${cmd} — no aparece en cron/pm2/session:check/deploy`,
      suggestion: 'agregar al gates radar (server/cron/gatesRadarCron.ts) o a session:check',
      effort: 'bajo',
    });
  }
}

// 2. Scripts huérfanos en scripts/ (top-level + 1 nivel de dirs).
const scriptFiles = [
  ...walk(join(ROOT, 'scripts'), ['.mjs', '.ts', '.cjs', '.js']),
].map((p) => relative(ROOT, p).replace(/\\/g, '/'));

// Referencias: package.json + corpus automatizado + docs + server completo
// (server puede invocar scripts por path via spawn/exec).
const refsCorpus =
  read(join(ROOT, 'package.json')) + '\n' + corpus + '\n' +
  read(join(ROOT, 'docs', 'PENDIENTES.md')) + '\n' +
  read(join(ROOT, 'docs', 'STATE.md')) + '\n' +
  read(join(ROOT, 'AGENTS.md'));
const serverCorpus = walk(join(ROOT, 'server'), ['.ts', '.js']).map(read).join('\n');
const allRefs = refsCorpus + '\n' + serverCorpus;

for (const rel of scriptFiles) {
  const base = rel.split('/').pop();
  const stem = base.replace(/\.(mjs|ts|cjs|js)$/, '');
  // ¿Alguien lo menciona? Por nombre de archivo o por stem en package.json.
  const mentioned =
    allRefs.includes(base) ||
    allRefs.includes(`scripts/${rel}`) ||
    Object.values(scripts).some((c) => c.includes(base) || c.includes(stem));
  if (!mentioned) {
    opportunities.push({
      kind: 'script-huerfano',
      target: rel,
      evidence: `ningún package.json script, scheduler, doc ni server/ lo referencia`,
      suggestion: 'borrar, documentar como herramienta manual, o cablear a un scheduler',
      effort: 'bajo',
    });
  }
}

// 3. Artefactos stale en .local-runtime que alimentan la UI/session.
const RUNTIME_FEEDERS = [
  { file: '.local-runtime/claims-latest.json', feeds: 'Chat Hub + session:next + deploy gate', regen: 'npm run claims:verify' },
  { file: '.local-runtime/gates-radar-latest.json', feeds: 'Chat Hub (notificaciones de gates)', regen: 'cron gates-radar (automático)' },
  { file: '.local-runtime/automation-radar.json', feeds: 'este scan', regen: 'npm run automation:scan' },
  { file: '.agents/data/debt-triage-latest.json', feeds: 'Chat Hub + session:next', regen: 'npm run strategy:debt-triage (verificar nombre real)' },
  { file: '.agents/data/compass/state-latest.json', feeds: 'Chat Hub', regen: 'compass scheduler (automático)' },
  { file: '.agents/data/square/state-latest.json', feeds: 'Chat Hub', regen: 'square scheduler (automático)' },
];
for (const f of RUNTIME_FEEDERS) {
  const p = join(ROOT, f.file);
  if (!existsSync(p)) {
    opportunities.push({ kind: 'artefacto-stale', target: f.file, evidence: 'no existe — la fuente nunca corrió', suggestion: f.regen, effort: 'bajo' });
    continue;
  }
  const age = Date.now() - statSync(p).mtimeMs;
  if (age > STALE_MS) {
    opportunities.push({
      kind: 'artefacto-stale',
      target: f.file,
      evidence: `mtime hace ${Math.round(age / 3600000)}h — alimenta ${f.feeds}`,
      suggestion: `correr ${f.regen} o agendarlo`,
      effort: 'bajo',
    });
  }
}

// 4. `npm run X` en OPERACIONES.md no cubiertos por schedulers.
const ops = read(join(ROOT, 'docs', 'MANUALES', 'OPERACIONES.md'));
const npmRuns = [...ops.matchAll(/npm run ([\w:-]+)/g)].map((m) => m[1]);
for (const name of new Set(npmRuns)) {
  if (!scripts[name]) continue;
  const base = (scripts[name] || '').replace(/^npm (run )?/, '').split('&&')[0].trim();
  const covered = corpus.includes(name) || corpus.includes(base) || sessionCheckIncludes(name, base);
  if (!covered) {
    opportunities.push({
      kind: 'doc-manual',
      target: `npm run ${name}`,
      evidence: `documentado como paso manual en OPERACIONES.md — sin scheduler`,
      suggestion: 'evaluar si es runbook humano (OK) o gate automatizable',
      effort: 'bajo',
    });
  }
}
function sessionCheckIncludes(name, base) {
  const sc = read(join(ROOT, 'scripts/setup/session-check.mjs'));
  return sc.includes(name) || sc.includes(base);
}

// Orden: gates primero (afectan verdad), después artefactos, scripts, docs.
const KIND_ORDER = { 'gate-manual': 0, 'artefacto-stale': 1, 'script-huerfano': 2, 'doc-manual': 3 };
opportunities.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);

const artifact = {
  generated_at: new Date().toISOString(),
  total: opportunities.length,
  by_kind: opportunities.reduce((m, o) => ((m[o.kind] = (m[o.kind] || 0) + 1), m), {}),
  opportunities,
};

try {
  mkdirSync(dirname(OUT_JSON), { recursive: true });
  writeFileSync(OUT_JSON, JSON.stringify(artifact, null, 2));
  mkdirSync(dirname(OUT_MD), { recursive: true });
  writeFileSync(OUT_MD, [
    `# Automation radar — ${artifact.generated_at}`,
    '',
    `Total: ${artifact.total} oportunidades · ${JSON.stringify(artifact.by_kind)}`,
    '',
    '| Tipo | Target | Evidencia | Sugerencia |',
    '|---|---|---|---|',
    ...opportunities.map((o) => `| ${o.kind} | \`${o.target}\` | ${o.evidence} | ${o.suggestion} |`),
    '',
  ].join('\n'));
} catch (e) {
  console.error('no se pudo escribir artefacto:', e.message);
}

if (JSON_OUT) {
  console.log(JSON.stringify(artifact, null, 2));
} else {
  console.log(`Automation radar — ${artifact.total} oportunidades`);
  for (const o of opportunities.slice(0, 40)) {
    console.log(`  [${o.kind}] ${o.target} — ${o.suggestion}`);
  }
  if (opportunities.length > 40) console.log(`  … y ${opportunities.length - 40} más (ver reports/automation-radar.md)`);
  console.log(`Detalle: .local-runtime/automation-radar.json + reports/automation-radar.md`);
}
