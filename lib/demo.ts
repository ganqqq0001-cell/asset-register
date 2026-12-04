import { compareAssetCodes, type Asset, type AssetLog } from "./assets";

const sample = [
  ["EQ-2026-008", "商務筆記型電腦", "Dell", "Latitude 5450", "Intel Core Ultra 5、16 GB RAM、512 GB SSD", 32900, "行政部", "使用中", "林怡君"],
  ["EQ-2026-007", "無線投影機", "Epson", "EB-FH52", "Full HD、4,000 流明", 25900, "第一會議室", "閒置", ""],
  ["EQ-2026-006", "27 吋專業螢幕", "BenQ", "PD2705Q", "27 吋 IPS、2560 × 1440", 11900, "設計部", "使用中", "陳品妤"],
  ["EQ-2026-005", "網路雷射印表機", "HP", "LaserJet Pro 4003dn", "A4 黑白雙面列印、乙太網路", 15900, "行政部", "維修中", "黃柏翰"],
  ["EQ-2026-004", "數位單眼相機", "Canon", "EOS R50", "APS-C、24.2 MP、4K 錄影", 21900, "器材室", "閒置", ""],
  ["EQ-2026-003", "視訊會議攝影機", "Logitech", "MeetUp", "4K、120° 視野", 18900, "第二會議室", "使用中", "張雅婷"],
  ["EQ-2026-002", "迷你桌上型電腦", "ASUS", "ExpertCenter PN64", "Core i5、16 GB RAM", 17900, "資訊部", "閒置", ""],
  ["EQ-2026-001", "平板電腦", "Apple", "iPad Air", "11 吋、Wi-Fi、128 GB", 19900, "企劃部", "閒置", ""],
] as const;

export const DEMO_ASSETS: Asset[] = sample.map(
  ([asset_code, name, brand, model, specs, price, location, status, custodian], index) => {
    const date = new Date(Date.UTC(2026, 10, 27 - index, 4)).toISOString();
    return {
      id: asset_code, asset_code, name, brand, model, specs, price, location, status, custodian,
      created_at: date, status_started_at: date,
    };
  },
);

export const DEMO_LOGS: AssetLog[] = DEMO_ASSETS.slice(0, 3).map((asset, index) => ({
  id: `demo-log-${index}`, asset_code: asset.asset_code,
  action_type: asset.status === "使用中" ? "領用" : "新增",
  user_name: asset.custodian || "王昱翔",
  note: "",
  created_at: asset.created_at,
}));

DEMO_ASSETS.sort(compareAssetCodes);

export function nextDemoAssetCode(assets: Asset[], date: Date) {
  const year = new Intl.DateTimeFormat("en", { timeZone: "Asia/Taipei", year: "numeric" }).format(date);
  const prefix = `EQ-${year}-`;
  let lastNumber = 0;
  for (const { asset_code } of assets) {
    if (!asset_code.startsWith(prefix)) continue;
    const suffix = asset_code.slice(prefix.length);
    if (/^[0-9]+$/.test(suffix)) lastNumber = Math.max(lastNumber, Number(suffix));
  }
  return prefix + String(lastNumber + 1).padStart(3, "0");
}
