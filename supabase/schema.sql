-- 在 Supabase SQL Editor 執行。公開讀寫政策僅供內部測試資料使用。
begin;

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  asset_code text not null unique check (char_length(btrim(asset_code)) between 1 and 80),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  model text not null default '' check (char_length(model) <= 200),
  specs text not null default '' check (char_length(specs) <= 4000),
  price numeric(12,2) check (price between 0 and 9999999999.99),
  location text not null default '' check (char_length(location) <= 160),
  status text not null default '閒置' check (status in ('閒置', '使用中', '維修中')),
  custodian text not null default '' check (char_length(custodian) <= 100),
  created_at timestamptz not null default now()
);

create table if not exists public.asset_logs (
  id uuid primary key default gen_random_uuid(),
  asset_code text not null references public.assets (asset_code) on update cascade,
  action_type text not null check (action_type in ('領用', '歸還', '報修', '新增')),
  user_name text not null check (char_length(btrim(user_name)) between 1 and 100),
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

create index if not exists asset_logs_asset_code_idx on public.asset_logs (asset_code);
create index if not exists asset_logs_recent_idx on public.asset_logs (created_at desc, id desc);

alter table public.assets enable row level security;
alter table public.asset_logs enable row level security;

revoke all on public.assets, public.asset_logs from anon, authenticated;
grant select, insert, update on public.assets, public.asset_logs to anon, authenticated;

drop policy if exists asset_test_access on public.assets;
create policy asset_test_access on public.assets
  for all to anon, authenticated using (true) with check (true);
drop policy if exists asset_log_test_access on public.asset_logs;
create policy asset_log_test_access on public.asset_logs
  for all to anon, authenticated using (true) with check (true);

-- 新增主表與紀錄共用交易。固定請求 ID 讓同一筆送出可安全重試。
create or replace function public.create_asset(
  p_id uuid, p_asset_code text, p_name text, p_model text, p_specs text,
  p_price numeric, p_location text, p_status text, p_custodian text, p_user_name text
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.assets (id, asset_code, name, model, specs, price, location, status, custodian)
  values (p_id, upper(btrim(p_asset_code)), btrim(p_name), btrim(p_model), btrim(p_specs),
    p_price, btrim(p_location), p_status, btrim(p_custodian))
  on conflict (id) do nothing;

  if found then
    insert into public.asset_logs (id, asset_code, action_type, user_name)
    values (p_id, upper(btrim(p_asset_code)), '新增', btrim(p_user_name));
  end if;
end;
$$;

-- 鎖定同一筆財產，讓並行的異動與歷史紀錄按交易順序完成。
create or replace function public.record_asset_action(
  p_id uuid, p_asset_code text, p_action_type text, p_user_name text, p_note text
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  next_status text;
begin
  next_status := case p_action_type
    when '領用' then '使用中'
    when '歸還' then '閒置'
    when '報修' then '維修中'
    else null
  end;
  if next_status is null then
    raise exception '不支援的異動類型' using errcode = '22023';
  end if;

  perform 1 from public.assets where asset_code = p_asset_code for update;
  if not found then
    raise exception '找不到該財產' using errcode = 'P0002';
  end if;

  insert into public.asset_logs (id, asset_code, action_type, user_name, note, created_at)
  values (p_id, p_asset_code, p_action_type, btrim(p_user_name), btrim(p_note), clock_timestamp())
  on conflict (id) do nothing;

  if found then
    update public.assets
    set status = next_status,
        custodian = case p_action_type
          when '領用' then btrim(p_user_name)
          when '歸還' then ''
          else custodian
        end
    where asset_code = p_asset_code;
  end if;
end;
$$;

revoke all on function public.create_asset(uuid,text,text,text,text,numeric,text,text,text,text)
  from public;
revoke all on function public.record_asset_action(uuid,text,text,text,text) from public;
grant execute on function public.create_asset(uuid,text,text,text,text,numeric,text,text,text,text)
  to anon, authenticated;
grant execute on function public.record_asset_action(uuid,text,text,text,text)
  to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'assets'
  ) then
    alter publication supabase_realtime add table public.assets;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'asset_logs'
  ) then
    alter publication supabase_realtime add table public.asset_logs;
  end if;
end;
$$;

commit;
