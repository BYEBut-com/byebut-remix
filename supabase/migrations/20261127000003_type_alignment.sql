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
--
-- VALIDACIÓN 2026-11-28 (contra disco, sin tocar prod):
--   * Re-verificado 2026-11-29 contra reports/prod-schema-2026-11-28.json
--     (schema REAL de prod): las 21 columnas de la sección C existen como
--     'text' en prod y ninguna tiene CHECK constraint dependiente → la
--     conversión guardada aplica o skipea con NOTICE según suciedad de
--     datos. mfa_settings.{totp_enabled,sms_enabled,backup_codes} también
--     son 'text' en prod → sección D aplica. family_state en prod solo
--     tiene user_id/family_xp/kid_coins/updated_at → sección B agrega el
--     resto (todo ADD COLUMN IF NOT EXISTS, seguro).
--   * Las 21 columnas de la sección C existen como text en batch2
--     (20261123000008) y NINGUNA migración posterior las retipa
--     (solo carbon_metrics recibió ALTERs ajenos: device_id/scope/dedup_key/
--     avoided_tons→numeric en 09/10/12). Writers verificados escriben uuids
--     de auth.users/organizations/child_profiles (co2.ts, carbonOrgReport.ts,
--     dunningService, retentionService, upsellService, abTestingService,
--     parentalConsent, dataExportService, layer2Wallet, tampering.ts).
--   * Sección B corregida: la def rich tiene las columnas NUEVAS nullable
--     (updateFamilyState hace spread de Partial → NULL explícito no debe
--     romper); antes estaban NOT NULL. `id` queda con UNIQUE INDEX
--     (family_state_id_uidx) porque user_id ya es PK en drift_core.
--   * Sección D confirmada: mfaService.ts:116-122 upsert con backup_codes
--     array + totp_enabled boolean; :283/:363 sms_enabled boolean.
--   * Queries de verificación post-migración al final del archivo (V1-V6).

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
-- NOTA de fidelidad (corrección 2026-11-28): en la def rich las columnas
-- curfew_*/avatar_preset/school_*/focus_completed_count/school_tokens son
-- NULLABLES con default — updateFamilyState (simulatorService.ts:831) hace
-- spread de Partial<FamilyState> y un NULL explícito del cliente no debe
-- romper el UPDATE. Se respeta nullable (= rich), solo created_at es NOT NULL.
-- `id` no puede ser PK (user_id ya lo es en drift_core) → UNIQUE INDEX.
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
      add column if not exists curfew_active boolean default false,
      add column if not exists curfew_start text,
      add column if not exists curfew_end text,
      add column if not exists curfew_nudge_message text,
      add column if not exists avatar_preset text,
      add column if not exists school_teacher_certified boolean default false,
      add column if not exists teacher_approval_pending boolean default false,
      add column if not exists focus_completed_count integer default 0,
      add column if not exists school_tokens integer default 0,
      add column if not exists created_at timestamptz not null default now();
    -- Paridad con rich (id era PK ahí): unique index, sin tocar el PK user_id.
    execute 'create unique index if not exists family_state_id_uidx on public.family_state (id)';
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

-- ============================================================================
-- VERIFICACIÓN POST-MIGRACIÓN (2026-11-28 — queries de chequeo, no DDL)
-- Correr a mano después de aplicar. Todo debe devolver lo indicado.
-- ============================================================================

-- V1) family_state: las 16 columnas reconciliadas existen y types correctos.
--     Esperado: 17 filas (16 cols + user_id PK preexistente). created_at
--     NOT NULL; el resto nullable con default (paridad con def rich).
-- select column_name, data_type, is_nullable, column_default
-- from information_schema.columns
-- where table_schema='public' and table_name='family_state'
--   and column_name in ('id','synchrony_history','weight_pactar','weight_habits',
--     'weight_school','weight_sleep','curfew_active','curfew_start','curfew_end',
--     'curfew_nudge_message','avatar_preset','school_teacher_certified',
--     'teacher_approval_pending','focus_completed_count','school_tokens','created_at')
-- order by column_name;
-- select indexname from pg_indexes
-- where schemaname='public' and tablename='family_state' and indexname='family_state_id_uidx';

-- V2) Columnas TEXT->uuid: ninguna debe quedar como 'text' entre las 21
--     (las que tenían datos sucios quedan text a propósito — verificar que
--     los NOTICE de SKIP del apply fueron los esperados).
-- select table_name, column_name, data_type
-- from information_schema.columns
-- where table_schema='public' and data_type='text' and (
--   (table_name='carbon_metrics' and column_name='user_id') or
--   (table_name='cancellation_log' and column_name='user_id') or
--   (table_name='card_update_history' and column_name='user_id') or
--   (table_name='churn_risk_profiles' and column_name='user_id') or
--   (table_name='data_exports' and column_name='user_id') or
--   (table_name='device_updates' and column_name in ('parent_user_id','child_profile_id')) or
--   (table_name='document_access_log' and column_name='user_id') or
--   (table_name='dunning_states' and column_name='user_id') or
--   (table_name='enterprise_nft_assignments' and column_name='org_id') or
--   (table_name='experiment_assignments' and column_name='user_id') or
--   (table_name='identification_types_cache' and column_name='user_id') or
--   (table_name='layer2_bridge_receipts' and column_name='user_id') or
--   (table_name='mfa_settings' and column_name='user_id') or
--   (table_name='parental_consent' and column_name='user_id') or
--   (table_name='parental_consent_audit' and column_name='user_id') or
--   (table_name='refund_log' and column_name='user_id') or
--   (table_name='retention_campaign_events' and column_name='user_id') or
--   (table_name='subscription_changes' and column_name='user_id') or
--   (table_name='tampering_events' and column_name='organization_id') or
--   (table_name='upsell_interactions' and column_name='user_id')
-- );
-- Esperado: 0 filas (o solo las que el NOTICE marcó como dirty → data fix).

-- V3) mfa_settings: totp_enabled/sms_enabled boolean, backup_codes jsonb,
--     user_id uuid. Esperado: 3 filas, types boolean/jsonb/uuid.
-- select column_name, data_type from information_schema.columns
-- where table_schema='public' and table_name='mfa_settings'
--   and column_name in ('user_id','totp_enabled','sms_enabled','backup_codes')
-- order by column_name;

-- V4) Sanity de conversión uuid: ningún valor no-uuid quedó en columnas
--     convertidas (si la columna sigue text por SKIP, esto no aplica).
-- select 'carbon_metrics.user_id' ref, count(*) from public.carbon_metrics
--   where user_id is not null and user_id::text !~
--     '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
-- union all select 'tampering_events.organization_id', count(*)
--   from public.tampering_events
--   where organization_id is not null and organization_id::text !~
--     '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
-- Esperado: 0 en ambas (columnas uuid no castean ::text directo en todas las
-- versiones — si falla el cast, la columna ya es uuid y el check es moot).

-- V5) mfa_settings.backup_codes: todo valor jsonb es array (o null).
-- select count(*) from public.mfa_settings
-- where backup_codes is not null and jsonb_typeof(backup_codes) <> 'array';
-- Esperado: 0.

-- V6) Smoke funcional de las columnas family_state que escribe el código:
-- select user_id, family_xp, kid_coins, synchrony_history, curfew_active,
--        avatar_preset, school_tokens, created_at
-- from public.family_state limit 3;
