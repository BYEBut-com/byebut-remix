#!/usr/bin/env node
/**
 * BICC cache maintenance — prunes stale files from BICC cache directories.
 *
 * Runs on pre-commit / pre-push via lefthook. Age-based only: deletes files
 * whose mtime is older than --days (default 30). Lock files are never
 * touched so a running bicc-http-service keeps its locks valid.
 *
 * Usage:
 *   node scripts/bicc-prune.cjs [--days 30] [--dry-run] [--strict]
 *
 * Exit code is always 0 unless --strict is passed and pruning fails,
 * so hooks never block a commit because of cache maintenance.
 */

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run') || args.includes('-n');
const strict = args.includes('--strict');
const daysIdx = args.indexOf('--days');
const maxAgeDays = daysIdx !== -1 ? Number(args[daysIdx + 1]) : 30;
const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;

const cacheDirs = [
  '.bicc_http_cache',
  '.bicc_cache',
  '.bicc-cache',
  path.join('rust-shared-modules', '.bicc_cache'),
];
if (process.env.BICC_CACHE_DIR) {
  cacheDirs.push(process.env.BICC_CACHE_DIR);
}

async function pruneDir(dir) {
  const stats = { files: 0, bytes: 0, dirs: [] };
  const cutoff = Date.now() - maxAgeMs;

  async function walk(current) {
    let entries;
    try {
      entries = await fsp.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (entry.name.endsWith('.lock')) continue;
      try {
        const fileStat = await fsp.stat(full);
        if (fileStat.mtimeMs >= cutoff) continue;
        if (dryRun) {
          stats.files += 1;
          stats.bytes += fileStat.size;
        } else {
          await fsp.rm(full, { force: true });
          stats.files += 1;
          stats.bytes += fileStat.size;
        }
      } catch {
        // File may have been removed concurrently; ignore.
      }
    }
    stats.dirs.push(current);
  }

  await walk(dir);

  // Remove directories left empty by the prune, deepest first.
  if (!dryRun) {
    for (const dirPath of stats.dirs.sort((a, b) => b.length - a.length)) {
      if (path.resolve(dirPath) === path.resolve(dir)) continue;
      try {
        await fsp.rmdir(dirPath);
      } catch {
        // Directory not empty or already gone.
      }
    }
  }
  return stats;
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

async function main() {
  if (!Number.isFinite(maxAgeDays) || maxAgeDays <= 0) {
    console.error('bicc-prune: --days debe ser un número positivo.');
    process.exitCode = strict ? 1 : 0;
    return;
  }

  let totalFiles = 0;
  let totalBytes = 0;
  for (const rel of cacheDirs) {
    const dir = path.isAbsolute(rel) ? rel : path.join(root, rel);
    if (!fs.existsSync(dir)) continue;
    const stats = await pruneDir(dir);
    totalFiles += stats.files;
    totalBytes += stats.bytes;
    if (stats.files > 0) {
      console.log(
        `bicc-prune: ${dryRun ? 'podaría' : 'purgó'} ${stats.files} archivo(s) ` +
          `(${formatBytes(stats.bytes)}) en ${path.relative(root, dir) || dir}`
      );
    }
  }

  if (totalFiles === 0) {
    console.log(`bicc-prune: nada que purgar (retención ${maxAgeDays} días).`);
  } else {
    console.log(
      `bicc-prune: ${dryRun ? 'se liberarían' : 'liberados'} ${formatBytes(totalBytes)} en total.`
    );
  }
}

main().catch((error) => {
  console.error(`bicc-prune: ${error.message}`);
  process.exitCode = strict ? 1 : 0;
});
