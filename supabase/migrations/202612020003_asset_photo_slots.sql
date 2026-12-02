begin;

alter table public.asset_photos
  alter column image_data drop not null,
  add column if not exists label_image_data text check (
    char_length(label_image_data) between 31 and 1000023
    and (char_length(label_image_data) - 23) % 4 = 0
    and label_image_data ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]*={0,2}$'
  );

alter table public.asset_photos drop constraint if exists asset_photos_has_image;
alter table public.asset_photos add constraint asset_photos_has_image
  check (image_data is not null or label_image_data is not null);

create or replace function public.create_asset_with_photos(
  p_id uuid, p_name text, p_brand text, p_model text, p_specs text,
  p_price numeric, p_location text, p_status text, p_custodian text,
  p_user_name text, p_image_data text, p_label_image_data text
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
  if p_image_data is not null or p_label_image_data is not null then
    insert into public.asset_photos (asset_id, image_data, label_image_data)
    values (p_id, p_image_data, p_label_image_data)
    on conflict (asset_id) do nothing;
  end if;
  return code;
end;
$$;

create or replace function public.save_asset_photo_slot(p_id uuid, p_slot text, p_image_data text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_image_data is null then
    raise exception '請提供照片' using errcode = '22023';
  end if;

  if p_slot = 'appearance' then
    insert into public.asset_photos (asset_id, image_data) values (p_id, p_image_data)
    on conflict (asset_id) do update set image_data = excluded.image_data;
  elsif p_slot = 'label' then
    insert into public.asset_photos (asset_id, label_image_data) values (p_id, p_image_data)
    on conflict (asset_id) do update set label_image_data = excluded.label_image_data;
  else
    raise exception '照片類型無效' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.create_asset_with_photos(uuid,text,text,text,text,numeric,text,text,text,text,text,text) from public;
revoke all on function public.save_asset_photo_slot(uuid,text,text) from public;
grant execute on function public.create_asset_with_photos(uuid,text,text,text,text,numeric,text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.save_asset_photo_slot(uuid,text,text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
