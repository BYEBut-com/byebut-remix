#!/usr/bin/env node
/**
 * canonical-sync/pull.mjs — cliente PULL del canonical root (Alloy 5d).
 *
 * Baja el manifest de `GET :8087/api/v1/state/canonical/snapshot`, compara
 * contra el mirror local y pide `GET .../delta?file=<rel>&since=<offset>`
 * por cada `*.jsonl` con bytes nuevos. Append-only ⇒ delta = bytes nuevos.
 *
 * Escribe líneas JSON re-serializadas (`JSON.stringify` + '\n') en
 * `<mirror>/<rel>`. OJO: el endpoint devuelve los records parseados, no
 * los bytes crudos — una línea no-JSON llega como string JSON (quoted).
 * Los offsets persistidos son los `to_offset` del SERVER (bytes remotos),
 * no el tamaño local.
 *
 * Estado: `<mirror>/.sync_state.json` →
 *   { version, files: { "<rel>": { offset, remote_size, lines, synced_at,
 *                                 status: "synced"|"partial"|"missing_remote" } } }
 *
 * Config (env > flags > default):
 *   BYEBUT_CANONICAL_SIDECAR_URL  default http://127.0.0.1:8087
 *   BYEBUT_CANONICAL_MIRROR_DIR   default <repo>/.agents/data/canonical_mirror
 *   SIDECAR_API_KEY (o --key / .env raíz) → header X-Sidecar-Key
 *
 * Flags:
 *   --url <u>  --dir <d>  --key <k>  --max-files <n>  --max-bytes <n>
 *   --dry-run  --prune (borra mirrors de archivos que ya no están en el
 *   manifest remoto)  --watch <secs> (loop; default: una pasada)
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, statSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// ─── Args / config ──────────────────────────────────────────────────────────

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const hasFlag = (f) => process.argv.includes(f);

const URL_BASE = (argValue('--url') || process.env.BYEBUT_CANONICAL_SIDECAR_URL || 'http://127.0.0.1:8087').replace(/\/+$/, '');
const MIRROR_DIR = resolve(argValue('--dir') || process.env.BYEBUT_CANONICAL_MIRROR_DIR || join(ROOT, '.agents', 'data', 'canonical_mirror'));
const MAX_FILES = parseInt(argValue('--max-files') || process.env.BYEBUT_CANONICAL_MAX_FILES || '0', 10) || Infinity;
const MAX_BYTES = parseInt(argValue('--max-bytes') || process.env.BYEBUT_CANONICAL_MAX_BYTES || '0', 10) || Infinity;
const DRY_RUN = hasFlag('--dry-run');
const PRUNE = hasFlag('--prune');
const WATCH_SECS = parseInt(argValue('--watch') || '0', 10) || 0;

function loadSidecarKey() {
  if (argValue('--key')) return argValue('--key');
  if (process.env.SIDECAR_API_KEY) return process.env.SIDECAR_API_KEY;
  try {
    const env = readFileSync(join(ROOT, '.env'), 'utf8');
    const m = env.match(/^SIDECAR_API_KEY=(.+)$/m);
    return m ? m[1].trim() : null;
  } catch { return null; }
}
const KEY = loadSidecarKey();

// Telemetría que NO va al mirror: prediction_feedback.jsonl es señal de
// calibración (predicho-vs-real por dominio), no conocimiento curado — el
// store local de :8087 ya lo conserva completo. Excluirlo baja la carga del
// pull (es el archivo que más líneas agrega por pasada) sin perder nada.
// Override: BYEBUT_CANONICAL_MIRROR_SKIP="a.jsonl,b.jsonl" (vacío = sin skips).
const SKIP_FILES = new Set(
  (process.env.BYEBUT_CANONICAL_MIRROR_SKIP ?? 'self_generated/prediction_feedback.jsonl')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

const STATE_PATH = join(MIRROR_DIR, '.sync_state.json');

// ─── HTTP ───────────────────────────────────────────────────────────────────

async function apiGet(path) {
  const headers = {};
  if (KEY) headers['X-Sidecar-Key'] = KEY;
  const res = await fetch(`${URL_BASE}${path}`, {
    headers,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GET ${path} → HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

// ─── Estado local ───────────────────────────────────────────────────────────

function loadState() {
  try {
    const s = JSON.parse(readFileSync(STATE_PATH, 'utf8'));
    if (s && typeof s === 'object' && s.files) return s;
  } catch { /* missing/corrupt → estado vacío */ }
  return { version: 1, files: {} };
}

function saveState(state) {
  if (DRY_RUN) return;
  mkdirSync(MIRROR_DIR, { recursive: true });
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n');
}

function mirrorPath(rel) {
  // rel viene del server ya validado (.jsonl, sin '..'), doble-check local.
  const p = resolve(MIRROR_DIR, rel);
  if (!p.startsWith(MIRROR_DIR + '\\') && !p.startsWith(MIRROR_DIR + '/') && p !== MIRROR_DIR) {
    throw new Error(`path fuera del mirror: ${rel}`);
  }
  return p;
}

// ─── Sync de un archivo ─────────────────────────────────────────────────────

/**
 * Un GET delta por archivo por pasada (el endpoint devuelve todas las
 * líneas completas desde `since` en una sola respuesta — no hay
 * paginación). Devuelve { status, lines_added, offset, remote_size }.
 * status: "synced" (offset==size) | "partial" (última línea incompleta:
 * el server no la devuelve, to_offset queda antes de ella y el offset
 * persistido la re-pide en la próxima pasada).
 */
async function syncFile(rel, stateEntry, budget) {
  const local = mirrorPath(rel);
  const hadLocal = existsSync(local);
  const stateOffset = stateEntry?.offset ?? 0;

  // Local existe pero no hay offset registrado → estado inconsistente:
  // re-bajar completo a temp y reemplazar (evita duplicar líneas).
  const resyncFromZero = hadLocal && !stateEntry;
  const offset = resyncFromZero ? 0 : stateOffset;

  // Rotación del lado remoto (rotate-jsonl.mjs achica el archivo): el
  // offset persistido queda > size → el server responde 400
  // "since (N) > size (M)". Recover: resync desde 0 (full re-download al
  // .tmp + rename atómico — el mirror queda consistente con el remote
  // rotado, sin duplicar líneas).
  let delta;
  try {
    delta = await apiGet(`/api/v1/state/canonical/delta?file=${encodeURIComponent(rel)}&since=${offset}`);
  } catch (e) {
    if (/since \(\d+\) > size/.test(e.message) && offset !== 0) {
      const fresh = await apiGet(`/api/v1/state/canonical/delta?file=${encodeURIComponent(rel)}&since=0`);
      return finishSync(local, stateEntry, fresh, true, 0, budget);
    }
    throw e;
  }
  return finishSync(local, stateEntry, delta, resyncFromZero, offset, budget);
}

function finishSync(local, stateEntry, delta, resyncFromZero, fallbackOffset, budget) {
  const remoteSize = delta.size ?? stateEntry?.remote_size ?? 0;
  const lines = delta.lines || [];
  const toOffset = delta.to_offset ?? fallbackOffset;
  let linesAdded = 0;

  if (lines.length > 0 && !DRY_RUN) {
    const target = resyncFromZero ? `${local}.tmp` : local;
    mkdirSync(dirname(target), { recursive: true });
    const payload = lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
    if (resyncFromZero) {
      writeFileSync(target, payload);
    } else {
      appendFileSync(target, payload);
    }
    linesAdded = lines.length;
    budget.bytes -= Buffer.byteLength(payload);
  }

  if (resyncFromZero && !DRY_RUN && existsSync(`${local}.tmp`)) {
    renameSync(`${local}.tmp`, local);
  }

  const status = toOffset >= remoteSize ? 'synced' : 'partial';
  return { status, lines_added: linesAdded, offset: toOffset, remote_size: remoteSize };
}

// ─── Una pasada ─────────────────────────────────────────────────────────────

async function runOnce() {
  const manifest = await apiGet('/api/v1/state/canonical/snapshot');
  const remoteFiles = new Map((manifest.files || []).map((f) => [f.file, f]));
  const state = loadState();
  state.repo = manifest.repo;
  state.last_sync_at = new Date().toISOString();

  const budget = { files: MAX_FILES, bytes: MAX_BYTES };
  const summary = { synced: 0, partial: 0, unchanged: 0, missing_remote: 0, errors: 0, bytes_received: 0, deferred: 0 };

  const rels = [...remoteFiles.keys()].sort();
  for (const rel of rels) {
    if (SKIP_FILES.has(rel)) {
      summary.unchanged += 1; // skipped by policy, no cuenta como error
      continue;
    }
    const meta = remoteFiles.get(rel);
    const entry = state.files[rel];
    // Skip si ya está al día por size (heurística: offset==bytes del
    // manifest y status synced la pasada anterior).
    if (entry && entry.status === 'synced' && entry.offset === entry.remote_size && entry.remote_size === meta.bytes) {
      summary.unchanged += 1;
      continue;
    }
    if (budget.files <= 0 || budget.bytes <= 0) {
      summary.deferred += 1;
      continue;
    }
    try {
      const r = await syncFile(rel, entry, budget);
      budget.files -= 1;
      state.files[rel] = {
        offset: r.offset,
        remote_size: r.remote_size,
        lines_total: (entry?.lines_total ?? 0) + r.lines_added,
        synced_at: new Date().toISOString(),
        status: r.status,
      };
      summary[r.status === 'synced' ? 'synced' : 'partial'] += 1;
      if (!DRY_RUN) console.log(`  ${r.status === 'synced' ? '✓' : '~'} ${rel}  +${r.lines_added} lines  offset=${r.offset}/${r.remote_size}`);
    } catch (e) {
      summary.errors += 1;
      console.error(`  ✗ ${rel}: ${e.message}`);
    }
  }

  // Archivos que estaban en el mirror pero ya no están en el manifest,
  // o que la policy de skip excluye (telemetría): limpiar estado+archivo.
  for (const rel of Object.keys(state.files)) {
    if (SKIP_FILES.has(rel)) {
      delete state.files[rel];
      if (!DRY_RUN) {
        try { rmSync(mirrorPath(rel), { force: true }); } catch { /* best-effort */ }
      }
      continue;
    }
    if (!remoteFiles.has(rel)) {
      state.files[rel].status = 'missing_remote';
      summary.missing_remote += 1;
      if (PRUNE && !DRY_RUN) {
        try { rmSync(mirrorPath(rel), { force: true }); } catch { /* best-effort */ }
        delete state.files[rel];
      }
    }
  }

  saveState(state);
  console.log(`[canonical-sync] ${URL_BASE} → ${MIRROR_DIR}`);
  console.log(`[canonical-sync] repo=${manifest.repo} files_remote=${remoteFiles.size} ` +
    `synced=${summary.synced} partial=${summary.partial} unchanged=${summary.unchanged} ` +
    `missing_remote=${summary.missing_remote} deferred=${summary.deferred} errors=${summary.errors}` +
    (DRY_RUN ? ' (dry-run)' : ''));
  return summary.errors === 0;
}

// ─── Main ───────────────────────────────────────────────────────────────────

if (WATCH_SECS > 0) {
  console.log(`[canonical-sync] watch mode: cada ${WATCH_SECS}s`);
  for (;;) {
    try { await runOnce(); } catch (e) { console.error(`[canonical-sync] ${e.message}`); }
    await new Promise((r) => setTimeout(r, WATCH_SECS * 1000));
  }
} else {
  try {
    const ok = await runOnce();
    // Sin process.exit(): en Windows, cerrar handles fetch (undici) durante
    // el exit dispara un assert de libuv. exitCode deja salir limpio.
    process.exitCode = ok ? 0 : 1;
  } catch (e) {
    console.error(`[canonical-sync] fatal: ${e.message}`);
    process.exitCode = 1;
  }
}
