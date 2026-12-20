#!/usr/bin/env node
/**
 * verify-docs.mjs — `npm run docs:verify`
 *
 * Verifica que la documentación viva no mienta, contra `.harness/facts.json`
 * (generado desde disco por scripts/docs/gen-facts.mjs):
 *
 *  1. Secciones <!-- GENERATED:* --> de docs/MANUALES/* sin drift
 *     (se regeneran con `node scripts/docs/gen-facts.mjs --write-docs`).
 *  2. Paths citados en backticks en AGENTS.md y docs/MANUALES/* existen.
 *  3. Env vars `BYEBUT_*`/`[A-Z_]+` citadas en manuales están en .env.example.
 *  4. `npm run <script>` citados existen en package.json.
 *
 * Exit 1 si hay drift real (paths faltantes, env vars no declaradas,
 * scripts inexistentes, secciones generated desactualizadas).
 * Warnings (no fallan): env vars de terceros, paths con placeholders.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectFacts, factsSnapshotMatches, sectionFor } from './gen-facts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = [
  'AGENTS.md',
  'docs/SOURCE_OF_TRUTH.md',
  'docs/AGENT_CONTRACTS.md',
  'docs/AGENT_ROLES.md',
  'server/README.md',
  '.github/copilot-instructions.md',
  ...fs.readdirSync(path.join(ROOT, 'docs/MANUALES')).filter((f) => f.endsWith('.md')).map((f) => `docs/MANUALES/${f}`),
  ...fs.readdirSync(path.join(ROOT, '.harness/steering')).filter((f) => f.endsWith('.md')).map((f) => `.harness/steering/${f}`),
];

const errors = [];
const warnings = [];
const facts = collectFacts();
const pkgScripts = new Set(facts.npm_scripts);
const envSet = new Set(facts.env_vars);

// `.harness/facts.json` is a generated snapshot, not an input to collection.
const factsSnapshotPath = path.join(ROOT, '.harness/facts.json');
if (!fs.existsSync(factsSnapshotPath)) {
  errors.push('.harness/facts.json no existe — correr npm run docs:gen');
} else {
  try {
    const snapshot = JSON.parse(fs.readFileSync(factsSnapshotPath, 'utf8'));
    if (!factsSnapshotMatches(snapshot, facts)) {
      errors.push('.harness/facts.json desactualizado — correr npm run docs:gen');
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    errors.push(`.harness/facts.json inválido — correr npm run docs:gen (${detail})`);
  }
}

// ── 1. GENERATED drift ──────────────────────────────────────────────
for (const doc of DOCS) {
  const fp = path.join(ROOT, doc);
  if (!fs.existsSync(fp)) continue;
  const md = fs.readFileSync(fp, 'utf8');
  for (const m of md.matchAll(/<!-- GENERATED:([\w-]+) -->[\s\S]*?<!-- \/GENERATED:[\w-]+ -->/g)) {
    const name = m[0].match(/GENERATED:([\w-]+)/)[1];
    const fresh = sectionFor(name, facts);
    if (fresh && fresh !== m[0]) {
      errors.push(`${doc}: sección GENERATED:${name} desactualizada — correr gen-facts.mjs --write-docs`);
    }
  }
}

// ── helpers de extracción ───────────────────────────────────────────
const PATH_RE = /`((?:landing-next|server|scripts|docs|\.agents|\.harness|rust-[\w-]+|device-agent|supabase|packages|_attic)\/[^`\s)]+)`/g;
const ENV_RE = /\b(BYEBUT_[A-Z0-9_]+|RUST_[A-Z0-9_]+|WS_[A-Z0-9_]+|GAME_DEV_[A-Z0-9_]+|ANALYTICS_[A-Z0-9_]+|GATEWAY_[A-Z0-9_]+|PORT)\b/g;
const NPM_RE = /npm run ([a-zA-Z0-9_-]+(?::[a-zA-Z0-9_-]+)*)/g;

const PLACEHOLDER = /[<>*{}$]|\.\.\.|YYYY|MM-DD|\{name\}|sessionId/i;

for (const doc of DOCS) {
  const fp = path.join(ROOT, doc);
  if (!fs.existsSync(fp)) continue;
  const md = fs.readFileSync(fp, 'utf8');

  // 2. paths en backticks
  for (const m of md.matchAll(PATH_RE)) {
    let p = m[1].replace(/\/+$/, '');
    if (PLACEHOLDER.test(p)) continue;
    // rutas con wildcard: verificar el prefijo de directorio
    if (p.includes('*')) p = p.slice(0, p.indexOf('*')).replace(/\/+$/, '');
    if (!fs.existsSync(path.join(ROOT, p)) && !fs.existsSync(path.join(ROOT, p, 'index.ts'))) {
      errors.push(`${doc}: path citado no existe → ${m[1]}`);
    }
  }

  // 3. env vars (salta matches que son filenames .md/.rs/etc)
  for (const m of md.matchAll(ENV_RE)) {
    const v = m[1];
    const nextCh = md[m.index + m[0].length];
    if (nextCh === '.') continue; // GAME_DEV_SIDECAR.md → filename, no env var
    if (v === 'PORT') continue;
    if (!envSet.has(v)) {
      warnings.push(`${doc}: env var \`${v}\` no está en .env.example (¿declararla o es de otro sistema?)`);
    }
  }

  // 4. npm scripts (salta placeholders tipo `npm run migrate:<dominio>`)
  for (const m of md.matchAll(NPM_RE)) {
    const nextCh = md[m.index + m[0].length];
    if (nextCh === ':' || nextCh === '<') continue;
    if (!pkgScripts.has(m[1])) {
      errors.push(`${doc}: \`npm run ${m[1]}\` no existe en package.json scripts`);
    }
  }
}

// ── reporte ─────────────────────────────────────────────────────────
for (const w of warnings) console.log(`WARN  ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(`\ndocs:verify — ${errors.length} errores, ${warnings.length} warnings (${DOCS.length} docs, ${facts.routes.dashboard.length} dashboards, ${facts.agents.length} agents, ${facts.env_vars.length} env vars)`);
process.exit(errors.length ? 1 : 0);
