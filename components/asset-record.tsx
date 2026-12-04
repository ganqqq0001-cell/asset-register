"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Pencil, Printer, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { assetStatusPeriod, cleanAssetFields, money, STATUSES, timestamp, type Asset, type AssetFieldDraft } from "@/lib/assets";
import { errorMessage } from "@/lib/browser";
import { AssetPhoto } from "./asset-photo";
import { connectSupabase, isAssetId, readAsset, updateAsset } from "@/lib/supabase";

const textFields = [
  { key: "name", label: "設備名稱", max: 160 },
  { key: "brand", label: "品牌", max: 80 },
  { key: "model", label: "型號", max: 200 },
  { key: "location", label: "放置地點", max: 160 },
  { key: "custodian", label: "保管人", max: 100 },
] as const;

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://asset-register-virid.vercel.app";

export function AssetRecord({ id, label = false }: { id: string; label?: boolean }) {
  const [client] = useState(connectSupabase);
  const [asset, setAsset] = useState<Asset | null>();
  const [edit, setEdit] = useState<{ original: Asset; draft: AssetFieldDraft } | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const generation = useRef(0);
  const path = `/assets/${encodeURIComponent(id)}`;
  const valid = isAssetId(id);
  const period = assetStatusPeriod(asset?.status_started_at);

  const refresh = useCallback(async () => {
    if (!client || !valid) return;
    const request = ++generation.current;
    try {
      const latest = await readAsset(client, id);
      if (request !== generation.current) return;
      setAsset(latest);
      setLoadError("");
    } catch {
      if (request === generation.current) setLoadError("暫時讀不到這件財產，請再試一次。");
    }
  }, [client, id, valid]);

  useEffect(() => {
    if (!client || !valid) return;
    void refresh();
    if (label) return () => { generation.current++; };
    const onRefresh = () => void refresh();
    const channel = client.channel(`asset-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "assets", filter: `id=eq.${id}` }, onRefresh)
      .subscribe((status) => { if (status === "SUBSCRIBED") onRefresh(); });
    window.addEventListener("focus", onRefresh);
    const timer = setInterval(onRefresh, 30_000);
    return () => {
      generation.current++;
      window.removeEventListener("focus", onRefresh);
      clearInterval(timer);
      void client.removeChannel(channel);
    };
  }, [client, id, label, refresh, valid]);

  function beginEdit() {
    if (!asset) return;
    setEdit({ original: asset, draft: { ...asset, price: asset.price === null ? "" : String(asset.price) } });
    setSaveError("");
    setNotice("");
  }

  function change<K extends keyof AssetFieldDraft>(key: K, value: AssetFieldDraft[K]) {
    setEdit((previous) => previous ? { ...previous, draft: { ...previous.draft, [key]: value } } : null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !edit || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const saved = await updateAsset(client, edit.original, cleanAssetFields(edit.draft));
      setEdit(null);
      if (saved) {
        generation.current++;
        setAsset(saved);
        setNotice("已儲存，財產清冊已同步更新。");
        void refresh();
      }
    } catch (error) {
      setSaveError(errorMessage(error, "儲存失敗。"));
      void refresh();
    } finally {
      setSaving(false);
    }
  }

  return <main className={`record-page ${label ? "record-label-page" : ""}`}>
    <Link href={label && asset ? path : "/inventory"} className="record-back no-print"><ArrowLeft size={17} />{label && asset ? "返回財產資料" : "返回財產清冊"}</Link>
    {!client || !valid || asset === null ? <section className="panel panel-body">
      <h1>{!client ? "尚未連接財產資料庫" : "找不到這件財產"}</h1>
      <p>請確認掃描的是這件物品的最新標籤。</p>
    </section> : loadError && !asset ? <section className="panel panel-body" role="alert">
      <p>{loadError}</p><button className="btn outline mt-3" onClick={() => void refresh()}>重新讀取</button>
    </section> : !asset ? <p role="status">正在讀取財產資料…</p> : label ? <>
      <div className="page-heading no-print"><div><h1>QR 標籤</h1><p>列印後貼在物品上，可用手機相機掃描。</p></div>
        <button className="btn primary" onClick={() => window.print()}><Printer size={17} />列印標籤</button>
      </div>
      <figure className="asset-label">
        <QRCodeSVG className="label-code" value={new URL(path, siteUrl).href} level="M" marginSize={4} size={232} title={`${asset.asset_code} 的 QR Code`} />
        <figcaption><strong>{asset.asset_code}</strong><span>{asset.name}</span></figcaption>
      </figure>
      <Link href={path} className="record-back no-print mt-4">開啟標籤連結</Link>
    </> : <>
      <div className="page-heading record-heading"><div>
        <p className="asset-code">{asset.asset_code}</p><h1>{asset.name}</h1>
      </div><div className="record-actions">
        <Link href={`${path}/label`} className="btn outline"><QrCode size={17} />QR 標籤</Link>
        {!edit && <button onClick={beginEdit} className="btn primary"><Pencil size={16} />編輯資料</button>}
      </div></div>
      {notice && <p className="banner success" role="status">{notice}</p>}
      {loadError && <p className="banner warning" role="status">{loadError}</p>}
      <AssetPhoto key={asset.id} client={client} assetId={asset.id} name={asset.name} />
      <section className="panel" aria-labelledby="asset-record-heading">
        <div className="panel-heading"><h2 id="asset-record-heading">{edit ? "編輯財產資料" : "財產資料"}</h2></div>
        {edit ? <form className="panel-body" onSubmit={save}>
          <fieldset className="form-grid" disabled={saving}>
            {textFields.map(({ key, label: fieldLabel, max }) => <label key={key}>{fieldLabel}
              <input className="field" name={key} value={edit.draft[key]} required={key === "name"} maxLength={max}
                onChange={(event) => change(key, event.target.value)} />
            </label>)}
            <label>目前狀態<select name="status" className="field" value={edit.draft.status}
              onChange={(event) => change("status", event.target.value as Asset["status"])}>
              {STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select></label>
            <label>預估市價（NT$）<input className="field" type="number" name="price" min="0" max="9999999999.99" step="0.01"
              value={edit.draft.price} onChange={(event) => change("price", event.target.value)} /></label>
            <label className="full">詳細規格<textarea className="field" name="specs" rows={4} maxLength={4000}
              value={edit.draft.specs} onChange={(event) => change("specs", event.target.value)} /></label>
          </fieldset>
          {saveError && <p role="alert" className="form-error">{saveError}</p>}
          <div className="form-actions">
            <button type="button" className="btn outline" disabled={saving} onClick={() => { setEdit(null); setSaveError(""); }}>取消</button>
            <button className="btn primary" disabled={saving}>{saving ? "儲存中…" : "儲存變更"}</button>
          </div>
        </form> : <dl className="panel-body record-fields">
          {textFields.map(({ key, label: fieldLabel }) => <div key={key}><dt>{fieldLabel}</dt><dd>{asset[key] || "未填寫"}</dd></div>)}
          <div><dt>目前狀態</dt><dd>{asset.status}</dd></div>
          <div><dt>狀態開始日期</dt><dd>{period ? <>
            <time dateTime={asset.status_started_at ?? undefined}>{period.date}</time>
            <span className="ml-2 text-sm">{period.duration}</span>
          </> : "尚無紀錄"}</dd></div>
          <div><dt>預估市價</dt><dd>{money(asset.price)}</dd></div>
          <div><dt>建檔時間</dt><dd>{timestamp(asset.created_at)}</dd></div>
          <div className="full"><dt>詳細規格</dt><dd>{asset.specs || "未填寫"}</dd></div>
        </dl>}
      </section>
    </>}
  </main>;
}
