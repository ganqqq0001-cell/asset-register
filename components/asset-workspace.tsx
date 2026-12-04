"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Armchair, ArrowLeftRight, Box, Camera, ChevronRight, CircleDollarSign, LayoutGrid, Monitor, Plus, RefreshCw, Shield, Sparkles, Timer } from "lucide-react";
import { ACTION_STATUS, cleanDraft, compareAssetCodes, money, summarize, type Asset, type AssetDraft, type AssetLog, type AssetPhotos, type Movement } from "@/lib/assets";
import { DEMO_ASSETS, DEMO_LOGS, nextDemoAssetCode } from "@/lib/demo";
import { connectSupabase, isConfigured, readAssets, readLogs } from "@/lib/supabase";
import { Inventory } from "./inventory";
import { Capture } from "./capture";
import { AssetChat } from "./asset-chat";
import { Movements } from "./movements";
import { FurnitureNeeds } from "./furniture-needs";
import { signOut } from "@/app/login/actions";

const tabs = [
  { id: "inventory", label: "財產清冊總覽", icon: LayoutGrid, description: "掌握設備數量、預估價值與目前使用狀態。" },
  { id: "capture", label: "AI 拍照建檔", icon: Camera, description: "拍攝設備或型號標籤，辨識後確認資料即可建檔。" },
  { id: "furniture", label: "傢俱需求", icon: Armchair, description: "填寫需要的傢俱和件數，查找目前可用的庫存。" },
  { id: "chat", label: "AI 智慧查詢", icon: Sparkles, description: "用白話查詢清冊中的設備、位置與使用狀態。" },
  { id: "movement", label: "領用與異動登記", icon: ArrowLeftRight, description: "登記設備領用、歸還和報修，並查看近期異動。" },
] as const;

export function AssetWorkspace({ showOwnerTools }: { showOwnerTools: boolean }) {
  const [active, setActive] = useState<(typeof tabs)[number]["id"]>("inventory");
  const [client] = useState(connectSupabase);
  const [assets, setAssets] = useState<Asset[]>(() => isConfigured ? [] : DEMO_ASSETS);
  const [logs, setLogs] = useState<AssetLog[]>(() => isConfigured ? [] : DEMO_LOGS);
  const [loading, setLoading] = useState(isConfigured);
  const [loadError, setLoadError] = useState("");
  const [live, setLive] = useState(false);
  const [notice, setNotice] = useState("");
  const sequence = useRef(0);
  const hasData = !client || !loading;
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const totals = summarize(assets);

  const refresh = useCallback(async () => {
    if (!client) return;
    const generation = ++sequence.current;
    try {
      const [latestAssets, latestLogs] = await Promise.all([readAssets(client), readLogs(client)]);
      if (generation !== sequence.current) return;
      setAssets(latestAssets);
      setLogs(latestLogs);
      setLoadError("");
    } catch {
      if (generation === sequence.current) setLoadError("暫時無法讀取清冊，請確認 Supabase 設定後重新整理。");
    } finally {
      if (generation === sequence.current) setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    if (!client) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 100);
    };
    const channel = client.channel("inventory-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "assets" }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "asset_logs" }, schedule)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setLive(true);
          schedule();
        } else {
          setLive(false);
        }
      });
    void refresh();
    window.addEventListener("focus", schedule);
    const fallback = setInterval(schedule, 30_000);
    return () => {
      sequence.current++;
      clearTimeout(timer);
      clearInterval(fallback);
      window.removeEventListener("focus", schedule);
      void client.removeChannel(channel);
    };
  }, [client, refresh]);

  async function saveAsset(draft: AssetDraft, id: string, photos: AssetPhotos) {
    const clean = cleanDraft(draft);
    const { user_name, ...asset } = clean;
    let assetCode: string;
    if (client) {
      const hasPhotos = Boolean(photos.appearance || photos.label);
      const hasExtra = Boolean(photos.extra?.length);
      const photoRpc = hasExtra ? "create_asset_with_gallery" : "create_asset_with_photos";
      const { data, error } = await client.rpc(hasPhotos || hasExtra ? photoRpc : "create_numbered_asset", {
        p_id: id, p_name: asset.name, p_brand: asset.brand,
        p_model: asset.model, p_specs: asset.specs, p_price: asset.price,
        p_location: asset.location, p_status: asset.status, p_custodian: asset.custodian, p_user_name: user_name,
        ...(hasPhotos || hasExtra ? { p_image_data: photos.appearance ?? null, p_label_image_data: photos.label ?? null } : {}),
        ...(hasExtra ? { p_extra_images: photos.extra } : {}),
      });
      if (error?.code === "PGRST202") throw new Error("請先完成最新的資料庫更新再建檔。");
      if (error || typeof data !== "string") throw new Error("建檔失敗，請確認連線後再試。");
      assetCode = data;
      await refresh();
    } else {
      const now = new Date();
      assetCode = nextDemoAssetCode(assets, now);
      const createdAt = now.toISOString();
      const entry = { ...asset, id, asset_code: assetCode, created_at: createdAt, status_started_at: createdAt };
      const log: AssetLog = { id, asset_code: assetCode, action_type: "新增", user_name, note: "", created_at: entry.created_at };
      setAssets((previous) => [...previous, entry].sort(compareAssetCodes));
      setLogs((previous) => [log, ...previous]);
    }
    setNotice(`已新增 ${assetCode}。`);
    setActive("inventory");
  }

  async function saveMovement(movement: Movement) {
    if (client) {
      const { error } = await client.rpc("record_asset_action", {
        p_id: movement.id, p_asset_code: movement.asset_code,
        p_action_type: movement.action_type, p_user_name: movement.user_name, p_note: movement.note,
      });
      if (error?.code === "P0002") throw new Error("找不到該財產，請重新選擇。");
      if (error) throw new Error("異動登記失敗，請確認連線後再試。");
      await refresh();
    } else {
      const nextStatus = ACTION_STATUS[movement.action_type];
      const changedAt = new Date().toISOString();
      setAssets((previous) => previous.map((asset) => asset.asset_code !== movement.asset_code ? asset : {
        ...asset, status: nextStatus,
        status_started_at: asset.status === nextStatus ? asset.status_started_at : changedAt,
        custodian: movement.action_type === "領用" ? movement.user_name
          : movement.action_type === "歸還" ? "" : asset.custodian,
      }));
      setLogs((previous) => [{ ...movement, created_at: changedAt }, ...previous]);
    }
  }

  const metrics = [
    { label: "總資產數量", value: `${totals.count.toLocaleString("zh-TW")} 項`, icon: Box, color: "mint", caption: "目前清冊中的設備" },
    { label: "預估總價值", value: money(totals.estimatedValue), icon: CircleDollarSign, color: "green", caption: totals.unpriced ? `${totals.unpriced} 項設備待估價` : "以新臺幣計算" },
    { label: "閒置設備數", value: `${totals.閒置.toLocaleString("zh-TW")} 項`, icon: Timer, color: "amber", caption: "目前可供領用" },
    { label: "使用中設備數", value: `${totals.使用中.toLocaleString("zh-TW")} 項`, icon: Monitor, color: "blue", caption: "已領用或使用中的設備" },
  ];

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="brand"><span className="brand-icon"><Box size={24} /></span><span>智慧財產清冊</span></div>
        <nav aria-label="功能分頁" className="nav-items">
          <Link href="/" className="nav-item"><ArrowLeft size={18} aria-hidden="true" /><span>工作台首頁</span></Link>
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} aria-current={active === id ? "page" : undefined}
              className={`nav-item ${active === id ? "nav-active" : ""}`}
              onClick={() => { setActive(id); if (id !== "inventory") setNotice(""); }}>
              <Icon size={18} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
          {showOwnerTools && <Link href="/admin" className="nav-item" prefetch={false}>
            <Shield size={18} aria-hidden="true" /><span>帳號管理</span>
          </Link>}
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="breadcrumb"><span>資產管理</span><ChevronRight size={14} /><strong>{current.label}</strong></div>
          <div className="flex items-center gap-3">
            <span title={live ? "已連線至 Supabase Realtime" : undefined} className={`connection ${live ? "online" : ""}`}><i />
              {client ? (live ? "即時同步" : "連線中／定期同步") : "示範模式"}
            </span>
            <form action={signOut}><button className="btn outline" type="submit">登出</button></form>
          </div>
        </header>
        <main className="content">
          <div className="page-heading">
            <div><h1>{current.label}</h1><p>{current.description}</p></div>
            {active === "inventory" && <button className="btn primary" onClick={() => { setNotice(""); setActive("capture"); }}><Plus size={17} />新增設備</button>}
          </div>
          {!client && <div className="banner">目前顯示示範資料。連接 Supabase 後即可儲存與同步正式清冊。示範變更會在重新載入時清除。</div>}
          {loadError && <div className="banner warning" role="alert">{loadError} <button className="text-link" onClick={() => void refresh()}><RefreshCw size={14} />重新整理</button></div>}
          {notice && <p className="banner success" role="status">{notice}</p>}
          <section className="metrics" aria-label="資產統計">
            {metrics.map(({ label, value, icon: Icon, color, caption }) => (
              <article key={label} className="metric">
                <span className={`metric-icon ${color}`}><Icon size={21} aria-hidden="true" /></span>
                <div className="min-w-0"><div className="metric-label">{label}</div><strong>{hasData && !loadError ? value : "—"}</strong><p>{caption}</p></div>
              </article>
            ))}
          </section>
          <div hidden={active !== "inventory"}><Inventory assets={assets} loading={loading} loadError={Boolean(loadError)} shareable={Boolean(client)} /></div>
          <div hidden={active !== "capture"}><Capture onSave={saveAsset} /></div>
          <div hidden={active !== "furniture"}><FurnitureNeeds assets={assets} loading={loading} loadError={Boolean(loadError)} shareable={Boolean(client)} /></div>
          <div hidden={active !== "chat"}><AssetChat configured={Boolean(client)} /></div>
          <div hidden={active !== "movement"}><Movements assets={assets} logs={logs.slice(0, 50)} onSave={saveMovement} /></div>
        </main>
      </div>
    </div>
  );
}
