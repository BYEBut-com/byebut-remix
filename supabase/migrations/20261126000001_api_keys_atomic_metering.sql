-- api_keys: metering atómico para billing de la Carbon API.
--
-- Problema: validateApiKey (server/services/apiKeys.js) hacía
-- read-modify-write de request_count / requests_this_month desde Node.
-- Dos requests concurrentes con la misma key podían leer el mismo valor
-- y pisarse el incremento -> sub-conteo en un contador que alimenta
-- billing (USD 200/mes + overage USD 0.01/call).
--
-- Solución: RPC que ejecuta el UPDATE con expresiones sobre la fila
-- (request_count + 1), atómico a nivel de fila en Postgres. El caller
-- pasa p_reset_due/p_month_start porque el reset lazy mensual se decide
-- en JS comparando usage_reset_at con el mes UTC actual.
--
-- Semántica (idéntica a la versión JS):
--   reset_due = true  -> requests_this_month = 1 y usage_reset_at = p_month_start
--   reset_due = false -> requests_this_month += 1 y usage_reset_at intacto
--   request_count siempre += 1; last_used_at = now()

create or replace function public.increment_api_key_usage(
  p_key_id uuid,
  p_month_start timestamptz,
  p_reset_due boolean
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.api_keys
  set
    last_used_at = now(),
    request_count = request_count + 1,
    requests_this_month = case
      when p_reset_due then 1
      else requests_this_month + 1
    end,
    usage_reset_at = case
      when p_reset_due then p_month_start
      else usage_reset_at
    end
  where id = p_key_id;
$$;

-- Solo el backend (service_role) puede invocarla; nunca desde el cliente.
revoke all on function public.increment_api_key_usage(uuid, timestamptz, boolean) from public;
revoke all on function public.increment_api_key_usage(uuid, timestamptz, boolean) from anon;
revoke all on function public.increment_api_key_usage(uuid, timestamptz, boolean) from authenticated;
grant execute on function public.increment_api_key_usage(uuid, timestamptz, boolean) to service_role;
