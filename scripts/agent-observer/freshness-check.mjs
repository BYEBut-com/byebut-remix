/**
 * Fase 3 del Loop Universal de Frescura: verifica los consumidores clave
 * definidos en freshness_loop_spec.md usando scripts/lib/read-fresh.mjs.
 *
 * Uso: node scripts/agent-observer/freshness-check.mjs
 */

import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readFreshJson } from '../lib/read-fresh.mjs';

const DATA_DIR = '.agents/data';

function latestFile(dir, prefix, suffix) {
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && f.endsWith(suffix))
    .sort();
  return files.length ? join(dir, files[files.length - 1]) : null;
}

const checks = [];

// 1. compass/state-latest.json (TTL 24h) y compass/mode.json (TTL 14d = 336h)
checks.push({
  name: 'compass/state-latest',
  ...readFreshJson(join(DATA_DIR, 'compass', 'state-latest.json'), { ttlHours: 24 }),
});
const modeRes = readFreshJson(join(DATA_DIR, 'compass', 'mode.json'), { ttlHours: 336 });
checks.push({
  name: 'compass/mode',
  ...modeRes,
  note: modeRes.data?.mode === 'observe' && modeRes.status === 'stale'
    ? 'sigue en mode=observe hace más de 14 días'
    : undefined,
});

// 2. curriculum/state.json (TTL 24h + degraded detection)
checks.push({
  name: 'curriculum/state',
  ...readFreshJson(join(DATA_DIR, 'curriculum', 'state.json'), { ttlHours: 24 }),
});

// 3. docs-coherence/freshness-scan-*.json (TTL 7d = 168h)
const scanPath = latestFile(join(DATA_DIR, 'docs-coherence'), 'freshness-scan-', '.json');
checks.push(
  scanPath
    ? { name: 'docs-coherence/freshness-scan', path: scanPath, ...readFreshJson(scanPath, { ttlHours: 168 }) }
    : { name: 'docs-coherence/freshness-scan', status: 'missing', updatedAt: null, ageHours: null, reason: 'no freshness-scan found' },
);

// 4. gateway/soak-fp-allowlist.json (TTL 30d = 720h)
checks.push({
  name: 'gateway/soak-fp-allowlist',
  ...readFreshJson(join(DATA_DIR, 'gateway', 'soak-fp-allowlist.json'), { ttlHours: 720 }),
});

// 5. Delta mtime entre canonical_fts.sqlite y rag_embeddings.sqlite
const ftsPath = join(DATA_DIR, 'canonical_fts.sqlite');
const embPath = join(DATA_DIR, 'rag_embeddings.sqlite');
if (existsSync(ftsPath) && existsSync(embPath)) {
  const ftsMs = statSync(ftsPath).mtimeMs;
  const embMs = statSync(embPath).mtimeMs;
  const lagHours = Number(((ftsMs - embMs) / 3_600_000).toFixed(2));
  checks.push({
    name: 'rag/embeddings-vs-fts',
    status: lagHours > 72 ? 'stale' : 'fresh',
    updatedAt: new Date(embMs).toISOString(),
    ageHours: lagHours,
    reason: lagHours > 72 ? `rag_embeddings.sqlite atrasado ${lagHours}h respecto a canonical_fts.sqlite` : null,
  });
}

const summary = checks.map((c) => ({
  name: c.name,
  status: c.status,
  ageHours: c.ageHours,
  reason: c.reason ?? null,
  ...(c.note ? { note: c.note } : {}),
}));

const hasIssue = summary.some((c) => c.status !== 'fresh');
console.log(JSON.stringify({ checked_at: new Date().toISOString(), ok: !hasIssue, checks: summary }, null, 2));
process.exit(hasIssue ? 1 : 0);
