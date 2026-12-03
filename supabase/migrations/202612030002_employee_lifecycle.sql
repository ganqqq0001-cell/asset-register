begin;

create schema if not exists asset_security;
revoke all on schema asset_security from public, anon, authenticated;

create table if not exists asset_security.retired_employee_ids (
  employee_id text primary key,
  retired_at timestamptz not null default now()
);
revoke all on asset_security.retired_employee_ids from public, anon, authenticated;

create or replace function asset_security.reserve_retired_employee_id()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  employee text := upper(split_part(case when tg_op = 'DELETE' then old.email else new.email end, '@', 1));
begin
  if employee ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'
    and lower(case when tg_op = 'DELETE' then old.email else new.email end)
      = lower(employee) || '@employees.asset-register.invalid' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('asset-register:employee:' || employee, 0));
    if tg_op = 'DELETE' then
      insert into asset_security.retired_employee_ids(employee_id) values (employee)
      on conflict (employee_id) do nothing;
    elsif exists (select 1 from asset_security.retired_employee_ids where employee_id = employee) then
      raise exception 'Employee ID is reserved' using errcode = '23505';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function asset_security.reserve_retired_employee_id() from public, anon, authenticated;

drop trigger if exists asset_register_employee_identity_guard on auth.users;
create trigger asset_register_employee_identity_guard
before insert or update of email or delete on auth.users
for each row execute function asset_security.reserve_retired_employee_id();

create or replace function public.employee_session_active()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users as employee
    where employee.id = (select auth.uid())
      and employee.is_anonymous is not true
      and (employee.banned_until is null or employee.banned_until <= pg_catalog.now())
      and (employee.raw_app_meta_data->>'employee_id') ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'
      and lower(employee.email) = lower(employee.raw_app_meta_data->>'employee_id') || '@employees.asset-register.invalid'
  );
$$;
revoke all on function public.employee_session_active() from public, anon;
grant execute on function public.employee_session_active() to authenticated;

revoke all on public.assets, public.asset_logs, public.asset_photos from public, anon;

drop policy if exists asset_test_access on public.assets;
drop policy if exists asset_log_test_access on public.asset_logs;
drop policy if exists asset_photo_access on public.asset_photos;

drop policy if exists employee_assets on public.assets;
drop policy if exists employee_asset_logs on public.asset_logs;
drop policy if exists employee_asset_photos on public.asset_photos;

create policy employee_assets on public.assets for all to authenticated
  using ((select public.employee_session_active()))
  with check ((select public.employee_session_active()));

create policy employee_asset_logs on public.asset_logs for all to authenticated
  using ((select public.employee_session_active()))
  with check ((select public.employee_session_active()));

create policy employee_asset_photos on public.asset_photos for all to authenticated
  using ((select public.employee_session_active()))
  with check ((select public.employee_session_active()));

revoke execute on function
  public.create_asset(uuid,text,text,text,text,numeric,text,text,text,text),
  public.record_asset_action(uuid,text,text,text,text),
  public.create_numbered_asset(uuid,text,text,text,text,numeric,text,text,text,text),
  public.create_asset_with_photo(uuid,text,text,text,text,numeric,text,text,text,text,text),
  public.create_asset_with_photos(uuid,text,text,text,text,numeric,text,text,text,text,text,text),
  public.create_asset_with_gallery(uuid,text,text,text,text,numeric,text,text,text,text,text,text,text[]),
  public.save_asset_photo_slot(uuid,text,text),
  public.append_asset_extra_photos(uuid,text[]),
  public.replace_asset_extra_photo(uuid,integer,text)
from public, anon;

notify pgrst, 'reload schema';
commit;
