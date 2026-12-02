begin;

revoke all on public.assets, public.asset_logs, public.asset_photos from public, anon;

drop policy if exists asset_test_access on public.assets;
drop policy if exists asset_log_test_access on public.asset_logs;
drop policy if exists asset_photo_access on public.asset_photos;

drop policy if exists employee_assets on public.assets;
drop policy if exists employee_asset_logs on public.asset_logs;
drop policy if exists employee_asset_photos on public.asset_photos;

create policy employee_assets on public.assets for all to authenticated
  using (((select auth.jwt())->'app_metadata'->>'employee_id') ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'
    and ((select auth.jwt())->>'is_anonymous') is distinct from 'true')
  with check (((select auth.jwt())->'app_metadata'->>'employee_id') ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'
    and ((select auth.jwt())->>'is_anonymous') is distinct from 'true');

create policy employee_asset_logs on public.asset_logs for all to authenticated
  using (((select auth.jwt())->'app_metadata'->>'employee_id') ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'
    and ((select auth.jwt())->>'is_anonymous') is distinct from 'true')
  with check (((select auth.jwt())->'app_metadata'->>'employee_id') ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'
    and ((select auth.jwt())->>'is_anonymous') is distinct from 'true');

create policy employee_asset_photos on public.asset_photos for all to authenticated
  using (((select auth.jwt())->'app_metadata'->>'employee_id') ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'
    and ((select auth.jwt())->>'is_anonymous') is distinct from 'true')
  with check (((select auth.jwt())->'app_metadata'->>'employee_id') ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'
    and ((select auth.jwt())->>'is_anonymous') is distinct from 'true');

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

commit;
