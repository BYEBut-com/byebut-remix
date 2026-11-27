-- api_keys: check-and-increment atómico para la quota mensual de la Carbon API.
--
-- Problema: validateApiKey (server/services/apiKeys.js) leía la fila, chequeaba
-- la quota en JS y después incrementaba con fire-and-forget. Dos requests
-- concurrentes con la misma key podían leer requests_this_month = limit-1,
-- pasar ambos el check y dejar la cuota en limit+1 (overage no acotado al
-- hard-cap). Para un producto B2B con billing (USD 200/mes + overage) el
-- chequeo y el consumo tienen que ser una sola operación atómica.
--
-- Solución: RPC consume_api_key_request que hace todo en una transacción:
--   1. SELECT ... FOR UPDATE sobre la key (serializa consumers de la misma
--      fila; keys distintas no se bloquean entre sí).
--   2. Chequea is_active / expires_at / quota mensual efectiva (con reset
--      lazy: usage_reset_at < p_month_start => contador vigente = 0).
--   3. Si pasa, incrementa request_count y requests_this_month en la misma
--      sentencia y devuelve la fila + la organización en jsonb.
--
-- Respuestas (campo status):
--   'ok'             -> key válida, quota consumida, {key, organization}
--   'invalid'        -> key inexistente o inactiva
--   'expired'        -> key vencida ({key})
--   'quota_exceeded' -> quota mensual agotada ({key, requests_this_month,
--                       monthly_request_limit, usage_resets_at})
--
-- El caller JS (apiKeys.js) usa esta RPC como fast path y cae al path
-- legacy (select + check + increment_api_key_usage) si la función todavía
-- no está deployada — mismo patrón de fallback que el metering atómico.

create or replace function public.consume_api_key_request(
  p_key_hash text,
  p_month_start timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key public.api_keys%rowtype;
  v_org jsonb;
  v_reset_due boolean;
  v_requests integer;
begin
  -- FOR UPDATE: el lock de fila se mantiene hasta el commit de la
  -- transacción RPC, así check-quota + incremento son atómicos por key.
  select * into v_key
  from public.api_keys
  where key_hash = p_key_hash
    and is_active = true
  order by created_at desc
  limit 1
  for update;

  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;

  if v_key.expires_at is not null and v_key.expires_at < now() then
    return jsonb_build_object('status', 'expired', 'key', to_jsonb(v_key));
  end if;

  -- Reset lazy mensual (idéntico al path JS): si el ciclo vigente arrancó
  -- antes del mes UTC actual, el contador efectivo es 0 y se re-ancla.
  v_reset_due := v_key.usage_reset_at is null or v_key.usage_reset_at < p_month_start;
  v_requests := case
    when v_reset_due then 0
    else coalesce(v_key.requests_this_month, 0)
  end;

  if v_key.monthly_request_limit is not null
     and v_requests >= v_key.monthly_request_limit then
    return jsonb_build_object(
      'status', 'quota_exceeded',
      'key', to_jsonb(v_key),
      'requests_this_month', v_requests,
      'monthly_request_limit', v_key.monthly_request_limit,
      'usage_resets_at', p_month_start + interval '1 month'
    );
  end if;

  update public.api_keys
  set
    last_used_at = now(),
    request_count = request_count + 1,
    requests_this_month = case
      when v_reset_due then 1
      else requests_this_month + 1
    end,
    usage_reset_at = case
      when v_reset_due then p_month_start
      else usage_reset_at
    end
  where id = v_key.id
  returning * into v_key;

  select to_jsonb(o) into v_org
  from public.organizations o
  where o.id = v_key.organization_id;

  return jsonb_build_object(
    'status', 'ok',
    'key', to_jsonb(v_key),
    'organization', v_org
  );
end;
$$;

-- Solo el backend (service_role) puede consumir quota; nunca desde el cliente.
revoke all on function public.consume_api_key_request(text, timestamptz) from public;
revoke all on function public.consume_api_key_request(text, timestamptz) from anon;
revoke all on function public.consume_api_key_request(text, timestamptz) from authenticated;
grant execute on function public.consume_api_key_request(text, timestamptz) to service_role;
