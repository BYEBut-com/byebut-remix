#!/usr/bin/env node
/**
 * sync-vercel.mjs — Empuja vars declaradas (target vercel-landing) desde el
 * canonical_file (landing-next/.env.vercel) hacia el proyecto Vercel linkeado.
 *
 * Uso:
 *   node scripts/envmesh/sync-vercel.mjs --dry-run   # muestra qué haría
 *   node scripts/envmesh/sync-vercel.mjs             # aplica (production + preview)
 *   node scripts/envmesh/sync-vercel.mjs --keys A,B  # solo esas keys
 *
 * Nunca imprime valores. Lee el schema envs/envs.json para saber qué vars
 * están declaradas para el target vercel-landing.
 */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// En Windows `vercel` es un .cmd: hay que pasar por cmd.exe. El valor va por
// stdin (nunca por argv) para evitar problemas de quoting con secretos.
const IS_WIN = process.platform === 'win32';
function runVercel(args, input) {
  if (IS_WIN) {
    return execFileSync(
      process.env.ComSpec || 'cmd.exe',
      ['/d', '/s', '/c', 'vercel', ...args],
      { cwd: root, encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] },
    );
  }
  return execFileSync('vercel', args, {
    cwd: root,
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const onlyMissing = args.includes('--only-missing');
const keysIdx = args.indexOf('--keys');
const onlyKeys = keysIdx >= 0 ? args[keysIdx + 1].split(',') : null;

const schema = JSON.parse(readFileSync(join(root, 'envs/envs.json'), 'utf8'));
const target = schema.targets.find((t) => t.name === 'vercel-landing');
const canonical = join(root, target.canonical_file);
if (!existsSync(canonical)) {
  console.error(`canonical_file no existe: ${target.canonical_file}`);
  process.exit(1);
}

// Parsear .env.vercel (sin imprimir valores)
const envText = readFileSync(canonical, 'utf8');
const values = new Map();
for (const line of envText.split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (!m) continue;
  let v = m[2];
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  values.set(m[1], v);
}

// Vars declaradas para vercel-landing
const declared = new Map(
  schema.vars
    .filter((v) => (v.targets || []).includes('vercel-landing'))
    .map((v) => [v.key, v]),
);

// Overrides puntuales. OJO: el canonical_file (.env.vercel) tiene URLs
// stale de Railway (byebut-backend-production.railway.app da 404 en /api/*).
// El backend LIVE verificado es byebut-remix-production.up.railway.app.
const LIVE_BACKEND = 'https://byebut-remix-production.up.railway.app';
const OVERRIDES = {
  NEXT_PUBLIC_BACKEND_URL: LIVE_BACKEND,
  NEXT_PUBLIC_API_URL: LIVE_BACKEND,
  BACKEND_URL: LIVE_BACKEND,
};
for (const [k, v] of Object.entries(OVERRIDES)) {
  values.set(k, v); // override gana sobre el canonical_file (URLs stale)
  if (!declared.has(k)) declared.set(k, { key: k, kind: 'public' });
}

// --only-missing: saltear keys que ya existen en Vercel (production)
let existing = new Set();
if (onlyMissing) {
  try {
    const out = runVercel(['env', 'ls', 'production']);
    existing = new Set(out.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter(Boolean));
  } catch {
    console.error('no se pudo listar envs de Vercel');
    process.exit(1);
  }
}

// Solo actuar sobre keys presentes con valor no vacío en el canonical file
const candidates = [...declared.keys()].filter((k) => {
  if (onlyKeys && !onlyKeys.includes(k)) return false;
  if (onlyMissing && existing.has(k)) return false;
  const v = values.get(k);
  return typeof v === 'string' && v.length > 0;
});

const SENSITIVE = /(_KEY|_SECRET|_TOKEN|PASSWORD|PRIVATE)/i;
const isSensitive = (k) => SENSITIVE.test(k) && !k.startsWith('NEXT_PUBLIC_');

console.log(`canonical: ${target.canonical_file} (${values.size} vars con valor)`);
console.log(`candidatas a sincronizar: ${candidates.length}`);
for (const k of candidates) {
  const kind = declared.get(k)?.kind || '?';
  const sens = isSensitive(k) ? 'secret' : 'config';
  console.log(`  ${k}  [${kind}/${sens}]`);
}
if (dryRun) {
  console.log('\n(dry-run — no se escribió nada)');
  process.exit(0);
}

let ok = 0;
let fail = 0;
for (const k of candidates) {
  const value = values.get(k);
  const argsBase = [
    'env', 'add', k,
    '--force',
    '--yes',
    isSensitive(k) ? '--sensitive' : '--no-sensitive',
  ];
  for (const env of ['production', 'preview']) {
    try {
      runVercel([...argsBase, env], value + '\n');
      ok++;
    } catch (e) {
      fail++;
      const msg = String(e.stderr || e.message || '').split('\n').filter(Boolean).slice(0, 3).join(' | ');
      console.error(`FAIL ${k} [${env}]: ${msg}`);
    }
  }
}
console.log(`\nlisto: ${ok} escrituras OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
