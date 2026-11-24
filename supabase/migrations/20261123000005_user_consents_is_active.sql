-- Fix: user_consents.is_active quedaba NULL en inserts del endpoint
-- /api/v1/consent/accept (la columna no tiene default). hasRemoteStorageConsent
-- filtra is_active=true → el consentimiento quedaba inactivo y
-- POST /api/v1/devices/register respondía CONSENT_REQUIRED para siempre.
--
-- 1) DEFAULT true para inserts futuros que no especifiquen el campo.
-- 2) Backfill: filas con is_active NULL y revoked_at NULL representan
--    consentimientos aceptados (revocados tienen revoked_at o is_active=false).

alter table public.user_consents
  alter column is_active set default true;

update public.user_consents
  set is_active = true
  where is_active is null
    and revoked_at is null;
