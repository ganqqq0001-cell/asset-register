"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, ZoomIn } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { compressImage, compressPhotoBatch, errorMessage } from "@/lib/browser";
import { MAX_EXTRA_PHOTOS, PHOTO_SLOTS, type AssetPhotos, type PhotoSlot } from "@/lib/assets";
import { readAssetPhotos, saveAssetExtraPhotos, saveAssetPhoto } from "@/lib/supabase";
import { PhotoViewer } from "./photo-viewer";

export function AssetPhoto({ client, assetId, name }: { client: SupabaseClient; assetId: string; name: string }) {
  const input = useRef<Partial<Record<PhotoSlot, HTMLInputElement | null>>>({});
  const request = useRef(0);
  const extraPicker = useRef<HTMLInputElement>(null);
  const replacementPicker = useRef<HTMLInputElement>(null);
  const replacementPosition = useRef<number | undefined>(undefined);
  const [photos, setPhotos] = useState<AssetPhotos>();
  const [busy, setBusy] = useState<PhotoSlot | "extra">();
  const extra = photos?.extra ?? [];
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [viewing, setViewing] = useState<number>();
  const gallery = [
    ...PHOTO_SLOTS.flatMap(({ id, title }) => {
      const src = photos?.[id];
      return src ? [{ id, title, src }] : [];
    }),
    ...extra.map((src, index) => ({ id: `extra-${index}`, title: `補充照片 ${index + 1}`, src })),
  ];

  function openPhoto(id: string) {
    const index = gallery.findIndex((item) => item.id === id);
    if (index >= 0) setViewing(index);
  }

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

  async function uploadExtra(event: ChangeEvent<HTMLInputElement>, position?: number) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || busy) return;
    setBusy("extra");
    setNotice("");
    setError("");
    request.current++;
    try {
      const images = await compressPhotoBatch(files, position === undefined ? MAX_EXTRA_PHOTOS - extra.length : 1);
      await saveAssetExtraPhotos(client, assetId, images, position);
      await refresh();
      setNotice("已儲存補充照片。");
    } catch (problem) {
      setError(errorMessage(problem, "補充照片上傳失敗。"));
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
            <button type="button" className="photo-view-trigger" aria-label={`放大${title}照片`} onClick={() => openPhoto(id)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photos[id]} alt={`${name}的${title}照片`} className="mx-auto max-h-[440px] max-w-full rounded-md object-contain" />
              <span aria-hidden="true"><ZoomIn size={17} /></span>
            </button>
          ) : <p className="muted">{photos ? "尚未上傳" : error ? "" : "正在讀取照片…"}</p>}
          <input ref={(element) => { input.current[id] = element; }} type="file" accept="image/*" hidden onChange={(event) => void upload(id, event)} />
          <button type="button" className="btn outline mt-2" disabled={Boolean(busy)} onClick={() => input.current[id]?.click()}>
            <ImagePlus size={17} />{busy === id ? "上傳中…" : photos?.[id] ? `更換${title}` : `上傳${title}`}
          </button>
        </section>)}
      </div>
      <section className="mt-4">
        <div className="photo-gallery-heading">
          <h3>補充照片（{extra.length} / {MAX_EXTRA_PHOTOS}）</h3>
          <input type="file" ref={extraPicker} accept="image/*" multiple hidden onChange={uploadExtra} />
          <input type="file" ref={replacementPicker} accept="image/*" hidden onChange={(event) => void uploadExtra(event, replacementPosition.current)} />
          <button type="button" className="btn outline" disabled={!photos || Boolean(busy) || extra.length >= MAX_EXTRA_PHOTOS}
            onClick={() => extraPicker.current?.click()}><ImagePlus size={16} />{busy === "extra" ? "上傳中…" : "新增補充照片"}</button>
        </div>
        {extra.length > 0 && <ol className="photo-gallery">
          {extra.map((image, index) => <li key={index}>
            <button type="button" className="photo-view-trigger" aria-label={`放大補充照片 ${index + 1}`} onClick={() => openPhoto(`extra-${index}`)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt={`${name}的補充照片 ${index + 1}`} />
              <span aria-hidden="true"><ZoomIn size={17} /></span>
            </button>
            <button type="button" className="btn outline" disabled={Boolean(busy)} aria-label={`更換補充照片 ${index + 1}`}
              onClick={() => { replacementPosition.current = index + 1; replacementPicker.current?.click(); }}>更換</button>
          </li>)}
        </ol>}
      </section>
      {error && <p role="alert" className="form-error">{error}{" "}
        <button type="button" className="text-link" disabled={Boolean(busy)} onClick={() => void refresh()}>重新讀取</button>
      </p>}
      {notice && <p role="status" className="banner success mt-4">{notice}</p>}
    </div>
    {viewing !== undefined && <PhotoViewer photos={gallery} initialIndex={viewing} onClose={() => setViewing(undefined)} />}
  </section>;
}
