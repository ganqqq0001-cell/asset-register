"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { Archive, ChevronDown, ChevronLeft, ChevronRight, FileSpreadsheet, FileText, QrCode, Search } from "lucide-react";
import { assetStatusPeriod, money, STATUSES, timestamp, type Asset, type Status } from "@/lib/assets";

const pageSize = 10;
const badgeClass: Record<Status, string> = { 閒置: "idle", 使用中: "in-use", 維修中: "repair" };

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`badge ${badgeClass[status]}`}><i />{status}</span>;
}

export function Inventory({ assets, loading, loadError, shareable }: { assets: Asset[]; loading: boolean; loadError: boolean; shareable: boolean }) {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState("");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const words = keyword.trim().toLocaleLowerCase("zh-TW").split(/\s+/).filter(Boolean);
  const filtered = assets.filter((asset) => {
    if (status && asset.status !== status) return false;
    const searchable = [asset.asset_code, asset.name, asset.brand, asset.model, asset.specs, asset.location, asset.custodian].join(" ").toLocaleLowerCase("zh-TW");
    return words.every((word) => searchable.includes(word));
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount);
  const first = (current - 1) * pageSize;
  const now = new Date();
  const pageRows = filtered.slice(first, first + pageSize);

  async function exportRows(format: "csv" | "xlsx") {
    setExporting(true);
    setError("");
    try {
      const exporter = await import("@/lib/export-assets");
      if (format === "csv") exporter.exportCsv(filtered);
      else await exporter.exportExcel(filtered);
    } catch {
      setError("匯出失敗，請稍後重試。");
    } finally {
      setExporting(false);
    }
  }

  return <section className="panel" aria-labelledby="inventory-title">
    <div className="panel-heading"><div><h2 id="inventory-title">設備清單</h2><p>搜尋設備、查看資料、列印 QR 標籤或匯出清單。</p></div></div>
    <div className="toolbar">
      <label className="search-box"><Search size={17} /><input aria-label="搜尋設備" value={keyword}
        placeholder="搜尋編號、設備名稱、品牌、型號或保管人"
        onChange={(event) => { setKeyword(event.target.value); setPage(1); }} /></label>
      <select className="field status-filter" aria-label="狀態篩選" value={status}
        onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
        <option value="">全部狀態</option>{STATUSES.map((item) => <option key={item}>{item}</option>)}
      </select>
      <div className="export-actions">
        <button className="btn outline" disabled={!filtered.length || exporting} onClick={() => void exportRows("csv")}><FileText size={16} />匯出 CSV</button>
        <button className="btn outline" disabled={!filtered.length || exporting} onClick={() => void exportRows("xlsx")}><FileSpreadsheet size={16} />匯出 Excel</button>
      </div>
    </div>
    {error && <p className="form-error px-5" role="alert">{error}</p>}
    <div className="table-scroll" tabIndex={0} role="region" aria-label="設備表格">
      <table>
        <thead><tr><th>財產編號</th><th>設備名稱</th><th>品牌</th><th>型號</th><th>放置地點</th><th className="numeric">預估市價</th><th>目前狀態</th><th>狀態開始日期</th><th>保管人</th><th><span className="sr-only">詳細資料</span></th></tr></thead>
        <tbody>
          {pageRows.map((asset, index) => {
            const period = assetStatusPeriod(asset.status_started_at, now);
            return <Fragment key={asset.id}>
              <tr className={index % 2 ? "striped" : ""}>
                <td><span className="asset-code">{asset.asset_code}</span></td>
                <td><strong>{shareable
                  ? <Link className="asset-detail-link" href={`/assets/${asset.id}`} prefetch={false}>{asset.name}</Link>
                  : asset.name}</strong></td><td>{asset.brand || "—"}</td><td>{asset.model || "—"}</td>
                <td>{asset.location || "—"}</td><td className="numeric nowrap">{money(asset.price)}</td>
                <td><StatusBadge status={asset.status} /></td>
                <td className="nowrap">{period ? <>
                  <time dateTime={asset.status_started_at ?? undefined}>{period.date}</time>
                  <span className="block text-xs">{period.duration}</span>
                </> : "尚無紀錄"}</td><td>{asset.custodian || "—"}</td>
                <td><div className="asset-row-actions">
                  {shareable && <Link className="icon-button" href={`/assets/${asset.id}/label`} prefetch={false}
                    aria-label={`${asset.asset_code} 的 QR 標籤`} title="QR 標籤"><QrCode size={17} /></Link>}
                  <button className="icon-button" aria-label={`查看 ${asset.asset_code} 詳細資料`} aria-expanded={expanded === asset.id}
                  onClick={() => setExpanded(expanded === asset.id ? "" : asset.id)}>
                  <ChevronDown size={17} className={expanded === asset.id ? "rotate-180" : ""} />
                </button></div></td>
              </tr>
              {expanded === asset.id && <tr className="detail-row"><td colSpan={10}><dl><div><dt>詳細規格</dt><dd>{asset.specs || "未填寫"}</dd></div><div><dt>建檔時間</dt><dd>{timestamp(asset.created_at)}</dd></div></dl></td></tr>}
            </Fragment>;
          })}
          {!pageRows.length && <tr><td colSpan={10}><div className="empty"><Archive size={23} /><strong>{loading ? "正在載入清冊…" : loadError ? "無法載入設備" : assets.length ? "沒有符合條件的設備" : "清冊目前沒有設備"}</strong></div></td></tr>}
        </tbody>
      </table>
    </div>
    <div className="table-footer">
      <span>{filtered.length ? `顯示 ${first + 1}–${first + pageRows.length} 筆，共 ${filtered.length} 筆` : "共 0 筆"}</span>
      <div className="pagination">
        <button className="icon-button" aria-label="上一頁" disabled={current === 1} onClick={() => setPage(current - 1)}><ChevronLeft size={17} /></button>
        <span>{current} / {pageCount}</span>
        <button className="icon-button" aria-label="下一頁" disabled={current === pageCount} onClick={() => setPage(current + 1)}><ChevronRight size={17} /></button>
      </div>
    </div>
  </section>;
}
