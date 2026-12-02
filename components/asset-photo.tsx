"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { compressImage, errorMessage } from "@/lib/browser";
import { PHOTO_SLOTS, type AssetPhotos, type PhotoSlot } from "@/lib/assets";
import { readAssetPhotos, saveAssetPhoto } from "@/lib/supabase";

export function AssetPhoto({ client, assetId, name }: { client: SupabaseClient; assetId: string; name: string }) {
  const input = useRef<Partial<Record<PhotoSlot, HTMLInputElement | null>>>({});
  const request = useRef(0);
  const [photos, setPhotos] = useState<AssetPhotos>();
  const [busy, setBusy] = useState<PhotoSlot>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const generation = ++request.current;
    try {
      const images = await readAssetPhotos(client, assetId);
      if (generation !== request.current) return;
      setPhotos(images);
      setError("");
    } catch {
      if (generation === request.current) setError("暫時讀不到照片，請再試一次。");
    }
  }, [client, assetId]);

  useEffect(() => {
    void refresh();
    return () => { request.current++; };
  }, [refresh]);

  async function upload(slot: PhotoSlot, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    setBusy(slot);
    setNotice("");
    setError("");
    request.current++;
    try {
      const { dataUrl } = await compressImage(file);
      await saveAssetPhoto(client, assetId, slot, dataUrl);
      setPhotos((previous) => ({ ...previous, [slot]: dataUrl }));
      setNotice("已儲存照片。");
    } catch (problem) {
      setError(errorMessage(problem, "照片上傳失敗。"));
    } finally {
      setBusy(undefined);
    }
  }

  return <section className="panel mb-4" aria-labelledby="asset-photo-heading">
    <div className="panel-heading"><h2 id="asset-photo-heading">物品照片</h2></div>
    <div className="panel-body">
      <div className="photo-slots">
        {PHOTO_SLOTS.map(({ id, title }) => <section className="photo-slot" key={id}>
          <h3>{title}</h3>
          {photos?.[id] ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={photos[id]} alt={`${name}的${title}照片`} className="mx-auto max-h-[440px] max-w-full rounded-md object-contain" />
          ) : <p className="muted">{photos ? "尚未上傳" : error ? "" : "正在讀取照片…"}</p>}
          <input ref={(element) => { input.current[id] = element; }} type="file" accept="image/*" hidden onChange={(event) => void upload(id, event)} />
          <button type="button" className="btn outline mt-2" disabled={Boolean(busy)} onClick={() => input.current[id]?.click()}>
            <ImagePlus size={17} />{busy === id ? "上傳中…" : photos?.[id] ? `更換${title}` : `上傳${title}`}
          </button>
        </section>)}
      </div>
      {error && <p role="alert" className="form-error">{error}{" "}
        <button type="button" className="text-link" disabled={Boolean(busy)} onClick={() => void refresh()}>重新讀取</button>
      </p>}
      {notice && <p role="status" className="banner success mt-4">{notice}</p>}
    </div>
  </section>;
}
