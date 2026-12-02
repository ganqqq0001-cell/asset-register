"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { compressImage, errorMessage } from "@/lib/browser";
import { readAssetPhoto, saveAssetPhoto } from "@/lib/supabase";

export function AssetPhoto({ client, assetId, name }: { client: SupabaseClient; assetId: string; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const [photo, setPhoto] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const generation = ++request.current;
    try {
      const image = await readAssetPhoto(client, assetId);
      if (generation !== request.current) return;
      setPhoto(image);
      setError("");
    } catch {
      if (generation === request.current) setError("暫時讀不到照片，請再試一次。");
    }
  }, [client, assetId]);

  useEffect(() => {
    void refresh();
    return () => { request.current++; };
  }, [refresh]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    request.current++;
    try {
      const { dataUrl } = await compressImage(file);
      await saveAssetPhoto(client, assetId, dataUrl);
      setPhoto(dataUrl);
      setNotice("已儲存照片。");
    } catch (problem) {
      setError(errorMessage(problem, "照片上傳失敗。"));
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel mb-4" aria-labelledby="asset-photo-heading">
    <div className="panel-heading flex flex-wrap items-center justify-between gap-2">
      <h2 id="asset-photo-heading">物品照片</h2>
      <input ref={input} type="file" accept="image/*" hidden onChange={upload} />
      <button type="button" className="btn outline" disabled={busy} onClick={() => input.current?.click()}>
        <ImagePlus size={17} />{busy ? "上傳中…" : photo ? "更換照片" : "上傳照片"}
      </button>
    </div>
    <div className="panel-body">
      {photo ? (
        /* The source is a JPEG data URL validated by the database. */
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt={`${name}的照片`} className="mx-auto max-h-[440px] max-w-full rounded-md object-contain" />
      ) : !error && <p className="muted">{photo === undefined ? "正在讀取照片…" : "這件物品還沒有照片。"}</p>}
      {error && <p role="alert" className="form-error">{error}{" "}
        <button type="button" className="text-link" disabled={busy} onClick={() => void refresh()}>重新讀取</button>
      </p>}
      {notice && <p role="status" className="banner success mt-4">{notice}</p>}
    </div>
  </section>;
}
