begin;

-- Keep images in their own table so the inventory and exports never fetch them.
create table if not exists public.asset_photos (
  asset_id uuid primary key references public.assets(id) on delete cascade,
  image_data text not null check (
    char_length(image_data) between 31 and 1000023
    and (char_length(image_data) - 23) % 4 = 0
    and image_data ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]*={0,2}$'
  )
);

alter table public.asset_photos enable row level security;
revoke all on public.asset_photos from anon, authenticated;
grant select, insert, update on public.asset_photos to anon, authenticated;

drop policy if exists asset_photo_access on public.asset_photos;
create policy asset_photo_access on public.asset_photos
  for all to anon, authenticated using (true) with check (true);

-- Photos captured during creation and their asset are saved in one transaction.
create or replace function public.create_asset_with_photo(
  p_id uuid, p_name text, p_brand text, p_model text, p_specs text,
  p_price numeric, p_location text, p_status text, p_custodian text,
  p_user_name text, p_image_data text
) returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  code text;
begin
  code := public.create_numbered_asset(
    p_id, p_name, p_brand, p_model, p_specs, p_price, p_location, p_status, p_custodian, p_user_name
  );
  insert into public.asset_photos (asset_id, image_data)
  values (p_id, p_image_data)
  on conflict (asset_id) do nothing;
  return code;
end;
$$;

revoke all on function public.create_asset_with_photo(uuid,text,text,text,text,numeric,text,text,text,text,text)
  from public;
grant execute on function public.create_asset_with_photo(uuid,text,text,text,text,numeric,text,text,text,text,text)
  to anon, authenticated;

notify pgrst, 'reload schema';
commit;
