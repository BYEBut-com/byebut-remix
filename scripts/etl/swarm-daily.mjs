#!/usr/bin/env node
/**
 * ETL swarm-daily — carga incremental de JSONL del swarm a Postgres local.
 *
 * Extract: .agents/data/*.jsonl + .nervio/events.jsonl (offset por archivo)
 * Transform: parseo JSONL, dedupe por event_key (PK), sin limpieza pesada
 * Load:     schema analytics (staging crudo + rollups diarios Montevideo)
 *
 * Uso:
 *   node scripts/etl/swarm-daily.mjs          # incremental (offsets)
 *   node scripts/etl/swarm-daily.mjs --full   # re-procesa todo (dedupe por PK)
 *
 * Cron pm2: byebut-etl-swarm (ecosystem.config.cjs, diario 06:45).
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FULL = process.argv.includes('--full');
const BATCH = 1000;
const LOCAL_TZ = 'America/Montevideo';

// ── Env / DB ────────────────────────────────────────────────────────────────
dotenv.config({ path: path.join(ROOT, '.env') });
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('[etl] DATABASE_URL no configurada en .env');
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: DATABASE_URL, ssl: false, max: 2 });

// ── Fuentes ─────────────────────────────────────────────────────────────────
const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex');
const intOrNull = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : null);
const strOrNull = (v, max = 500) => {
  if (v == null) return null;
  const s = String(v);
  return s.length > max ? s.slice(0, max) : s;
};
const validTs = (v) => {
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
const localDay = (iso) =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: LOCAL_TZ }); // YYYY-MM-DD

const SOURCES = [
  {
    file: '.agents/data/agent_audit.jsonl',
    table: 'analytics.agent_exec_events',
    cols: ['event_key', 'ts', 'agent', 'task_type', 'kind', 'success', 'attempts', 'retries', 'execution_time_ms', 'wall_ms', 'error', 'source'],
    map: (r, line) => ({
      event_key: 'audit:' + (r.chain_hash || sha1(line)),
      ts: validTs(r.ts),
      agent: strOrNull(r.agent, 120),
      task_type: strOrNull(r.task_type, 120) ?? '',
      kind: strOrNull(r.kind, 120),
      success: typeof r.success === 'boolean' ? r.success : null,
      attempts: intOrNull(r.attempts),
      retries: intOrNull(r.retries),
      execution_time_ms: intOrNull(r.execution_time_ms),
      wall_ms: intOrNull(r.wall_ms),
      error: strOrNull(r.error, 1000),
      source: 'agent_audit',
    }),
    rollup: {
      table: 'analytics.agent_exec_daily',
      deleteSql: `DELETE FROM analytics.agent_exec_daily WHERE day = ANY($1::date[])`,
      insertSql: `INSERT INTO analytics.agent_exec_daily
        (day, agent, task_type, runs, ok, failed, avg_ms, p50_ms, p95_ms, max_ms, last_ts, updated_at)
        SELECT (ts AT TIME ZONE '${LOCAL_TZ}')::date,
               COALESCE(agent,''), COALESCE(task_type,''),
               count(*),
               count(*) FILTER (WHERE success),
               count(*) FILTER (WHERE success IS NOT TRUE),
               avg(execution_time_ms),
               percentile_cont(0.5) WITHIN GROUP (ORDER BY execution_time_ms),
               percentile_cont(0.95) WITHIN GROUP (ORDER BY execution_time_ms),
               max(execution_time_ms),
               max(ts), now()
        FROM analytics.agent_exec_events
        WHERE (ts AT TIME ZONE '${LOCAL_TZ}')::date = ANY($1::date[])
        GROUP BY 1, 2, 3`,
    },
  },
  {
    file: '.agents/data/agent_fsm_traces.jsonl',
    table: 'analytics.agent_state_events',
    cols: ['event_key', 'ts', 'agent', 'machine', 'state', 'task_id', 'source'],
    map: (r, line) => ({
      event_key: 'fsm:' + sha1(line),
      ts: validTs(r.ts),
      agent: strOrNull(r.agent, 120),
      machine: strOrNull(r.machine, 120),
      state: strOrNull(r.state, 120),
      task_id: strOrNull(r.task_id, 120),
      source: 'agent_fsm_traces',
    }),
  },
  {
    file: '.agents/data/agent_dlq.jsonl',
    table: 'analytics.agent_dlq_events',
    cols: ['event_key', 'ts', 'agent', 'task_id', 'reason', 'error', 'poisoned', 'seq', 'source'],
    map: (r, line) => ({
      event_key: 'dlq:' + (r.key ? `${r.key}|${r.seq ?? ''}` : sha1(line)),
      ts: validTs(r.ts),
      agent: strOrNull(r.agent, 120),
      task_id: strOrNull(r.task_id, 120),
      reason: strOrNull(r.reason, 120),
      error: strOrNull(r.error, 1000),
      poisoned: typeof r.poisoned === 'boolean' ? r.poisoned : null,
      seq: intOrNull(r.seq),
      source: 'agent_dlq',
    }),
    rollup: {
      table: 'analytics.agent_dlq_daily',
      deleteSql: `DELETE FROM analytics.agent_dlq_daily WHERE day = ANY($1::date[])`,
      insertSql: `INSERT INTO analytics.agent_dlq_daily (day, agent, reason, events, updated_at)
        SELECT (ts AT TIME ZONE '${LOCAL_TZ}')::date,
               COALESCE(agent,''), COALESCE(reason,''), count(*), now()
        FROM analytics.agent_dlq_events
        WHERE (ts AT TIME ZONE '${LOCAL_TZ}')::date = ANY($1::date[])
        GROUP BY 1, 2, 3`,
    },
  },
  {
    file: '.nervio/events.jsonl',
    table: 'analytics.nervio_events',
    cols: ['event_key', 'ts', 'kind', 'actor', 'task', 'note', 'paths_count', 'source'],
    map: (r) => {
      const k = r.kind;
      const kindText =
        typeof k === 'string' ? k : strOrNull(k?.custom ?? k?.type ?? k?.kind ?? JSON.stringify(k ?? ''), 200);
      const actor =
        typeof r.from === 'string' ? r.from : strOrNull(r.from?.agent ?? r.from?.name, 120);
      return {
        event_key: 'nervio:' + (r.id || sha1(JSON.stringify(r))),
        ts: validTs(r.ts),
        kind: kindText,
        actor,
        task: strOrNull(r.task, 200),
        note: strOrNull(r.note, 500),
        paths_count: Array.isArray(r.paths) ? r.paths.length : null,
        source: 'nervio_events',
      };
    },
    rollup: {
      table: 'analytics.nervio_events_daily',
      deleteSql: `DELETE FROM analytics.nervio_events_daily WHERE day = ANY($1::date[])`,
      insertSql: `INSERT INTO analytics.nervio_events_daily (day, kind, actor, events, updated_at)
        SELECT (ts AT TIME ZONE '${LOCAL_TZ}')::date,
               COALESCE(kind,''), COALESCE(actor,''), count(*), now()
        FROM analytics.nervio_events
        WHERE (ts AT TIME ZONE '${LOCAL_TZ}')::date = ANY($1::date[])
        GROUP BY 1, 2, 3`,
    },
  },
];

// ── Lectura incremental ─────────────────────────────────────────────────────
async function readAppended(absPath, offset) {
  const fd = fs.openSync(absPath, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    if (size < offset) offset = 0; // archivo truncado/rotado → re-leer
    if (size === offset) return { buf: Buffer.alloc(0), offset };
    const len = size - offset;
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, offset);
    return { buf, offset: size };
  } finally {
    fs.closeSync(fd);
  }
}

// Devuelve { lines, consumedOffset } — consumedOffset queda al final de la
// última línea completa (\n). La cola parcial se reprocesa en la próxima corrida.
function splitCompleteLines(buf, baseOffset) {
  const text = buf.toString('utf8');
  const lastNl = text.lastIndexOf('\n');
  if (lastNl === -1) return { lines: [], consumed: baseOffset };
  const complete = text.slice(0, lastNl);
  const consumed = baseOffset + Buffer.byteLength(complete, 'utf8') + 1;
  return { lines: complete.split('\n'), consumed };
}

async function flushBatch(client, src, rows) {
  if (!rows.length) return 0;
  const colCount = src.cols.length;
  const tuples = [];
  const params = [];
  rows.forEach((row, i) => {
    const ph = [];
    for (let c = 0; c < colCount; c++) {
      params.push(row[src.cols[c]] ?? null);
      ph.push(`$${i * colCount + c + 1}`);
    }
    tuples.push(`(${ph.join(',')})`);
  });
  const sql = `INSERT INTO ${src.table} (${src.cols.join(',')}) VALUES ${tuples.join(',')} ON CONFLICT DO NOTHING`;
  const res = await client.query(sql, params);
  return res.rowCount ?? 0;
}

async function getOffset(client, relPath) {
  const { rows } = await client.query('SELECT byte_offset FROM analytics.etl_file_state WHERE file_path = $1', [relPath]);
  return rows.length ? Number(rows[0].byte_offset) : 0;
}

async function setOffset(client, relPath, offset, lines) {
  await client.query(
    `INSERT INTO analytics.etl_file_state (file_path, byte_offset, lines_processed, last_run_at, updated_at)
     VALUES ($1, $2, $3, now(), now())
     ON CONFLICT (file_path) DO UPDATE
       SET byte_offset = EXCLUDED.byte_offset,
           lines_processed = analytics.etl_file_state.lines_processed + EXCLUDED.lines_processed,
           last_run_at = now(), updated_at = now()`,
    [relPath, offset, lines],
  );
}

async function refreshRollup(client, src, days) {
  if (!src.rollup || !days.size) return;
  const dayArr = [...days].sort();
  await client.query('BEGIN');
  try {
    await client.query(src.rollup.deleteSql, [dayArr]);
    await client.query(src.rollup.insertSql, [dayArr]);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  }
}

// ── Main ────────────────────────────────────────────────────────────────────
async function main() {
  const t0 = Date.now();
  const client = await pool.connect();
  const stats = { files: 0, lines: 0, inserted: 0, skipped: 0, missing: [] };
  try {
    const schemaPath = path.join(ROOT, 'scripts', 'etl', 'schema.sql');
    await client.query(fs.readFileSync(schemaPath, 'utf8'));
    if (FULL) await client.query('DELETE FROM analytics.etl_file_state');

    for (const src of SOURCES) {
      const absPath = path.join(ROOT, src.file);
      if (!fs.existsSync(absPath)) {
        stats.missing.push(src.file);
        continue;
      }
      stats.files++;
      const offset = await getOffset(client, src.file);
      const { buf, offset: endOffset } = await readAppended(absPath, offset);
      const { lines, consumed } = splitCompleteLines(buf, offset);

      const pending = [];
      const days = new Set();
      let fileInserted = 0;
      let fileSkipped = 0;

      for (const line of lines) {
        stats.lines++;
        if (!line.trim()) continue;
        let row;
        try {
          row = src.map(JSON.parse(line), line);
        } catch {
          fileSkipped++;
          stats.skipped++;
          continue;
        }
        if (!row || !row.ts || !row.event_key) {
          fileSkipped++;
          stats.skipped++;
          continue;
        }
        days.add(localDay(row.ts));
        pending.push(row);
        if (pending.length >= BATCH) {
          fileInserted += await flushBatch(client, src, pending);
          pending.length = 0;
        }
      }
      if (pending.length) fileInserted += await flushBatch(client, src, pending);

      await setOffset(client, src.file, consumed, lines.length);
      await refreshRollup(client, src, days);
      stats.inserted += fileInserted;
      stats.skipped += fileSkipped;
      console.log(
        `[etl] ${src.file}: +${lines.length} líneas leídas, ${fileInserted} insertadas, ${fileSkipped} skipeadas (offset ${offset}→${consumed})`,
      );
    }

    const { rows: totals } = await client.query(`
      SELECT 'agent_exec_events' t, count(*)::int c FROM analytics.agent_exec_events
      UNION ALL SELECT 'agent_state_events', count(*)::int FROM analytics.agent_state_events
      UNION ALL SELECT 'agent_dlq_events', count(*)::int FROM analytics.agent_dlq_events
      UNION ALL SELECT 'nervio_events', count(*)::int FROM analytics.nervio_events`);
    console.log('[etl] totales:', totals.map((r) => `${r.t}=${r.c}`).join(' '));
    console.log(`[etl] done en ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } finally {
    client.release();
    await pool.end();
  }
  if (stats.missing.length) console.log('[etl] fuentes ausentes:', stats.missing.join(', '));
  process.exit(stats.missing.length && stats.files === 0 ? 1 : 0);
}

main().catch((e) => {
  console.error('[etl] ERROR:', e.message);
  process.exit(1);
});
