"use client";

import { useRef, useState, type FormEvent } from "react";
import { Camera, Check, ImagePlus, Sparkles, Upload, X } from "lucide-react";
import { EMPTY_DRAFT, PHOTO_SLOTS, STATUSES, type Analysis, type AssetDraft, type AssetPhotos, type PhotoSlot } from "@/lib/assets";
import { compressImage, errorMessage, postJson } from "@/lib/browser";

type Photo = Awaited<ReturnType<typeof compressImage>> & { name: string };

export function Capture({ onSave }: { onSave: (draft: AssetDraft, id: string, photos: AssetPhotos) => Promise<void> }) {
  const [draft, setDraft] = useState<AssetDraft>(EMPTY_DRAFT);
  const [photos, setPhotos] = useState<Partial<Record<PhotoSlot, Photo>>>({});
  const analysisPhoto = photos.label ?? photos.appearance;
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState<"image" | "ai" | "save">();
  const [dragging, setDragging] = useState<PhotoSlot>();
  const requestId = useRef<string | null>(null);
  const filePicker = useRef<Partial<Record<PhotoSlot, HTMLInputElement | null>>>({});
  const camera = useRef<Partial<Record<PhotoSlot, HTMLInputElement | null>>>({});

  function setField(key: keyof AssetDraft, value: string) {
    requestId.current = null;
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  async function usePhoto(slot: PhotoSlot, file?: File) {
    if (!file || busy) return;
    setError("");
    setSuccess("");
    setBusy("image");
    requestId.current = null;
    try {
      const result = await compressImage(file);
      setPhotos((previous) => ({ ...previous, [slot]: { ...result, name: file.name } }));
    } catch (problem) {
      setError(errorMessage(problem, "無法讀取圖片。"));
    } finally {
      setBusy(undefined);
    }
  }

  async function analyze() {
    if (!analysisPhoto || busy) return;
    setError("");
    setSuccess("");
    setBusy("ai");
    try {
      const data = await postJson<Analysis>("/api/analyze-image", {
        imageBase64: analysisPhoto.dataUrl.split(",")[1],
        mimeType: "image/jpeg",
      });
      requestId.current = null;
      setDraft((previous) => ({
        ...previous,
        name: data.name,
        brand: data.brand,
        model: data.model,
      }));
      setSuccess("照片辨識完成。請核對設備資料，再自行填寫預估市價。");
    } catch (problem) {
      setError(errorMessage(problem, "圖片辨識失敗。"));
    } finally {
      setBusy(undefined);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy("save");
    requestId.current ??= crypto.randomUUID();
    try {
      await onSave(draft, requestId.current, { appearance: photos.appearance?.dataUrl, label: photos.label?.dataUrl });
      setDraft(EMPTY_DRAFT);
      setPhotos({});
      setSuccess("");
      requestId.current = null;
    } catch (problem) {
      setError(errorMessage(problem, "儲存失敗。"));
    } finally {
      setBusy(undefined);
    }
  }

  const input = (name: keyof AssetDraft, label: string, maximum: number, options: { required?: boolean; placeholder?: string } = {}) =>
    <label>{label}{options.required && <span className="required"> *</span>}
      <input className="field" name={name} value={draft[name]} maxLength={maximum}
        required={options.required} placeholder={options.placeholder} onChange={(event) => setField(name, event.target.value)} />
    </label>;

  return <div className="two-columns">
    <section className="panel">
      <div className="panel-heading"><div><h2>設備照片</h2><p>兩張照片都可一起儲存。有型號標籤時會優先用它辨識。</p></div></div>
      <div className="panel-body">
        <div className="photo-slots">
          {PHOTO_SLOTS.map(({ id, title }) => {
            const photo = photos[id];
            return <section className="photo-slot" key={id}>
              <h3>{title}</h3>
              <input ref={(element) => { filePicker.current[id] = element; }} type="file" accept="image/*" hidden
                onChange={(event) => { void usePhoto(id, event.target.files?.[0]); event.target.value = ""; }} />
              <input ref={(element) => { camera.current[id] = element; }} type="file" accept="image/*" capture="environment" hidden
                onChange={(event) => { void usePhoto(id, event.target.files?.[0]); event.target.value = ""; }} />
              <div className={`dropzone ${dragging === id ? "dragging" : ""}`}
                onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(id); }}
                onDragLeave={() => setDragging(undefined)}
                onDrop={(event) => { event.preventDefault(); setDragging(undefined); void usePhoto(id, event.dataTransfer.files[0]); }}>
                {photo ? <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.dataUrl} alt={`${title}預覽`} />
                  <p className="photo-caption" title={photo.name}>{photo.name} · {photo.width} × {photo.height} px</p>
                  <button type="button" className="icon-button remove-photo" aria-label={`移除${title}`} disabled={Boolean(busy)}
                    onClick={() => {
                      requestId.current = null;
                      setPhotos((previous) => ({ ...previous, [id]: undefined }));
                      setSuccess("");
                    }}><X size={18} /></button>
                </> : <>
                  <span className="upload-icon"><ImagePlus size={25} /></span>
                  <p>可拖曳照片到這裡</p>
                </>}
              </div>
              <div className="form-actions">
                <button className="btn outline" type="button" aria-label={`拍攝${title}`} disabled={Boolean(busy)} onClick={() => camera.current[id]?.click()}><Camera size={16} />拍照</button>
                <button className="btn outline" type="button" aria-label={`上傳${title}`} disabled={Boolean(busy)} onClick={() => filePicker.current[id]?.click()}><Upload size={16} />上傳</button>
              </div>
            </section>;
          })}
        </div>
        <div className="form-actions justify-end">
          <button className="btn primary" type="button" disabled={Boolean(busy) || !analysisPhoto} onClick={() => void analyze()}>
            <Sparkles size={17} />{busy === "ai" ? "辨識中…" : "開始辨識"}
          </button>
        </div>
        {success && <p className="banner success mt-4" role="status">{success}</p>}
      </div>
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>建檔資料</h2><p>照片辨識會分別填入設備名稱、品牌和型號，市價由你手填。</p></div></div>
      <form className="panel-body" onSubmit={submit}>
        <fieldset disabled={Boolean(busy)} className="form-grid">
          <label>財產編號<input className="field" value="儲存時自動配號" readOnly /></label>
          {input("name", "設備名稱", 160, { required: true })}
          {input("brand", "品牌", 80)}
          {input("model", "型號", 200)}
          <label>預估市價（NT$）<input className="field" type="number" name="price" min="0" max="9999999999.99" step="0.01"
            value={draft.price} onChange={(event) => setField("price", event.target.value)} placeholder="自行填寫，可留空" /></label>
          <label className="full">詳細規格<textarea className="field" name="specs" value={draft.specs} rows={3} maxLength={4000}
            onChange={(event) => setField("specs", event.target.value)} /></label>
          {input("location", "放置地點", 160)}
          <label>目前狀態<select className="field" name="status" value={draft.status} onChange={(event) => setField("status", event.target.value)}>
            {STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select></label>
          {input("custodian", "保管人", 100)}
          {input("user_name", "建檔人", 100, { required: true })}
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions justify-end"><button className="btn primary" disabled={Boolean(busy)}><Check size={17} />{busy === "save" ? "儲存中…" : "確認建檔"}</button></div>
      </form>
    </section>
  </div>;
}
