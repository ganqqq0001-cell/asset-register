"use client";

import { useRef, useState, type FormEvent } from "react";
import { Camera, Check, ExternalLink, ImagePlus, Sparkles, Upload, X } from "lucide-react";
import { EMPTY_DRAFT, STATUSES, type Analysis, type AssetDraft } from "@/lib/assets";
import { compressImage, errorMessage, postJson } from "@/lib/browser";

type Photo = Awaited<ReturnType<typeof compressImage>> & { name: string };

export function Capture({ onSave }: { onSave: (draft: AssetDraft, id: string) => Promise<void> }) {
  const [draft, setDraft] = useState<AssetDraft>(EMPTY_DRAFT);
  const [photo, setPhoto] = useState<Photo>();
  const [research, setResearch] = useState<Analysis>();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState<"image" | "ai" | "save">();
  const [dragging, setDragging] = useState(false);
  const requestId = useRef<string | null>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  function setField(key: keyof AssetDraft, value: string) {
    requestId.current = null;
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  async function usePhoto(file?: File) {
    if (!file || busy) return;
    setError("");
    setSuccess("");
    setBusy("image");
    setResearch(undefined);
    setPhoto(undefined);
    try {
      setPhoto({ ...await compressImage(file), name: file.name });
    } catch (problem) {
      setError(errorMessage(problem, "無法讀取圖片。"));
    } finally {
      setBusy(undefined);
    }
  }

  async function analyze() {
    if (!photo || busy) return;
    setError("");
    setSuccess("");
    setBusy("ai");
    try {
      const data = await postJson<Analysis>("/api/analyze-image", {
        imageBase64: photo.dataUrl.split(",")[1],
        mimeType: "image/jpeg",
      });
      requestId.current = null;
      setResearch(data);
      setDraft((previous) => ({
        ...previous, name: data.name || previous.name, model: data.model,
        specs: data.specs, price: data.price === null ? "" : String(data.price),
      }));
      setSuccess(data.price === null ? "辨識完成。缺少可核對的臺灣市價，請視需要補填。" : "辨識完成。儲存前請核對型號、規格與估價。");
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
      await onSave(draft, requestId.current);
      setDraft(EMPTY_DRAFT);
      setPhoto(undefined);
      setResearch(undefined);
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
      <div className="panel-heading"><div><h2>設備照片</h2><p>拍清楚設備外觀或型號標籤，辨識效果更好。</p></div></div>
      <div className="panel-body">
        <input ref={filePicker} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="選擇設備照片"
          onChange={(event) => { void usePhoto(event.target.files?.[0]); event.target.value = ""; }} />
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="開啟相機拍攝設備"
          onChange={(event) => { void usePhoto(event.target.files?.[0]); event.target.value = ""; }} />
        <div className={`dropzone ${dragging ? "dragging" : ""}`}
          onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); void usePhoto(event.dataTransfer.files[0]); }}>
          {photo ? <>
            {/* The preview is a locally generated data URL. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.dataUrl} alt="待辨識設備照片" />
            <p className="photo-caption" title={photo.name}>{photo.name} · {photo.width} × {photo.height} px</p>
            <button type="button" className="icon-button remove-photo" aria-label="移除照片" disabled={Boolean(busy)}
              onClick={() => { setPhoto(undefined); setResearch(undefined); setSuccess(""); }}><X size={18} /></button>
          </> : <>
            <span className="upload-icon"><ImagePlus size={29} /></span>
            <strong>{busy === "image" ? "正在壓縮照片…" : "拖曳照片到這裡"}</strong>
            <p>最長邊自動壓縮至 800 px</p>
          </>}
        </div>
        <div className="form-actions">
          <button className="btn outline" type="button" disabled={Boolean(busy)} onClick={() => camera.current?.click()}><Camera size={17} />拍照</button>
          <button className="btn outline" type="button" disabled={Boolean(busy)} onClick={() => filePicker.current?.click()}><Upload size={17} />上傳圖片</button>
          <button className="btn primary ml-auto" type="button" disabled={Boolean(busy) || !photo} onClick={() => void analyze()}>
            <Sparkles size={17} />{busy === "ai" ? "辨識中…" : "開始辨識"}
          </button>
        </div>
        {success && <p className="banner success mt-4" role="status">{success}</p>}
        {research && research.sources.length > 0 && <div className="sources">
          <h3>Google Search 參考來源</h3>
          <ul>{research.sources.map(({ url, title }) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}<ExternalLink size={13} /></a></li>)}</ul>
        </div>}
        {research?.searchSuggestions && <iframe title="Google 搜尋建議" className="search-suggestions"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={`<base target="_blank"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https:">${research.searchSuggestions}`} />}
      </div>
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>建檔資料</h2><p>辨識結果可編輯，也可直接手動建檔。</p></div></div>
      <form className="panel-body" onSubmit={submit}>
        <fieldset disabled={Boolean(busy)} className="form-grid">
          {input("asset_code", "財產編號", 80, { required: true, placeholder: "例如 EQ-2026-009" })}
          {input("name", "設備名稱", 160, { required: true })}
          {input("model", "品牌型號", 200)}
          <label>預估市價（NT$）<input className="field" type="number" name="price" min="0" max="9999999999.99" step="0.01"
            value={draft.price} onChange={(event) => setField("price", event.target.value)} placeholder="可留空" /></label>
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
