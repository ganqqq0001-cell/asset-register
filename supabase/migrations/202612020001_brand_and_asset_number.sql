begin;

alter table public.assets
  add column if not exists brand text not null default '' check (char_length(brand) <= 80);

-- Allocate and record the number in the same transaction as the asset.
-- Older clients can still call create_asset with an explicit code.
create or replace function public.create_numbered_asset(
  p_id uuid, p_name text, p_brand text, p_model text, p_specs text,
  p_price numeric, p_location text, p_status text, p_custodian text, p_user_name text
) returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  code_prefix text := 'EQ-' || to_char(statement_timestamp() at time zone 'Asia/Taipei', 'YYYY') || '-';
  last_number numeric;
  number_text text;
  next_code text;
  existing_code text;
begin
  perform pg_advisory_xact_lock(762614200011::bigint);

  select a.asset_code into existing_code from public.assets a where a.id = p_id;
  if found then
    return existing_code;
  end if;

  select coalesce(max(substring(a.asset_code from char_length(code_prefix) + 1)::numeric), 0)
    into last_number
  from public.assets a
  where upper(a.asset_code) ~ ('^' || code_prefix || '[0-9]+$');

  loop
    last_number := last_number + 1;
    number_text := last_number::text;
    next_code := code_prefix || lpad(number_text, greatest(3, char_length(number_text)), '0');

    insert into public.assets (id, asset_code, name, brand, model, specs, price, location, status, custodian)
    values (p_id, next_code, btrim(p_name), btrim(p_brand), btrim(p_model), btrim(p_specs),
      p_price, btrim(p_location), p_status, btrim(p_custodian))
    on conflict do nothing;

    if found then
      insert into public.asset_logs (id, asset_code, action_type, user_name)
      values (p_id, next_code, '新增', btrim(p_user_name));
      return next_code;
    end if;

    -- An older client may have inserted this request or its proposed number.
    select a.asset_code into existing_code from public.assets a where a.id = p_id;
    if found then
      return existing_code;
    end if;
  end loop;
end;
$$;

revoke all on function public.create_numbered_asset(uuid,text,text,text,text,numeric,text,text,text,text)
  from public;
grant execute on function public.create_numbered_asset(uuid,text,text,text,text,numeric,text,text,text,text)
  to anon, authenticated;

notify pgrst, 'reload schema';

commit;
