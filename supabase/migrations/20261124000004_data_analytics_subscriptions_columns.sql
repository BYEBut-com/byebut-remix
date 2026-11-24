-- data_analytics_subscriptions: columnas que el código (dataAnalyticsService)
-- ya esperaba pero la tabla remota no tenía → todo create/parse fallaba.
-- Aplicada manualmente remoto 2026-11-24 (local dev DB no tiene la tabla).
alter table public.data_analytics_subscriptions
  add column if not exists notes text,
  add column if not exists auto_renew boolean not null default true;
