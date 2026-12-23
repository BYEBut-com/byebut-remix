-- ETL swarm analytics — schema analytics en Postgres local (DATABASE_URL).
-- Idempotente: seguro correr en cada ejecución del ETL.
-- Grano diario en America/Montevideo (UTC-3) via rollups.

CREATE SCHEMA IF NOT EXISTS analytics;

-- Watermark de lectura incremental por archivo JSONL (byte offset).
CREATE TABLE IF NOT EXISTS analytics.etl_file_state (
  file_path       text PRIMARY KEY,
  byte_offset     bigint NOT NULL DEFAULT 0,
  lines_processed bigint NOT NULL DEFAULT 0,
  last_run_at     timestamptz,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Eventos crudos (staging) — una fila por línea JSONL procesada.
CREATE TABLE IF NOT EXISTS analytics.agent_exec_events (
  event_key          text PRIMARY KEY,
  ts                 timestamptz NOT NULL,
  agent              text,
  task_type          text,
  kind               text,
  success            boolean,
  attempts           int,
  retries            int,
  execution_time_ms  int,
  wall_ms            int,
  error              text,
  source             text NOT NULL,
  ingested_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_exec_events_ts_idx ON analytics.agent_exec_events (ts);
CREATE INDEX IF NOT EXISTS agent_exec_events_agent_idx ON analytics.agent_exec_events (agent);

CREATE TABLE IF NOT EXISTS analytics.agent_state_events (
  event_key   text PRIMARY KEY,
  ts          timestamptz NOT NULL,
  agent       text,
  machine     text,
  state       text,
  task_id     text,
  source      text NOT NULL,
  ingested_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_state_events_ts_idx ON analytics.agent_state_events (ts);

CREATE TABLE IF NOT EXISTS analytics.agent_dlq_events (
  event_key   text PRIMARY KEY,
  ts          timestamptz NOT NULL,
  agent       text,
  task_id     text,
  reason      text,
  error       text,
  poisoned    boolean,
  seq         int,
  source      text NOT NULL,
  ingested_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_dlq_events_ts_idx ON analytics.agent_dlq_events (ts);

CREATE TABLE IF NOT EXISTS analytics.nervio_events (
  event_key    text PRIMARY KEY,
  ts           timestamptz NOT NULL,
  kind         text,
  actor        text,
  task         text,
  note         text,
  paths_count  int,
  source       text NOT NULL,
  ingested_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nervio_events_ts_idx ON analytics.nervio_events (ts);

-- Rollups diarios (grano día local Montevideo).
CREATE TABLE IF NOT EXISTS analytics.agent_exec_daily (
  day         date NOT NULL,
  agent       text NOT NULL,
  task_type   text NOT NULL DEFAULT '',
  runs        int NOT NULL,
  ok          int NOT NULL,
  failed      int NOT NULL,
  avg_ms      numeric,
  p50_ms      numeric,
  p95_ms      numeric,
  max_ms      int,
  last_ts     timestamptz,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, agent, task_type)
);

CREATE TABLE IF NOT EXISTS analytics.agent_dlq_daily (
  day      date NOT NULL,
  agent    text NOT NULL DEFAULT '',
  reason   text NOT NULL DEFAULT '',
  events   int NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, agent, reason)
);

CREATE TABLE IF NOT EXISTS analytics.nervio_events_daily (
  day      date NOT NULL,
  kind     text NOT NULL DEFAULT '',
  actor    text NOT NULL DEFAULT '',
  events   int NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, kind, actor)
);
