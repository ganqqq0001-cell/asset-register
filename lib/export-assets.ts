import { timestamp, type Asset } from "./assets";

const headers = ["財產編號", "設備名稱", "品牌", "型號", "詳細規格", "預估市價（NT$）", "放置地點", "目前狀態", "保管人", "建檔時間（臺北）"];
const widths = [19, 24, 19, 28, 45, 19, 18, 14, 18, 24];

function rows(assets: Asset[]) {
  return assets.map((asset) => [
    asset.asset_code, asset.name, asset.brand, asset.model, asset.specs, asset.price,
    asset.location, asset.status, asset.custodian, timestamp(asset.created_at),
  ]);
}

function download(blob: Blob, extension: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(new Date());
  anchor.href = url;
  anchor.download = `財產清冊-${date}.${extension}`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(assets: Asset[]) {
  const csv = [headers, ...rows(assets)].map((row) => row.map((cell) => {
    const value = String(cell ?? "");
    const safe = typeof cell === "string" && (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(value) || /^[\t\r\n]/.test(value))
      ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  }).join(",")).join("\r\n");
  download(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }), "csv");
}

export async function exportExcel(assets: Asset[]) {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("財產清冊", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = headers.map((header, index) => ({ header, width: widths[index] }));
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF164536" } };
  sheet.getColumn(6).numFmt = "#,##0.00";
  sheet.addRows(rows(assets));
  sheet.autoFilter = "A1:J1";
  const buffer = await workbook.xlsx.writeBuffer();
  download(new Blob([new Uint8Array(buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "xlsx");
}
