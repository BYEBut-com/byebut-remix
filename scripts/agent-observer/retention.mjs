#!/usr/bin/env node
// SCRIBE retention — rotation/compression for the Devin event stream.
//
// events-YYYY-MM-DD.jsonl files grow unbounded (~17MB/day peak). This
// script gzips files that are BOTH old enough AND fully drained by all
// three watermark pipelines (distill / verify / spec_harvest), and
// deletes .jsonl.gz archives older than the retention window.
//
// Safety rules:
//   - A file is only gzipped when every consumer watermark covers it
//     (state.files[f] >= non-empty line count - margin). Undrained files
//     stay plain .jsonl so the pipelines can finish them.
//   - The three pipelines filter `events-*.jsonl` — `.jsonl.gz` is
//     invisible to them by design.
//   - Never throws: exits 0 on any failure.
//
// Usage: node scripts/agent-observer/retention.mjs [--dry-run]
// Env:   RETENTION_GZIP_DAYS  (default 7)
//         RETENTION_DELETE_DAYS (default 180, for .jsonl.gz archives)
//         RETENTION_DIR        (default .agents/data/event_stream)

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync, unlinkSync, renameSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STREAM_DIR = process.env.RETENTION_DIR || join(ROOT, '.agents', 'data', 'event_stream');
const GZIP_DAYS = parseInt(process.env.RETENTION_GZIP_DAYS || '7', 10);
const DELETE_DAYS = parseInt(process.env.RETENTION_DELETE_DAYS || '180', 10);
const DRY_RUN = process.argv.includes('--dry-run');
// Trailing blank lines never bump the watermark — allow a small margin.
const WATERMARK_MARGIN = 3;

const STATE_FILES = [
  '.distill_state.json',
  '.verify_state.json',
  '.spec_harvest_state.json',
];

function loadWatermarks() {
  const maps = [];
  for (const sf of STATE_FILES) {
    try {
      const s = JSON.parse(readFileSync(join(STREAM_DIR, sf), 'utf8'));
      maps.push(s?.files || {});
    } catch {
      maps.push(null); // state missing/corrupt → treat as "unknown"
    }
  }
  return maps;
}

function nonEmptyLines(path) {
  let n = 0;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (line.trim()) n++;
  }
  return n;
}

function main() {
  if (!existsSync(STREAM_DIR)) return;
  const now = Date.now();
  const gzipMs = GZIP_DAYS * 86_400_000;
  const deleteMs = DELETE_DAYS * 86_400_000;
  const watermarks = loadWatermarks();

  let gzipped = 0;
  let gzBytes = 0;
  let deleted = 0;
  let skipped = 0;

  for (const f of readdirSync(STREAM_DIR)) {
    const path = join(STREAM_DIR, f);
    const st = statSync(path);
    const age = now - st.mtimeMs;

    // ── delete old archives ──────────────────────────────────────────
    if (f.endsWith('.jsonl.gz') && age > deleteMs) {
      if (!DRY_RUN) unlinkSync(path);
      deleted++;
      continue;
    }

    // ── gzip drained daily files ─────────────────────────────────────
    if (!f.startsWith('events-') || !f.endsWith('.jsonl') || age <= gzipMs) continue;

    // Fully drained = every pipeline watermark covers the file.
    // Missing/corrupt state → NOT drained (conservative).
    let drained = watermarks.every((m) => m !== null);
    if (drained) {
      const lines = nonEmptyLines(path);
      drained = watermarks.every((m) => (m[f] || 0) >= lines - WATERMARK_MARGIN);
    }
    if (!drained) {
      skipped++;
      continue;
    }

    const out = path + '.gz';
    if (!DRY_RUN) {
      const tmp = out + '.tmp';
      writeFileSync(tmp, gzipSync(readFileSync(path)));
      renameSync(tmp, out);
      unlinkSync(path);
    }
    gzipped++;
    gzBytes += st.size;
  }

  if (gzipped || deleted || skipped) {
    process.stderr.write(
      `[scribe-retention] ${DRY_RUN ? 'dry-run ' : ''}` +
        `gzipped=${gzipped} (${(gzBytes / 1048576).toFixed(1)}MB→gz) ` +
        `deleted_archives=${deleted} skipped_undrained=${skipped}\n`,
    );
  }
}

try {
  main();
} catch (e) {
  process.stderr.write(`[scribe-retention] error: ${e?.message || e}\n`);
}
process.exit(0);
