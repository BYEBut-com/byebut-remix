-- api_keys: créditos de generación para MediaForge (imagen/video por API).
--
-- Contexto: docs/decisions/2026-12-08-pricing-mediaforge.md (opción C híbrida).
-- La quota existente (monthly_request_limit / requests_this_month) cuenta
-- REQUESTS; MediaForge necesita contar CRÉDITOS de cómputo: 1 crédito = 1
-- imagen  ó  1 segundo de video (video de 5s = 5 créditos). Una key puede
-- tener ambos límites: requests/mes (cubeta general) y créditos/mes
-- (cubeta MediaForge).
--
-- Columnas nuevas (todas nullable/default → backward compatible, keys
-- existentes quedan con monthly_credit_limit NULL = créditos ilimitados):
--   monthly_credit_limit    integer null   — tope de créditos/mes (null = sin tope)
--   credits_used_this_month integer not null default 0 — créditos consumidos en el ciclo
--
-- RPC consume_api_key_credits: check-and-increment atómico de créditos con
-- SELECT ... FOR UPDATE (misma garantía que consume_api_key_request —
-- elimina la race read-then-act). NO toca request_count/requests_this_month:
-- esa cubeta la consume validateApiKey por separado (cada request = 1).
--
-- Respuestas (campo status):
--   'ok'               -> créditos consumidos, {key}
--   'invalid'          -> key inexistente o inactiva
--   'expired'          -> key vencida {key}
--   'credits_exceeded' -> tope mensual de créditos agotado {key,
--                         credits_used_this_month, monthly_credit_limit,
--                         usage_resets_at}

alter table public.api_keys
  add column if not exists monthly_credit_limit integer,
  add column if not exists credits_used_this_month integer not null default 0;

comment on column public.api_keys.monthly_credit_limit is
  'Tope de créditos MediaForge por mes (1 crédito = 1 imagen o 1s de video). NULL = ilimitado.';
comment on column public.api_keys.credits_used_this_month is
  'Créditos MediaForge consumidos en el ciclo mensual vigente (reset lazy con usage_reset_at).';

create or replace function public.consume_api_key_credits(
  p_key_hash text,
  p_month_start timestamptz,
  p_credits integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key public.api_keys%rowtype;
  v_reset_due boolean;
  v_credits integer;
begin
  if p_credits is null or p_credits <= 0 then
    return jsonb_build_object('status', 'invalid_credits');
  end if;

  -- FOR UPDATE: serializa consumers de la misma fila; keys distintas no
  -- se bloquean entre sí. Check + incremento son atómicos por key.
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

  -- Reset lazy mensual: mismo criterio que consume_api_key_request —
  -- si usage_reset_at arrancó antes del mes UTC actual, contador = 0.
  v_reset_due := v_key.usage_reset_at is null or v_key.usage_reset_at < p_month_start;
  v_credits := case
    when v_reset_due then 0
    else coalesce(v_key.credits_used_this_month, 0)
  end;

  if v_key.monthly_credit_limit is not null
     and v_credits + p_credits > v_key.monthly_credit_limit then
    return jsonb_build_object(
      'status', 'credits_exceeded',
      'key', to_jsonb(v_key),
      'credits_used_this_month', v_credits,
      'monthly_credit_limit', v_key.monthly_credit_limit,
      'usage_resets_at', p_month_start + interval '1 month'
    );
  end if;

  update public.api_keys
  set
    credits_used_this_month = case
      when v_reset_due then p_credits
      else credits_used_this_month + p_credits
    end
  where id = v_key.id
  returning * into v_key;

  return jsonb_build_object('status', 'ok', 'key', to_jsonb(v_key));
end;
$$;

-- Solo el backend (service_role) puede consumir créditos; nunca desde el cliente.
revoke all on function public.consume_api_key_credits(text, timestamptz, integer) from public;
revoke all on function public.consume_api_key_credits(text, timestamptz, integer) from anon;
revoke all on function public.consume_api_key_credits(text, timestamptz, integer) from authenticated;
grant execute on function public.consume_api_key_credits(text, timestamptz, integer) to service_role;
