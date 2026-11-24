-- Dedup keys para telemetría de carbono.
--
-- Problema: la misma reducción física podía contarse dos veces si un
-- dispositivo reportaba el mismo evento por /api/carbon/log (carbon_logs)
-- y por /api/co2/telemetry (carbon_metrics), o si reintentaba un POST.
--
-- Solución: columna opcional `dedup_key` (la genera el cliente/device-agent
-- por evento) + índice único parcial. El servidor responde 200 con
-- `deduplicated:true` y el registro original cuando hay conflicto 23505.
-- Filas sin dedup_key no se ven afectadas (índice parcial).

alter table public.carbon_logs
  add column if not exists dedup_key text;

alter table public.carbon_metrics
  add column if not exists dedup_key text;

create unique index if not exists carbon_logs_dedup_key_uk
  on public.carbon_logs(dedup_key)
  where dedup_key is not null;

create unique index if not exists carbon_metrics_dedup_key_uk
  on public.carbon_metrics(dedup_key)
  where dedup_key is not null;
