import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { compareAssetCodes, type Asset, type AssetFields, type AssetLog, type AssetPhotos, type PhotoSlot } from "./assets";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isConfigured = Boolean(url && key && !url.includes("YOUR_PROJECT_REF") && !key.includes("YOUR_KEY"));

export function connectSupabase() {
  if (!url || !key || !isConfigured) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function readAssets(client: SupabaseClient) {
  const assets: Asset[] = [];
  let cursor: string | undefined;
  for (;;) {
    let query = client.from("assets").select("*").order("id").limit(500);
    if (cursor) query = query.gt("id", cursor);
    const { data, error } = await query;
    if (error) throw error;
    const rows = data as Asset[];
    assets.push(...rows.map((row) => ({ ...row, brand: row.brand ?? "" })));
    if (!rows.length) break;
    cursor = rows[rows.length - 1].id;
  }
  return assets.sort(compareAssetCodes);
}

export async function readLogs(client: SupabaseClient) {
  const { data, error } = await client.from("asset_logs")
    .select("*").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50);
  if (error) throw error;
  return data as AssetLog[];
}

export const isAssetId = (id: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export async function readAsset(client: SupabaseClient, id: string): Promise<Asset | null> {
  const { data, error } = await client.from("assets").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Asset | null;
}

export async function updateAsset(client: SupabaseClient, original: Asset, fields: AssetFields) {
  const changed = (Object.keys(fields) as (keyof AssetFields)[])
    .filter((key) => fields[key] !== original[key]);
  if (!changed.length) return null;

  const patch = Object.fromEntries(changed.map((key) => [key, fields[key]]));
  let query = client.from("assets").update(patch).eq("id", original.id);
  // Match only edited fields so concurrent edits to other fields can both succeed.
  for (const key of changed) {
    const previous = original[key];
    query = previous === null ? query.is(key, null) : query.eq(key, previous);
  }

  const { data, error } = await query.select("*").maybeSingle();
  if (error) throw new Error("儲存失敗，請確認網路與資料庫連線後再試。");
  if (!data) throw new Error("這些欄位已被其他人更新，請取消編輯、查看最新資料後再試。");
  return data as Asset;
}

export async function readAssetPhotos(client: SupabaseClient, assetId: string): Promise<AssetPhotos> {
  const { data, error } = await client.from("asset_photos")
    .select("image_data,label_image_data,extra_images").eq("asset_id", assetId).maybeSingle();
  if (error) throw error;
  return { appearance: data?.image_data ?? undefined, label: data?.label_image_data ?? undefined, extra: data?.extra_images ?? [] };
}

export async function saveAssetPhoto(client: SupabaseClient, assetId: string, slot: PhotoSlot, image: string) {
  const { error } = await client.rpc("save_asset_photo_slot", {
    p_id: assetId, p_slot: slot, p_image_data: image,
  });
  if (error) throw new Error("照片上傳失敗，請確認網路連線後再試。");
}

export async function saveAssetExtraPhotos(client: SupabaseClient, assetId: string, images: string[], position?: number) {
  const result = position === undefined
    ? await client.rpc("append_asset_extra_photos", { p_id: assetId, p_images: images })
    : await client.rpc("replace_asset_extra_photo", { p_id: assetId, p_position: position, p_image: images[0] });
  if (result.error?.code === "23514") throw new Error("最多可儲存 10 張照片。請確認剩餘空間後再試。");
  if (result.error) throw new Error("補充照片上傳失敗，請稍後再試。");
}
