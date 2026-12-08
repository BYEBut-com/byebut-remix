#!/usr/bin/env node
/**
 * rotate-jsonl.mjs — rotación de datasets canónicos append-only.
 *
 * Los `*.jsonl` de `.agents/training/canonical/` crecen sin tope
 * (2026-12-08: prediction_feedback ~283MB, battery_inbox ~292MB). Esto
 * dispara timeouts en canonical-sync (delta JSON >30s) y carga los
 * índices. Esta rotación:
 *
 *   1. Archiva el HEAD del archivo (todo menos los últimos KEEP_BYTES)
 *      en `.agents/training/archive/<fecha>/<relpath>` — frío, fuera del
 *      canonical root → no se indexa ni se sincroniza, pero no se pierde.
 *   2. Deja en el canonical solo la cola reciente → el corpus RAG, el
 *      índice FTS y el dedup SQLite se re-indexan solos (todos detectan
 *      "archivo achicado" y rebuild — ver canonical_fts.rs sync_file y
 *      battery.rs DedupIndex).
 *
 * Protocolo anti-pérdida (append-only, writers concurrentes):
 *   read → archive(head) → rename(orig → orig.rotating) → si el .rotating
 *   creció durante la lectura, esos bytes extra se agregan a la cola →
 *   write(orig, tail+extra) → unlink(.rotating).
 *   Ventana de pérdida residual: appends entre el último stat y el unlink
 *   (~ms). Aceptable para telemetría dedup'd.
 *
 * Uso:
 *   node scripts/canonical-sync/rotate-jsonl.mjs [--dry-run]
 *
 * Env:
 *   ROTATE_MAX_BYTES   umbral por archivo (default 96MB)
 *   ROTATE_KEEP_BYTES  cola que queda en canonical (default 32MB)
 *   ROTATE_DIR         canonical root (default .agents/training/canonical)
 *   ROTATE_ARCHIVE_DIR destino del head (default <root>/../archive)
 */
import {
  existsSync,
  statSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  mkdirSync,
  appendFileSync,
  openSync,
  closeSync,
  writeSync,
  readSync,
  readdirSync,
} from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CANONICAL = process.env.ROTATE_DIR || join(ROOT, '.agents', 'training', 'canonical');
const ARCHIVE = process.env.ROTATE_ARCHIVE_DIR || join(ROOT, '.agents', 'training', 'archive');
const MAX_BYTES = Number(process.env.ROTATE_MAX_BYTES || 96 * 1024 * 1024);
const KEEP_BYTES = Number(process.env.ROTATE_KEEP_BYTES || 32 * 1024 * 1024);
const DRY_RUN = process.argv.includes('--dry-run');
const LOCK_STALE_MS = 10 * 60 * 1000;

function* walkJsonl(dir) {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walkJsonl(p);
    else if (e.isFile() && e.name.endsWith('.jsonl') && !e.name.endsWith('.rotating')) yield p;
  }
}

/** Primer byte de la cola a conservar: último '\n' que deja ~KEEP_BYTES. */
function findTailStart(buf, keepBytes) {
  const floor = Math.max(0, buf.length - keepBytes);
  // Escanea hacia atrás hasta floor; acepta boundary si la cola queda
  // entre 50% y 200% del objetivo (los lines son chicos comparados con MB).
  for (let i = buf.length - 1; i > floor; i--) {
    if (buf[i] === 0x0a) {
      const tailLen = buf.length - (i + 1);
      if (tailLen >= keepBytes * 0.5 && tailLen <= keepBytes * 2) return i + 1;
    }
  }
  return null;
}

const candidates = [];
for (const p of walkJsonl(CANONICAL)) {
  const size = statSync(p).size;
  if (size > MAX_BYTES) candidates.push({ path: p, size });
}

if (candidates.length === 0) {
  console.log(`[rotate-jsonl] nada que rotar (umbral ${MAX_BYTES} bytes)`);
  process.exit(0);
}

const today = new Date().toISOString().slice(0, 10);
let rotated = 0;
for (const { path, size } of candidates) {
  const rel = relative(CANONICAL, path).split(sep).join('/');
  const rotating = `${path}.rotating`;
  const lock = `${path}.rotate-lock`;

  if (existsSync(lock)) {
    const age = Date.now() - statSync(lock).mtimeMs;
    if (age < LOCK_STALE_MS) {
      console.log(`  ~ ${rel}: lock fresco (${Math.round(age / 1000)}s) — skip`);
      continue;
    }
    unlinkSync(lock);
  }
  if (existsSync(rotating)) {
    console.log(`  ~ ${rel}: .rotating residual — skip (revisar manual)`);
    continue;
  }

  const buf = readFileSync(path);
  const size0 = buf.length;
  const tailStart = findTailStart(buf, KEEP_BYTES);
  if (tailStart === null || tailStart <= 0 || tailStart >= buf.length - 1) {
    console.log(`  ~ ${rel}: no se pudo cortar en boundary seguro — skip`);
    continue;
  }
  const head = buf.subarray(0, tailStart);
  let tail = buf.subarray(tailStart);
  const archivePath = join(ARCHIVE, today, rel);

  console.log(
    `${DRY_RUN ? '[dry] ' : ''}rotando ${rel}: ${(size / 1048576).toFixed(0)}MB → ` +
      `head ${(head.length / 1048576).toFixed(0)}MB a archive, cola ${(tail.length / 1048576).toFixed(0)}MB`
  );
  if (DRY_RUN) continue;

  writeFileSync(lock, String(process.pid));
  try {
    mkdirSync(dirname(archivePath), { recursive: true });
    appendFileSync(archivePath, head);

    renameSync(path, rotating);

    // Bytes agregados por writers entre la lectura y el rename.
    const grown = statSync(rotating).size;
    if (grown > size0) {
      const extra = Buffer.alloc(grown - size0);
      const fd = openSync(rotating, 'r');
      readSync(fd, extra, 0, extra.length, size0);
      closeSync(fd);
      tail = Buffer.concat([tail, extra]);
    }

    const out = openSync(path, 'w');
    writeSync(out, tail);
    closeSync(out);
    unlinkSync(rotating);
    rotated++;
    console.log(`  ✓ ${rel}: archive=${archivePath} nuevo_size=${statSync(path).size}`);
  } catch (e) {
    console.error(
      `  ✗ ${rel}: ${e.message} — head ya archivado; canonical puede quedar en ${rotating}`
    );
  } finally {
    try {
      unlinkSync(lock);
    } catch {}
  }
}
console.log(`[rotate-jsonl] rotados: ${rotated}/${candidates.length}${DRY_RUN ? ' (dry-run)' : ''}`);
