#!/usr/bin/env node
/**
 * prompt-sync.mjs — detecta y repara drift entre las DOS fuentes del
 * system prompt del swarm:
 *
 *   1. BYEBUT_SYSTEM_PROMPT en rust-shared-modules/src/llm/canonical_rag.rs
 *      (const &str = "..."; — literal de una línea con escapes \n \" \\)
 *   2. Bloque SYSTEM """...""" de ai_predictor/Modelfile
 *
 * Contrato de sincronización: el SYSTEM del Modelfile debe CONTENER el
 * texto canónico de la const verbatim (normalizado) y puede tener bloques
 * extra propios después (ej. ARQUITECTURA REAL).
 *
 * Uso:
 *   node scripts/prompt-sync.mjs          # verifica: exit 0 sync / 1 drift / 2 error
 *   node scripts/prompt-sync.mjs --fix    # reescribe SYSTEM = canónico + extras
 *   node scripts/prompt-sync.mjs --help
 *
 * Sin dependencias npm. Determinista.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUST_FILE = join(ROOT, 'rust-shared-modules', 'src', 'llm', 'canonical_rag.rs');
const MODelfILE = join(ROOT, 'ai_predictor', 'Modelfile');

function usage() {
  console.log('Uso: node scripts/prompt-sync.mjs [--fix|--help]');
}

/** Desescapa un literal de string Rust (\n \t \" \\ y \'). */
function unescapeRust(s) {
  return s.replace(/\\(n|t|r|'|"|\\|0)/g, (_, c) =>
    ({ n: '\n', t: '\t', r: '\r', "'": "'", '"': '"', '\\': '\\', '0': '\0' })[c]
  );
}

/** Extrae BYEBUT_SYSTEM_PROMPT del literal &str (una o varias líneas fuente). */
function extractRustPrompt(src) {
  const marker = 'BYEBUT_SYSTEM_PROMPT';
  const idx = src.indexOf(marker);
  if (idx === -1) throw new Error('BYEBUT_SYSTEM_PROMPT no encontrado en canonical_rag.rs');
  const eq = src.indexOf('=', idx);
  const start = src.indexOf('"', eq);
  if (eq === -1 || start === -1) throw new Error('No se halló el literal del prompt');
  // El literal puede ser "..." simple o r#"..."# raw — acá es simple.
  let i = start + 1;
  let out = '';
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') { out += c + (src[i + 1] ?? ''); i += 2; continue; }
    if (c === '"') break;
    out += c; i++;
  }
  if (i >= src.length) throw new Error('Literal del prompt sin cierre');
  return unescapeRust(out).trim();
}

/** Extrae el contenido del bloque SYSTEM """...""" del Modelfile. */
function extractModelfileSystem(src) {
  const m = src.match(/SYSTEM\s*"""([\s\S]*?)"""/);
  if (!m) throw new Error('No se halló bloque SYSTEM """ en Modelfile');
  return m[1].replace(/^\n+/, '').replace(/\s+$/, '');
}

/** Normaliza: trim por línea + trim global + un solo \n final. */
function norm(t) {
  return t.split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();
}

/**
 * Devuelve {synced, extras} — extras = líneas del SYSTEM del Modelfile que
 * no forman parte del texto canónico (se preservan en --fix).
 */
function analyze(rustText, modelfileText) {
  const r = norm(rustText);
  const m = norm(modelfileText);
  if (m === r || m.startsWith(r)) {
    return { synced: true, extras: m === r ? '' : m.slice(r.length).replace(/^\n+/, '') };
  }
  // Drift: extras = líneas del Modelfile ausentes del conjunto de líneas
  // canónicas (heurística conservadora para --fix).
  const rustLines = new Set(r.split('\n').map((l) => l.trim()));
  const extras = m
    .split('\n')
    .filter((l) => l.trim() !== '' && !rustLines.has(l.trim()))
    .join('\n');
  return { synced: false, extras };
}

function firstDivergence(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  const la = a.lastIndexOf('\n', i);
  const lb = b.lastIndexOf('\n', i);
  return {
    pos: i,
    rust: a.slice(Math.max(0, la + 1), i + 40).split('\n')[0],
    modelfile: b.slice(Math.max(0, lb + 1), i + 40).split('\n')[0],
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) { usage(); return 0; }
  const fix = args.includes('--fix');

  for (const f of [RUST_FILE, MODelfILE]) {
    if (!existsSync(f)) { console.error(`ERROR: no existe ${f}`); return 2; }
  }

  const rustText = extractRustPrompt(readFileSync(RUST_FILE, 'utf8'));
  const mfSrc = readFileSync(MODelfILE, 'utf8');
  const mfText = extractModelfileSystem(mfSrc);
  const { synced, extras } = analyze(rustText, mfText);

  if (synced) {
    console.log('OK: BYEBUT_SYSTEM_PROMPT y SYSTEM de Modelfile están sincronizados.');
    return 0;
  }

  const d = firstDivergence(norm(rustText), norm(mfText));
  console.error('DRIFT DETECTADO entre BYEBUT_SYSTEM_PROMPT y SYSTEM de Modelfile:');
  console.error(`  pos ${d.pos} | rust: "${d.rust}"`);
  console.error(`  pos ${d.pos} | modelfile: "${d.modelfile}"`);

  if (!fix) {
    console.error('Corré con --fix para reescribir SYSTEM = canónico + extras preservados.');
    return 1;
  }

  // --fix: SYSTEM = texto canónico + extras detectados (si los hay).
  const newSystem = norm(rustText) + (extras.trim() ? `\n\n${extras.trim()}` : '');
  const newSrc = mfSrc.replace(
    /(SYSTEM\s*""")([\s\S]*?)(""")/,
    (_, open, _old, close) => `${open}\n${newSystem}\n${close}`
  );
  writeFileSync(MODelfILE, newSrc, 'utf8');
  console.log('OK: Modelfile SYSTEM reescrito = canónico + extras preservados.');
  return 0;
}

process.exit(main());
