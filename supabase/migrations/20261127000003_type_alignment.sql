-- Type alignment + reconciliación de duplicados (2026-11-27)
-- Dominio: residuales de schema/datos del audit P0 items 19-20 + P3.
--
-- CONTENIDO:
--   A) Duplicados CREATE TABLE — resolución documentada (NO se reescriben
--      migraciones viejas; gana la que corre primero por timestamp).
--   B) family_state: la versión "rich" de 20261122000001 NUNCA se aplicó
--      porque 20261120000002_schema_drift_core.sql (misma tabla, IF NOT EXISTS)
--      corre antes → columnas de simulatorService (id, synchrony_history,
--      curfew_*, avatar_preset, school_*) faltaban. Se reconcilian con
--      ADD COLUMN IF NOT EXISTS (idempotente, sin tocar datos).
--   C) TEXT → uuid guardado en tablas de 20261123000008_batch2 para columnas
--      que referencian usuarios/organizaciones (tablas hermanas usan uuid).
--      Solo convierte si el 100% de los valores no-nulos matchea el formato
--      uuid; si hay datos sucios se salta con NOTICE (requiere data fix manual).
--   D) mfa_settings: batch2 creó totp_enabled/sms_enabled como text y
--      backup_codes como text, pero el único writer (services/mfaService.ts)
--      escribe boolean/array → conversión guardada a boolean/jsonb.

-- ============================================================================
-- A) DUPLICADOS CREATE TABLE — QUÉ VERSIÓN GANA (orden por timestamp)
-- ============================================================================
--
-- carbon_metrics:
--   GANA 20261123000008 (batch2) como CREATE base — tiene user_id/avoided_kg/
--   calculation_method/etc. 20261123000009 solo hace ALTERs aditivos
--   (device_id, session_duration_seconds...) y convierte avoided_tons/
--   equivalent_car_km/equivalent_trees a numeric. Su CREATE "base mínima"
--   es dead code (IF NOT EXISTS). user_id TEXT→uuid se alinea en sección C.
--
-- usage_logs:
--   GANA 20261123000008 (batch2): solo id + duration_minutes.
--   20261123000009 agrega device_id text + user_id uuid (calculateCarbonSavings).
--   El CREATE mínimo de 09 es dead code. Esquema final = batch2 + ALTERs de 09.
--
-- carbon_nfts:
--   GANA 20261122000001 (audit batch1): token_id UNIQUE NOT NULL, owner_id,
--   name, rarity, certification_level, co2_kg, yields, is_retired...
--   20261123000009 corre DESPUÉS → su CREATE mínimo es dead code; sus ALTERs
--   (co2_credits_kg, co2_offset_kg, retirement_reason, expires_at) sí aplican.
--
-- factcheck_bot_usage / factcheck_bot_events:
--   GANA 20261123000003_factcheck_bot.sql (corre antes que batch2):
--   PK compuesta (channel, sender_hash, day), checks_used integer,
--   events con kind/verdict bigint identity — el schema REAL que usa
--   server/services/factcheckBot. Los CREATE de batch2 (uuid id, checks_used
--   text, sin channel/day/kind) son dead code — NUNCA deben ganar.
--
-- family_state:
--   GANA 20261120000002_schema_drift_core.sql (corre antes que batch1):
--   user_id PK + family_xp + kid_coins + updated_at. La versión rich de
--   20261122000001 quedó como dead code → reconciliada en sección B.
--
-- Regla para futuras migraciones: NUNCA duplicar CREATE TABLE de estas
-- tablas; usar ALTER TABLE ... ADD COLUMN IF NOT EXISTS.

-- ============================================================================
-- B) family_state — columnas que batch1 definía pero drift_core ganó
-- ============================================================================
-- Tipos copiados 1:1 de 20261122000001_missing_tables_runtime_audit.sql.
-- IF EXISTS sobre la tabla: en un deploy donde family_state ya existiera con
-- el schema rich, los ADD COLUMN IF NOT EXISTS son no-op.

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'family_state'
  ) then
    alter table public.family_state
      add column if not exists id uuid default gen_random_uuid(),
      add column if not exists synchrony_history jsonb,
      add column if not exists weight_pactar numeric,
      add column if not exists weight_habits numeric,
      add column if not exists weight_school numeric,
      add column if not exists weight_sleep numeric,
      add column if not exists curfew_active boolean not null default false,
      add column if not exists curfew_start text,
      add column if not exists curfew_end text,
      add column if not exists curfew_nudge_message text,
      add column if not exists avatar_preset text,
      add column if not exists school_teacher_certified boolean not null default false,
      add column if not exists teacher_approval_pending boolean not null default false,
      add column if not exists focus_completed_count integer not null default 0,
      add column if not exists school_tokens integer not null default 0,
      add column if not exists created_at timestamptz not null default now();
    raise notice 'type_alignment: family_state reconciliada con columnas de 20261122000001';
  else
    raise notice 'type_alignment: family_state no existe, nada que reconciliar';
  end if;
end $$;

-- ============================================================================
-- C) TEXT → UUID guardado (tablas de batch2, columnas user/org reference)
-- ============================================================================
-- Convierte solo si TODOS los valores no-nulos (trim) matchean uuid o son
-- vacíos (→ NULL). Si hay suciedad → NOTICE + skip (documentar para data fix).
-- No se agregan FKs: alineación de tipo solamente, consistente con batch2.
--
-- EXCLUIDAS a propósito (se documentan, no se tocan):
--   smart_tv_commands.smart_tv_id / smart_tv_sessions.smart_tv_id:
--     referencian devices_unified.device_id que es TEXT (no uuid).
--   tampering_events.device_id (TEXT FK a device_id texto), .user (username),
--   .organization_id → se incluye abajo (uuid de organizations).
--   subscription_id / payment_id / plan_id / sequence_id / campaign_id /
--   experiment_id / assignment_id / variant_id / customer_id / card_token_id /
--   email_id / offchain_tx_id / smart_tv_id: no son referencias a auth.users
--   verificables — TEXT es lo correcto o ambiguo.

do $mig$
declare
  tgt record;
  dirty bigint;
  uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  for tgt in
    select v.tbl, v.col
    from (values
      ('carbon_metrics', 'user_id'),
      ('cancellation_log', 'user_id'),
      ('card_update_history', 'user_id'),
      ('churn_risk_profiles', 'user_id'),
      ('data_exports', 'user_id'),
      ('device_updates', 'parent_user_id'),
      ('device_updates', 'child_profile_id'),
      ('document_access_log', 'user_id'),
      ('dunning_states', 'user_id'),
      ('enterprise_nft_assignments', 'org_id'),
      ('experiment_assignments', 'user_id'),
      ('identification_types_cache', 'user_id'),
      ('layer2_bridge_receipts', 'user_id'),
      ('mfa_settings', 'user_id'),
      ('parental_consent', 'user_id'),
      ('parental_consent_audit', 'user_id'),
      ('refund_log', 'user_id'),
      ('retention_campaign_events', 'user_id'),
      ('subscription_changes', 'user_id'),
      ('tampering_events', 'organization_id'),
      ('upsell_interactions', 'user_id')
    ) as v(tbl, col)
  loop
    -- Solo si la columna existe y sigue siendo text (idempotente).
    if exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public'
        and c.table_name = tgt.tbl
        and c.column_name = tgt.col
        and c.data_type = 'text'
    ) then
      execute format(
        'select count(*) from public.%I where %I is not null and btrim(%I) <> %L and btrim(%I) !~ %L',
        tgt.tbl, tgt.col, tgt.col, '', tgt.col, uuid_re
      ) into dirty;

      if dirty = 0 then
        execute format(
          'alter table public.%I alter column %I type uuid using nullif(btrim(%I), %L)::uuid',
          tgt.tbl, tgt.col, tgt.col, ''
        );
        raise notice 'type_alignment: %.% text -> uuid (datos limpios)', tgt.tbl, tgt.col;
      else
        raise notice 'type_alignment: SKIP %.% — % valores no-uuid (requiere data fix manual)',
          tgt.tbl, tgt.col, dirty;
      end if;
    end if;
  end loop;
end
$mig$;

-- ============================================================================
-- D) mfa_settings — tipos que no matchean al único writer (mfaService.ts)
-- ============================================================================
-- batch2 creó: totp_enabled text, sms_enabled text, backup_codes text.
-- mfaService escribe totp_enabled/sms_enabled boolean y backup_codes array.
-- Conversión guardada: solo si los valores existentes son casteables.

do $mig$
declare
  tgt record;
  dirty bigint;
begin
  for tgt in
    select * from (values
      ('totp_enabled'),
      ('sms_enabled')
    ) as v(col)
  loop
    if exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public'
        and c.table_name = 'mfa_settings'
        and c.column_name = tgt.col
        and c.data_type = 'text'
    ) then
      execute format(
        'select count(*) from public.mfa_settings where %I is not null and btrim(%I) <> %L and lower(btrim(%I)) not in (%L,%L,%L,%L,%L,%L,%L,%L)',
        tgt.col, tgt.col, '', tgt.col,
        'true', 't', '1', 'yes', 'false', 'f', '0', 'no'
      ) into dirty;

      if dirty = 0 then
        execute format(
          'alter table public.mfa_settings alter column %I type boolean using nullif(btrim(%I), %L)::boolean',
          tgt.col, tgt.col, ''
        );
        raise notice 'type_alignment: mfa_settings.% text -> boolean', tgt.col;
      else
        raise notice 'type_alignment: SKIP mfa_settings.% — % valores no-boolean', tgt.col, dirty;
      end if;
    end if;
  end loop;

  -- backup_codes: text -> jsonb solo si todo lo no-nulo es un array JSON.
  if exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public'
      and c.table_name = 'mfa_settings'
      and c.column_name = 'backup_codes'
      and c.data_type = 'text'
  ) then
    execute $q$
      select count(*) from public.mfa_settings
      where backup_codes is not null
        and btrim(backup_codes) <> ''
        and btrim(backup_codes) !~ '^\['
    $q$ into dirty;

    if dirty = 0 then
      alter table public.mfa_settings
        alter column backup_codes type jsonb
        using nullif(btrim(backup_codes), '')::jsonb;
      raise notice 'type_alignment: mfa_settings.backup_codes text -> jsonb';
    else
      raise notice 'type_alignment: SKIP mfa_settings.backup_codes — % valores no-JSON-array', dirty;
    end if;
  end if;
end
$mig$;
