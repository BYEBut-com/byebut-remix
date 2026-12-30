-- Drift fix (2026-12-30): public.audit_log existía con un schema legacy de
-- admin-audit (id bigint, action/old_value/new_value/context, user_id y
-- device_id NOT NULL) creado antes del corpus de migraciones. El
-- CREATE TABLE IF NOT EXISTS de 20261124000000_ghost_tables_restore nunca
-- agregó las columnas del schema canónico de seguridad, así que TODO insert
-- fallaba en schema cache ("Could not find the 'event_timestamp' column")
-- y los eventos de auditoria se perdian en silencio.
--
-- La tabla está vacía (0 rows) y ningún reader usa las columnas legacy;
-- se reconcilia al schema que escriben/leen auditLogger.ts, consent.ts,
-- webhookSecurity.ts, ed25519Verification.ts, dataExportService.ts,
-- complianceMetrics.ts y me.ts. Se conservan las columnas legacy por
-- compatibilidad (action la usan writers de webhooks/ed25519).

alter table public.audit_log
  add column if not exists event_type varchar(100),
  add column if not exists event_timestamp timestamptz not null default now(),
  add column if not exists ip_address inet,
  add column if not exists user_agent text,
  add column if not exists success boolean,
  add column if not exists failure_reason text,
  add column if not exists actor_type text,
  add column if not exists actor_id text,
  add column if not exists resource_type text,
  add column if not exists resource_id text;

-- Las columnas legacy quedaron NOT NULL pero los writers canonicos no las
-- completan (p.ej. unauthorized_access lleva user_id null).
alter table public.audit_log
  alter column action drop not null,
  alter column user_id drop not null,
  alter column device_id drop not null;

-- Backfill por las dudas (hoy 0 rows): created_at -> event_timestamp.
update public.audit_log
  set event_timestamp = created_at
  where event_timestamp is null and created_at is not null;

-- Refrescar el schema cache de PostgREST para que vea las columnas nuevas.
notify pgrst, 'reload schema';
