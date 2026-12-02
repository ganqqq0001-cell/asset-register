"use client";

import { useRef, useState, type FormEvent } from "react";
import { Camera, Check, ImagePlus, Sparkles, Upload, X } from "lucide-react";
import { EMPTY_DRAFT, MAX_EXTRA_PHOTOS, PHOTO_SLOTS, STATUSES, type Analysis, type AssetDraft, type AssetLookup, type AssetPhotos, type PhotoSlot } from "@/lib/assets";
import { compressImage, compressPhotoBatch, errorMessage, postJson } from "@/lib/browser";

type Photo = Awaited<ReturnType<typeof compressImage>> & { name: string };
type PhotoSlots = Partial<Record<PhotoSlot, Photo>>;

function preferredImage(photos: PhotoSlots, extra: string[]) {
  return photos.label?.dataUrl ?? photos.appearance?.dataUrl ?? extra[0];
}

const lookupMessages = {
  "missing-model": "請補拍清楚的品牌與型號標籤，或拍到瓶裝商品的名稱與容量。",
  "no-sources": "這次查詢沒有找到可核對的來源。",
  unavailable: "網路查詢暫時無法使用，仍可手動填寫規格和市價。",
  quota: "網路查詢額度不足，仍可手動填寫規格和市價。",
};

export function Capture({ onSave }: { onSave: (draft: AssetDraft, id: string, photos: AssetPhotos) => Promise<void> }) {
  const [draft, setDraft] = useState<AssetDraft>(EMPTY_DRAFT);
  const [photos, setPhotos] = useState<PhotoSlots>({});
  const [extra, setExtra] = useState<string[]>([]);
  const analysisImage = preferredImage(photos, extra);
  const extraPicker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [analysisFailed, setAnalysisFailed] = useState(false);
  const [lookup, setLookup] = useState<AssetLookup>();
  const [busy, setBusy] = useState<"image" | "ai" | "save">();
  const [dragging, setDragging] = useState<PhotoSlot>();
  const requestId = useRef<string | null>(null);
  const autoSpecs = useRef("");
  const priceEdited = useRef(false);
  const filePicker = useRef<Partial<Record<PhotoSlot, HTMLInputElement | null>>>({});
  const camera = useRef<Partial<Record<PhotoSlot, HTMLInputElement | null>>>({});

  function setField(key: keyof AssetDraft, value: string) {
    requestId.current = null;
    if (key === "price") priceEdited.current = true;
    const identityChanged = key === "name" || key === "brand" || key === "model";
    const clearAutoPrice = identityChanged && !priceEdited.current;
    const oldAutoSpecs = autoSpecs.current;
    if (identityChanged) {
      setLookup(undefined);
      autoSpecs.current = "";
    }
    setDraft((previous) => ({
      ...previous,
      specs: identityChanged && previous.specs === oldAutoSpecs ? "" : previous.specs,
      price: clearAutoPrice ? "" : previous.price,
      [key]: value,
    }));
  }

  async function usePhoto(slot: PhotoSlot, file?: File) {
    if (!file || busy) return;
    setError("");
    setBusy("image");
    try {
      const result = await compressImage(file);
      await updatePhotos({ ...photos, [slot]: { ...result, name: file.name } }, extra);
    } catch (problem) {
      setError(errorMessage(problem, "無法讀取圖片。"));
    } finally {
      setBusy(undefined);
    }
  }

  async function addExtra(files: File[]) {
    if (!files.length || busy) return;
    setBusy("image");
    setError("");
    try {
      const additions = await compressPhotoBatch(files, MAX_EXTRA_PHOTOS - extra.length);
      await updatePhotos(photos, [...extra, ...additions]);
    } catch (problem) {
      setError(errorMessage(problem, "無法讀取補充照片。"));
    } finally {
      setBusy(undefined);
    }
  }

  async function updatePhotos(nextPhotos: PhotoSlots, nextExtra: string[]) {
    requestId.current = null;
    setPhotos(nextPhotos);
    setExtra(nextExtra);
    const nextImage = preferredImage(nextPhotos, nextExtra);
    if (nextImage === analysisImage) return;
    if (nextImage) {
      await analyze(nextImage);
    } else {
      setError("");
      setSuccess("");
      setLookup(undefined);
      setAnalysisFailed(false);
      if (!priceEdited.current) setDraft((previous) => ({ ...previous, price: "" }));
    }
  }

  async function analyze(image: string) {
    setError("");
    setSuccess("");
    setLookup(undefined);
    setAnalysisFailed(false);
    setBusy("ai");
    if (!priceEdited.current) setDraft((previous) => ({ ...previous, price: "" }));
    try {
      const data = await postJson<Analysis>("/api/analyze-image", {
        imageBase64: image.split(",")[1],
        mimeType: "image/jpeg",
      });
      requestId.current = null;
      const oldAutoSpecs = autoSpecs.current;
      const specs = data.lookup?.status === "found"
        ? [...new Set(data.lookup.specs.map(({ summary }) => summary))].join("\n") : "";
      const prices = data.lookup?.status === "found" ? data.lookup.prices : [];
      const quote = prices.find(({ condition }) => condition === "新品")
        ?? prices.find(({ condition }) => condition === "未標示") ?? prices[0];
      const unitPrice = quote ? Math.round(quote.amount / (quote.packCount ?? 1) * 100) / 100 : 0;
      const fillPrice = !priceEdited.current && unitPrice > 0;
      autoSpecs.current = specs;
      setDraft((previous) => ({
        ...previous,
        name: data.name,
        brand: data.brand,
        model: data.model,
        specs: !previous.specs.trim() || previous.specs === oldAutoSpecs ? specs : previous.specs,
        price: fillPrice ? String(unitPrice) : previous.price,
      }));
      setLookup(data.lookup);
      setSuccess(fillPrice ? "照片辨識完成，已帶入預估市價。請核對資料後再儲存。"
        : "照片辨識完成。請核對設備資料與預估市價後再儲存。");
    } catch (problem) {
      setAnalysisFailed(true);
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
      await onSave(draft, requestId.current, { appearance: photos.appearance?.dataUrl, label: photos.label?.dataUrl, extra });
      setDraft(EMPTY_DRAFT);
      autoSpecs.current = "";
      priceEdited.current = false;
      setPhotos({});
      setExtra([]);
      setSuccess("");
      setLookup(undefined);
      setAnalysisFailed(false);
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
      <div className="panel-heading"><div><h2>設備照片</h2><p>拍照或上傳後自動辨識，優先使用型號標籤。最多可存 10 張。</p></div></div>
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
                    onClick={() => void updatePhotos({ ...photos, [id]: undefined }, extra)}><X size={18} /></button>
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
        <section className="mt-4">
          <div className="photo-gallery-heading">
            <h3>補充照片（{extra.length} / {MAX_EXTRA_PHOTOS}）</h3>
            <input type="file" ref={extraPicker} accept="image/*" multiple hidden onChange={(event) => {
              void addExtra(Array.from(event.target.files ?? []));
              event.target.value = "";
            }} />
            <button type="button" className="btn outline" disabled={Boolean(busy) || extra.length >= MAX_EXTRA_PHOTOS}
              onClick={() => extraPicker.current?.click()}><ImagePlus size={16} />新增補充照片</button>
          </div>
          {extra.length > 0 && <ol className="photo-gallery">
            {extra.map((image, index) => <li key={index}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt={`補充照片 ${index + 1} 預覽`} />
              <button type="button" className="icon-button remove-photo" disabled={Boolean(busy)} aria-label={`移除補充照片 ${index + 1}`}
                onClick={() => void updatePhotos(photos, extra.filter((_, i) => i !== index))}><X size={17} /></button>
            </li>)}
          </ol>}
        </section>
        {(busy === "image" || busy === "ai") && <p className="banner mt-4" role="status">
          {busy === "image" ? "正在處理照片…" : "正在辨識照片並查詢資料…"}
        </p>}
        {analysisFailed && analysisImage && <div className="form-actions justify-end">
          <button className="btn outline" type="button" disabled={Boolean(busy)} onClick={() => void analyze(analysisImage)}>
            <Sparkles size={17} />重新辨識
          </button>
        </div>}
        {success && <p className="banner success mt-4" role="status">{success}</p>}
      </div>
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>建檔資料</h2><p>查到的原廠規格和單件參考價會自動帶入，可自行修改。</p></div></div>
      <form className="panel-body" onSubmit={submit}>
        <fieldset disabled={Boolean(busy)} className="form-grid">
          <label>財產編號<input className="field" value="儲存時自動配號" readOnly /></label>
          {input("name", "設備名稱", 160, { required: true })}
          {input("brand", "品牌", 80)}
          {input("model", "型號", 200)}
          <label>預估市價（NT$）<input className="field" type="number" name="price" min="0" max="9999999999.99" step="0.01"
            value={draft.price} onChange={(event) => setField("price", event.target.value)} placeholder="查到參考價時自動帶入" /></label>
          <label className="full">詳細規格<textarea className="field" name="specs" value={draft.specs} rows={3} maxLength={4000}
            onChange={(event) => setField("specs", event.target.value)} /></label>
          {input("location", "放置地點", 160)}
          <label>目前狀態<select className="field" name="status" value={draft.status} onChange={(event) => setField("status", event.target.value)}>
            {STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select></label>
          {input("custodian", "保管人", 100)}
          {input("user_name", "建檔人", 100, { required: true })}
        </fieldset>
        {lookup && <section className="banner mt-4" role="status" aria-label="網路查詢結果">
          {lookup.status === "found" ? <>
            <h3 className="font-semibold">網路查詢結果</h3>
            <p className="mt-1">查詢日期 {lookup.checkedOn}</p>
            <h4 className="mt-3 font-semibold">原廠規格</h4>
            {lookup.specs.length ? <ul className="mt-1 space-y-2">
              {lookup.specs.map(({ title, url, summary }, index) => <li className="break-words" key={`${url}-${index}`}>
                <p>{summary}</p>
                <a className="underline" href={url} target="_blank" rel="noopener noreferrer">{title}</a>
              </li>)}
            </ul> : <p className="mt-1">查無可核對的原廠規格。</p>}
            <h4 className="mt-3 font-semibold">台灣參考價</h4>
            {lookup.prices.length ? <ul className="mt-1 space-y-2">
              {lookup.prices.map(({ title, url, amount, packCount, condition }, index) => <li className="break-words" key={`${url}-${index}`}>
                <p>NT$ {amount.toLocaleString("zh-TW")}{packCount
                  ? `／${packCount} 瓶（平均每瓶 NT$ ${(amount / packCount).toLocaleString("zh-TW", { maximumFractionDigits: 2 })}）`
                  : ` · ${condition === "未標示" ? "品況未標示" : condition}`}</p>
                <a className="underline" href={url} target="_blank" rel="noopener noreferrer">{title}</a>
              </li>)}
            </ul> : <p className="mt-1">查無可核對的同型號報價。</p>}
          </> : <p>{lookupMessages[lookup.status]}</p>}
        </section>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions justify-end"><button className="btn primary" disabled={Boolean(busy)}><Check size={17} />{busy === "save" ? "儲存中…" : "確認建檔"}</button></div>
      </form>
    </section>
  </div>;
}
