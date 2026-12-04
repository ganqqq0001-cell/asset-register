-- 只在新建財產或實際切換狀態時記錄開始時間。
-- 舊資料的狀態也可能曾從財產詳情修改，無法由異動紀錄還原，保留空值。
begin;

alter table public.assets
  add column if not exists status_started_at timestamptz;

create or replace function public.track_asset_status_start()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status_started_at := clock_timestamp();
  elsif new.status is distinct from old.status then
    new.status_started_at := clock_timestamp();
  else
    new.status_started_at := old.status_started_at;
  end if;
  return new;
end;
$$;

create or replace trigger track_asset_status_start
before insert or update on public.assets
for each row execute function public.track_asset_status_start();

commit;
