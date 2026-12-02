import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { compareAssetCodes, type Asset, type AssetLog } from "./assets";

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
