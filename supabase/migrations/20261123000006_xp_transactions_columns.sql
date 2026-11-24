-- xp_transactions: columnas que el código ya escribe pero la tabla remota
-- no tiene (drift detectado 2026-11-23). simulatorService usa
-- transaction_type/description/reference_*, gamificationEvents usa
-- reason/category (+reference_id). Sin estas columnas todos los inserts
-- de xp_transactions fallaban en silencio.
alter table public.xp_transactions
  add column if not exists transaction_type text,
  add column if not exists description text,
  add column if not exists reference_type text,
  add column if not exists reference_id text;

-- Backfill: gamificationEvents escribe XP con category=<event_type> y
-- coins con category='coins_earned'. Mapear a transaction_type para que
-- ambos writers sean distinguibles con un solo campo.
update public.xp_transactions
set transaction_type = case
    when category = 'coins_earned' then 'coins_earned'
    when category is not null and category <> '' then 'xp_earned'
    else transaction_type
  end
where transaction_type is null;
