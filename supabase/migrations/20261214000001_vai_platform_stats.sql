-- VAI platform aggregates (2026-12-14)
-- PostgREST no soporta SUM/GROUP BY — el motor VAI (rust-prediction-sidecar)
-- necesita totales de carbon_logs para el Value Anchor Index.
-- Función SECURITY DEFINER invocable solo por service_role vía RPC.

create or replace function public.vai_co2_totals()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'total_grams_all_time', coalesce(sum(co2_grams), 0),
    'total_grams_30d', coalesce(sum(co2_grams) filter (
      where created_at >= now() - interval '30 days'), 0),
    'total_grams_7d', coalesce(sum(co2_grams) filter (
      where created_at >= now() - interval '7 days'), 0),
    'log_count', count(*),
    'active_devices', count(distinct device_id),
    'last_log_at', max(created_at)
  )
  from public.carbon_logs;
$$;

revoke all on function public.vai_co2_totals() from public, anon, authenticated;
grant execute on function public.vai_co2_totals() to service_role;
