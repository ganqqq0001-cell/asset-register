"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Plus, Search, X } from "lucide-react";
import type { Asset } from "@/lib/assets";
import { FURNITURE_TYPES, matchFurniture, type FurnitureNeed } from "@/lib/furniture";

type DraftNeed = Omit<FurnitureNeed, "quantity"> & { id: number; quantity: string };
const defaultItem: DraftNeed = { id: 1, type: "椅子／座椅", quantity: "1", keywords: "" };

export function FurnitureNeeds({ assets, loading, loadError, shareable }: {
  assets: Asset[];
  loading: boolean;
  loadError: boolean;
  shareable: boolean;
}) {
  const [items, setItems] = useState<DraftNeed[]>([defaultItem]);
  const [destination, setDestination] = useState("");
  const [request, setRequest] = useState<{ needs: FurnitureNeed[]; destination: string }>();
  const nextId = useRef(2);
  const results = useMemo(() => request && matchFurniture(assets, request.needs), [assets, request]);

  function edit(id: number, changes: Partial<DraftNeed>) {
    setRequest(undefined);
    setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...changes } : item));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequest({
      destination: destination.trim(),
      needs: items.map(({ type, quantity, keywords }) => ({ type, quantity: Number(quantity), keywords: keywords.trim() })),
    });
  }

  function assetList(list: Asset[]) {
    return <ul className="divide-y divide-[#e0e9e3]">
      {list.map((asset) => <li key={asset.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2">
        <div className="min-w-0 break-words">
          <strong>{shareable ? <Link className="asset-detail-link" href={`/assets/${asset.id}`} prefetch={false}>{asset.name}</Link> : asset.name}</strong>
          <span className="table-sub asset-code">{asset.asset_code}</span>
        </div>
        <span className="break-words text-sm">放置地點 {asset.location || "未填寫"}</span>
      </li>)}
    </ul>;
  }

  return <div className="space-y-4">
    <section className="panel" aria-labelledby="furniture-form-title">
      <div className="panel-heading">
        <h2 id="furniture-form-title">填寫需求</h2>
        <p>可一次查找多個品項。結果依清冊中的閒置狀態即時更新。</p>
      </div>
      <form className="panel-body space-y-4" onSubmit={submit}>
        <div className="form-grid">
          <label>使用地點<input className="field" maxLength={160} placeholder="例如：接待中心" value={destination}
            onChange={(event) => { setDestination(event.target.value); setRequest(undefined); }} /></label>
        </div>
        {items.map(({ id, type, quantity, keywords }, index) => <fieldset key={id}
          className="grid gap-3 rounded-lg border border-[#dce8df] px-3 pb-3 sm:grid-cols-[minmax(0,1fr)_6rem_minmax(0,1.3fr)_auto] sm:items-end">
          <legend className="px-1 text-xs font-semibold">品項 {index + 1}</legend>
          <label className="text-sm font-semibold">傢俱類型
            <select className="field mt-1" value={type}
              onChange={(event) => edit(id, { type: event.target.value as FurnitureNeed["type"] })}>
              {FURNITURE_TYPES.map(({ label }) => <option key={label}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">需要件數
            <input className="field mt-1" type="number" min={1} max={999} step={1} required value={quantity}
              onChange={(event) => edit(id, { quantity: event.target.value })} />
          </label>
          <label className="text-sm font-semibold">{type === "其他傢俱" ? "傢俱名稱關鍵字" : "規格關鍵字（選填）"}
            <input className="field mt-1" value={keywords} maxLength={120} required={type === "其他傢俱"}
              placeholder={type === "其他傢俱" ? "例如：屏風" : "例如：灰色、可堆疊"} onChange={(event) => edit(id, { keywords: event.target.value })} />
          </label>
          {items.length > 1 && <button className="icon-button self-end" type="button" aria-label={`移除品項 ${index + 1}`}
            onClick={() => { setItems((previous) => previous.filter((item) => item.id !== id)); setRequest(undefined); }}><X size={17} /></button>}
        </fieldset>)}
        <div className="form-actions">
          <button className="btn outline" type="button" onClick={() => {
            const id = nextId.current++;
            setItems((previous) => [...previous, { ...defaultItem, id }]);
            setRequest(undefined);
          }}><Plus size={16} />新增品項</button>
          <button className="btn primary" disabled={loading || loadError}><Search size={16} />查找可用傢俱</button>
        </div>
      </form>
    </section>

    {request && results && <section className="panel" aria-labelledby="furniture-results-title">
      <div className="panel-heading">
        <h2 id="furniture-results-title">{request.destination ? `${request.destination}的可用傢俱` : "可用傢俱"}</h2>
        <p>領用可到「領用與異動登記」辦理。</p>
      </div>
      <div className="panel-body space-y-4" aria-live="polite">
        {loadError ? <p role="status">目前無法確認庫存，請重新整理清冊。</p> : results.map(({ need, matches, picks }, index) => {
          const missing = need.quantity - picks.length;
          const alternatives = matches.filter(({ id }) => !picks.some((pick) => pick.id === id));
          return <article key={index} className="rounded-lg border border-[#dce8df] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{need.type}{need.keywords && ` · ${need.keywords}`}</h3>
              <p className={`badge ${missing ? "idle" : "in-use"}`}>
                配對 {picks.length}／{need.quantity} 件{missing > 0 && `，缺 ${missing} 件`}
              </p>
            </div>
            {picks.length > 0 && assetList(picks)}
            {matches.length === 0 && <p className="mt-2 text-sm">目前沒有符合條件的閒置傢俱。</p>}
            {alternatives.length > 0 && <details className="mt-2 text-sm">
              <summary className="cursor-pointer">其他符合的閒置傢俱（{alternatives.length} 件）</summary>
              {assetList(alternatives)}
            </details>}
          </article>;
        })}
      </div>
    </section>}
  </div>;
}
