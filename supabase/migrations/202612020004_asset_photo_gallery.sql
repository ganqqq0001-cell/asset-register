begin;

create or replace function public.valid_asset_gallery(images text[])
returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(cardinality(images) <= 8 and coalesce(array_ndims(images), 1) = 1
    and coalesce(array_lower(images, 1), 1) = 1
    and not exists (
      select 1 from unnest(images) as x(image) where x.image is null
        or char_length(x.image) not between 31 and 1000023
        or (char_length(x.image) - 23) % 4 <> 0
        or x.image !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]*={0,2}$'
    ), false);
$$;

alter table public.asset_photos
  add column if not exists extra_images text[] not null default '{}' check (public.valid_asset_gallery(extra_images));
alter table public.asset_photos drop constraint if exists asset_photos_has_image;
alter table public.asset_photos add constraint asset_photos_has_image
  check (image_data is not null or label_image_data is not null or cardinality(extra_images) > 0);

-- Preserve asset creation and all the photos in one transaction.
create or replace function public.create_asset_with_gallery(
  p_id uuid, p_name text, p_brand text, p_model text, p_specs text,
  p_price numeric, p_location text, p_status text, p_custodian text,
  p_user_name text, p_image_data text, p_label_image_data text, p_extra_images text[]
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
  insert into public.asset_photos (asset_id, image_data, label_image_data, extra_images)
  values (p_id, p_image_data, p_label_image_data, p_extra_images)
  on conflict (asset_id) do nothing;
  return code;
end;
$$;

-- The upsert serializes simultaneous appends on the same asset.
create or replace function public.append_asset_extra_photos(p_id uuid, p_images text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.valid_asset_gallery(p_images) or cardinality(p_images) = 0 then
    raise exception '請提供一至八張有效的補充照片' using errcode = '22023';
  end if;
  insert into public.asset_photos as photos (asset_id, extra_images) values (p_id, p_images)
  on conflict (asset_id) do update set extra_images = photos.extra_images || excluded.extra_images;
end;
$$;

create or replace function public.replace_asset_extra_photo(p_id uuid, p_position integer, p_image text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.asset_photos
  set extra_images[p_position] = p_image
  where asset_id = p_id and p_position between 1 and cardinality(extra_images);
  if not found then
    raise exception '找不到指定的補充照片' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.create_asset_with_gallery(uuid,text,text,text,text,numeric,text,text,text,text,text,text,text[]) from public;
revoke all on function public.append_asset_extra_photos(uuid,text[]) from public;
revoke all on function public.replace_asset_extra_photo(uuid,integer,text) from public;
grant execute on function public.create_asset_with_gallery(uuid,text,text,text,text,numeric,text,text,text,text,text,text,text[]) to anon, authenticated;
grant execute on function public.append_asset_extra_photos(uuid,text[]) to anon, authenticated;
grant execute on function public.replace_asset_extra_photo(uuid,integer,text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
