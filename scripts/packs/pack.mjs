#!/usr/bin/env node
// ByeBut Pack — gestor de unidades desplegables versionadas.
// Equivalente soberano del sistema de plugins/marketplace: un pack es
// pack.json + componentes (skills, rules, missions, hooks, agents, mcp).
// Uso: node scripts/packs/pack.mjs <validate|install|list|info> [pack-dir]
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PACKS_DIR = join(ROOT, 'config', 'packs');
const REGISTRY_FILE = join(ROOT, '.agents', 'packs', 'installed.json');
const COMPONENT_DIRS = {
  skills: join(ROOT, '.agents', 'skills'),
  rules: join(ROOT, '.agents', 'rules'),
  missions: join(ROOT, '.agents', 'missions'),
  hooks: join(ROOT, '.devin'),
  mcp: join(ROOT, '.harness'),
};

function die(msg, code = 1) { console.error(`✗ ${msg}`); process.exit(code); }
function ok(msg) { console.log(`✓ ${msg}`); }

function findPack(nameOrPath) {
  const candidates = [
    resolve(ROOT, nameOrPath),
    join(PACKS_DIR, nameOrPath),
    join(PACKS_DIR, nameOrPath, 'pack.json'),
  ];
  for (const c of candidates) {
    const p = c.endsWith('pack.json') ? c : join(c, 'pack.json');
    if (existsSync(p)) return p;
  }
  die(`pack no encontrado: ${nameOrPath} (buscado en ${PACKS_DIR})`);
}

function loadPack(path) {
  let pack;
  try { pack = JSON.parse(readFileSync(path, 'utf8')); }
  catch (e) { die(`pack.json inválido: ${e.message}`); }
  return { pack, path: dirname(path) };
}

function validate(path) {
  const { pack } = loadPack(path);
  const errors = [];
  const warn = [];

  for (const f of ['name', 'version', 'components']) {
    if (pack[f] === undefined) errors.push(`falta campo requerido: ${f}`);
  }
  if (pack.name && !/^[a-z0-9][a-z0-9-]*$/.test(pack.name))
    errors.push(`name inválido (kebab-case): ${pack.name}`);
  if (pack.version && !/^\d+\.\d+\.\d+/.test(pack.version))
    errors.push(`version debe ser semver: ${pack.version}`);

  const comps = pack.components || {};
  for (const [kind, items] of Object.entries(comps)) {
    if (!Array.isArray(items)) { errors.push(`components.${kind} debe ser array`); continue; }
    for (const item of items) {
      if (typeof item !== 'string') { errors.push(`components.${kind}[]: item no-string`); continue; }
      if (kind === 'agents') {
        // agents son nombres lógicos, no paths — se validan contra el registry en runtime
        continue;
      }
      const full = item.startsWith('/') ? item : join(ROOT, item);
      if (!existsSync(full)) {
        (kind === 'mcp' ? warn : errors).push(`${kind}: path no existe → ${item}`);
      }
    }
  }

  if (pack.signature && pack.signature.status === 'unsigned')
    warn.push('pack sin firma VC — instalable solo en modo trust local');

  if (errors.length) {
    console.log(`✗ ${pack.name}@${pack.version} — ${errors.length} error(es):`);
    errors.forEach(e => console.log(`  ✗ ${e}`));
    warn.forEach(w => console.log(`  ! ${w}`));
    process.exit(1);
  }
  console.log(`✓ ${pack.name}@${pack.version} — válido`);
  const counts = Object.entries(comps).map(([k, v]) => `${k}:${v.length}`).join(' ');
  console.log(`  componentes → ${counts}`);
  warn.forEach(w => console.log(`  ! ${w}`));
}

function loadRegistry() {
  if (!existsSync(REGISTRY_FILE)) return { packs: {} };
  try { return JSON.parse(readFileSync(REGISTRY_FILE, 'utf8')); }
  catch { return { packs: {} }; }
}

function saveRegistry(reg) {
  mkdirSync(dirname(REGISTRY_FILE), { recursive: true });
  writeFileSync(REGISTRY_FILE, JSON.stringify(reg, null, 2) + '\n');
}

function install(nameOrPath) {
  const path = findPack(nameOrPath);
  const { pack } = loadPack(path);
  try {
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'packs', 'pack.mjs'), 'validate', path], { stdio: 'inherit' });
  } catch { die('validación falló — instalación abortada'); }

  const reg = loadRegistry();
  const installedAt = new Date().toISOString();
  reg.packs[pack.name] = {
    version: pack.version,
    path: path,
    installed_at: installedAt,
    components: pack.components,
    signature: pack.signature || null,
  };
  saveRegistry(reg);
  ok(`pack instalado: ${pack.name}@${pack.version} → .agents/packs/installed.json`);
  console.log('  Para activar skills/rules en sesiones futuras, los paths ya son del repo.');
  console.log('  Missions disponibles vía POST /api/v1/subagents/mission/{name}');
}

function list() {
  const reg = loadRegistry();
  const names = Object.keys(reg.packs || {});
  if (!names.length) { console.log('(ningún pack instalado — probá: node scripts/packs/pack.mjs install config/packs/byebut-core)'); return; }
  for (const n of names) {
    const p = reg.packs[n];
    console.log(`${n}@${p.version}  instalado:${p.installed_at}  firma:${p.signature?.status || 'none'}`);
  }
}

function info(nameOrPath) {
  const path = findPack(nameOrPath);
  const { pack } = loadPack(path);
  console.log(JSON.stringify(pack, null, 2));
}

const [cmd, arg] = process.argv.slice(2);
switch (cmd) {
  case 'validate': if (!arg) die('uso: pack.mjs validate <pack-dir|name>'); validate(findPack(arg)); break;
  case 'install': if (!arg) die('uso: pack.mjs install <pack-dir|name>'); install(arg); break;
  case 'list': list(); break;
  case 'info': if (!arg) die('uso: pack.mjs info <pack-dir|name>'); info(arg); break;
  default:
    console.log(`ByeBut Pack manager
  validate <pack>   validar pack.json + paths de componentes
  install  <pack>   validar + registrar en .agents/packs/installed.json
  list               packs instalados
  info    <pack>    volcar pack.json`);
    process.exit(cmd ? 1 : 0);
}
