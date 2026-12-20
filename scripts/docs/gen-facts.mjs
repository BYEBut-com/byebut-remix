#!/usr/bin/env node
/**
 * gen-facts.mjs — Genera `.harness/facts.json`: foto factual del repo
 * escaneada desde disco. Fuente única de verdad para manuales y docs:verify.
 *
 * Uso:
 *   node scripts/docs/gen-facts.mjs            # escribe .harness/facts.json
 *   node scripts/docs/gen-facts.mjs --stdout   # imprime JSON sin escribir
 *   node scripts/docs/gen-facts.mjs --write-docs # regenera secciones
 *                                              # <!-- GENERATED:name --> en docs/MANUALES/*
 *
 * Regla: NUNCA editar facts.json ni las secciones generated a mano —
 * se regeneran. La doctrina vive en los manuales fuera de esos bloques.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const ls = (p) => (exists(p) ? fs.readdirSync(path.join(ROOT, p), { withFileTypes: true }) : []);

export function collectFacts() {
  const facts = { generated_at: new Date().toISOString(), repo: 'byebut-remix' };

  // ── Rutas App Router ──────────────────────────────────────────────
  const appDir = 'landing-next/src/app';
  const routeDirs = (rel) =>
    ls(path.join(appDir, rel))
      .filter((d) => d.isDirectory() && !d.name.startsWith('_') && !d.name.startsWith('('))
      .map((d) => d.name)
      .sort();
  const hasPage = (rel) =>
    fs.existsSync(path.join(ROOT, appDir, rel, 'page.tsx')) ||
    fs.existsSync(path.join(ROOT, appDir, rel, 'page.ts'));
  // Rutas con segmentos dinámicos ([param]) también cuentan como ruta.
  const ideRoutes = ls(path.join(appDir, 'ide'))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  facts.routes = {
    dashboard: routeDirs('dashboard').filter((d) => hasPage(path.join('dashboard', d))),
    admin_internal: routeDirs('admin/internal').filter((d) =>
      hasPage(path.join('admin/internal', d)),
    ),
    ide: ['(raíz)', ...ideRoutes.map((r) => `[${r}]`)],
  };

  // ── Servicios pm2 (ecosystem.config.cjs) ──────────────────────────
  facts.services = [];
  try {
    const eco = require(path.join(ROOT, 'ecosystem.config.cjs'));
    for (const app of eco.apps || []) {
      const env = app.env || {};
      const port =
        Object.entries(env).find(([k]) => /PORT$/i.test(k))?.[1] ||
        (app.args?.match(/--port[= ](\d+)/) || [])[1] ||
        null;
      facts.services.push({ name: app.name, port: port ? Number(port) : null });
    }
  } catch (e) {
    facts.services_error = String(e.message || e);
  }

  // ── Agentes del swarm (contracts canónicos en Rust) ───────────────
  facts.agents = [];
  try {
    const src = read('rust-autonomous-sidecar/src/agent_contracts.rs');
    for (const m of src.matchAll(/agent:\s*"([A-Za-z0-9]+)"/g)) {
      facts.agents.push(m[1]);
    }
    facts.agents = [...new Set(facts.agents)].sort();
  } catch {
    /* contracts ausente */
  }

  // ── Env vars (.env.example) ───────────────────────────────────────
  facts.env_vars = exists('.env.example')
    ? read('.env.example')
        .split('\n')
        .map((l) => l.match(/^\s*([A-Z][A-Z0-9_]+)\s*=/)?.[1])
        .filter(Boolean)
    : [];
  facts.env_vars = [...new Set(facts.env_vars)].sort();

  // ── Scripts npm ───────────────────────────────────────────────────
  try {
    facts.npm_scripts = Object.keys(JSON.parse(read('package.json')).scripts || {}).sort();
  } catch {
    facts.npm_scripts = [];
  }

  // ── Missions ──────────────────────────────────────────────────────
  facts.missions = ls('.agents/missions')
    .filter((d) => d.name.endsWith('.json'))
    .map((d) => d.name.replace(/\.json$/, ''))
    .sort();

  // ── Manuales ──────────────────────────────────────────────────────
  facts.manuals = ls('docs/MANUALES')
    .filter((d) => d.name.endsWith('.md'))
    .map((d) => `docs/MANUALES/${d.name}`)
    .sort();

  return facts;
}

// ── Generación de secciones markdown ────────────────────────────────
function sectionRoutes(f) {
  const fmt = (arr) => arr.map((r) => `\`/dashboard/${r}\``).join(', ');
  return [
    `<!-- GENERATED:routes-dashboards -->`,
    `**${f.routes.dashboard.length} rutas públicas de dashboard** (generado desde \`landing-next/src/app/dashboard/\` — no editar):`,
    '',
    fmt(f.routes.dashboard),
    '',
    `**${f.routes.admin_internal.length} rutas internas de admin** (\`/admin/internal/*\`, gate \`checkAdminAccess\`):`,
    '',
    f.routes.admin_internal.map((r) => `\`${r}\``).join(', '),
    '',
    `**Sub-rutas IDE**: ${f.routes.ide.map((r) => `\`/ide/${r}\``).join(', ') || '—'}`,
    `<!-- /GENERATED:routes-dashboards -->`,
  ].join('\n');
}

function sectionServices(f) {
  const rows = f.services
    .map((s) => `| \`${s.name}\` | ${s.port ?? '—'} |`)
    .join('\n');
  return [
    `<!-- GENERATED:services -->`,
    '| Servicio pm2 | Puerto |',
    '|---|---|',
    rows,
    `<!-- /GENERATED:services -->`,
  ].join('\n');
}

function sectionAgents(f) {
  return [
    `<!-- GENERATED:agents -->`,
    `**${f.agents.length} agentes con contrato** (fuente: \`rust-autonomous-sidecar/src/agent_contracts.rs\`):`,
    '',
    f.agents.map((a) => `\`${a}\``).join(', '),
    '',
    `Capacidad/health en vivo: \`GET /api/v1/subagents/capacity\` (sidecar activo — slot en \`.local-runtime/subagent-active.json\`).`,
    `<!-- /GENERATED:agents -->`,
  ].join('\n');
}

function sectionMissions(f) {
  return [
    `<!-- GENERATED:missions -->`,
    `**${f.missions.length} missions** en \`.agents/missions/\`:`,
    '',
    f.missions.map((m) => `\`${m}\``).join(', '),
    '',
    `Formato y contratos de steps: \`docs/MANUALES/DESARROLLO.md\` §Missions.`,
    `<!-- /GENERATED:missions -->`,
  ].join('\n');
}

export function sectionFor(name, facts) {
  return GENERATORS[name] ? GENERATORS[name](facts) : null;
}

export function factsSnapshotMatches(snapshot, current) {
  const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!isRecord(snapshot) || !isRecord(current)) return false;

  const withoutGeneratedAt = (value) => {
    const { generated_at: _generatedAt, ...facts } = value;
    return JSON.stringify(facts);
  };

  return withoutGeneratedAt(snapshot) === withoutGeneratedAt(current);
}

const GENERATORS = {
  'routes-dashboards': sectionRoutes,
  services: sectionServices,
  agents: sectionAgents,
  missions: sectionMissions,
};

// Docs vivos que pueden llevar secciones <!-- GENERATED:* -->. Además de
// los manuales se cubren los archivos de gobierno que AGENTS.md manda a
// leer (SOURCE_OF_TRUTH, steering) — si declaran el marker, se regeneran.
const GENERATED_TARGETS = [
  path.join('docs', 'MANUALES'),
  path.join('docs', 'SOURCE_OF_TRUTH.md'),
  path.join('.harness', 'steering', 'tech-stack.md'),
];

function writeDocs(facts) {
  for (const target of GENERATED_TARGETS) {
    const fp = path.join(ROOT, target);
    if (!fs.existsSync(fp)) continue;
    const files = fs.statSync(fp).isDirectory()
      ? fs.readdirSync(fp).filter((n) => n.endsWith('.md')).map((n) => path.join(fp, n))
      : [fp];
    for (const file of files) {
      let md = fs.readFileSync(file, 'utf8');
      let changed = false;
      for (const [name, gen] of Object.entries(GENERATORS)) {
        const re = new RegExp(
          `<!-- GENERATED:${name} -->[\\s\\S]*?<!-- /GENERATED:${name} -->`,
          'g',
        );
        if (re.test(md)) {
          md = md.replace(re, gen(facts));
          changed = true;
        }
      }
      if (changed) fs.writeFileSync(file, md);
      console.log(`${changed ? 'updated' : 'sin secciones generated'}: ${path.relative(ROOT, file)}`);
    }
  }
}

// ── main ────────────────────────────────────────────────────────────
export function main() {
  const facts = collectFacts();
  const args = process.argv.slice(2);
  if (args.includes('--stdout')) {
    console.log(JSON.stringify(facts, null, 2));
  } else {
    const out = path.join(ROOT, '.harness', 'facts.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(facts, null, 2) + '\n');
    console.log(`facts.json escrito: ${facts.routes.dashboard.length} dashboards, ${facts.routes.admin_internal.length} admin, ${facts.services.length} services, ${facts.agents.length} agents, ${facts.env_vars.length} env vars, ${facts.missions.length} missions`);
  }
  if (args.includes('--write-docs')) writeDocs(facts);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
