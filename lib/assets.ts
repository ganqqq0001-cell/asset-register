export const STATUSES = ["閒置", "使用中", "維修中"] as const;
export const ACTIONS = ["領用", "歸還", "報修"] as const;

export type Status = (typeof STATUSES)[number];
export type Action = (typeof ACTIONS)[number];

export const ACTION_STATUS: Record<Action, Status> = {
  領用: "使用中",
  歸還: "閒置",
  報修: "維修中",
};

export type Asset = {
  id: string;
  asset_code: string;
  name: string;
  brand: string;
  model: string;
  specs: string;
  price: number | null;
  location: string;
  status: Status;
  status_started_at?: string | null;
  custodian: string;
  created_at: string;
};

export type AssetLog = {
  id: string;
  asset_code: string;
  action_type: Action | "新增";
  user_name: string;
  note: string;
  created_at: string;
};

export type AssetFields = Pick<Asset, "name" | "brand" | "model" | "specs" | "price" | "location" | "status" | "custodian">;
export type AssetFieldDraft = Omit<AssetFields, "price"> & { price: string };
export type AssetDraft = AssetFieldDraft & { user_name: string };

export type Movement = {
  id: string;
  asset_code: string;
  action_type: Action;
  user_name: string;
  note: string;
};

export type Analysis = {
  name: string;
  brand: string;
  model: string;
  capacityMl?: number | null;
  lookup?: AssetLookup;
};

export type AssetLookup =
  | { status: "missing-model" | "no-sources" | "unavailable" | "quota" }
  | {
      status: "found";
      specs: { title: string; url: string; summary: string }[];
      prices: { title: string; url: string; amount: number; packCount?: number; condition: "新品" | "二手" | "未標示" }[];
      checkedOn: string;
    };

export type ChatTurn = { role: "user" | "assistant"; text: string };

export const EMPTY_DRAFT: AssetDraft = {
  name: "", brand: "", model: "", specs: "", price: "", location: "",
  status: "閒置", custodian: "", user_name: "",
};

const assetCodeOrder = new Intl.Collator("zh-TW", { numeric: true });
export function compareAssetCodes(a: Asset, b: Asset) {
  return assetCodeOrder.compare(a.asset_code, b.asset_code) || a.asset_code.localeCompare(b.asset_code);
}

export function summarize(assets: Asset[]) {
  const totals = { count: assets.length, cents: 0, unpriced: 0, 閒置: 0, 使用中: 0, 維修中: 0 };
  for (const asset of assets) {
    totals[asset.status]++;
    if (asset.price === null) totals.unpriced++;
    else totals.cents += Math.round(Number(asset.price) * 100);
  }
  return {
    count: totals.count,
    estimatedValue: totals.cents / 100,
    unpriced: totals.unpriced,
    閒置: totals.閒置,
    使用中: totals.使用中,
    維修中: totals.維修中,
  };
}

const currency = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

const taipeiDate = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", year: "numeric", month: "numeric", day: "numeric",
});

function taipeiDay(date: Date) {
  const parts = taipeiDate.formatToParts(date);
  const year = Number(parts.find(({ type }) => type === "year")?.value);
  const month = Number(parts.find(({ type }) => type === "month")?.value);
  const day = Number(parts.find(({ type }) => type === "day")?.value);
  return { label: `${year}年${month}月${day}日`, number: Date.UTC(year, month - 1, day) / 86_400_000 };
}

export function assetStatusPeriod(start: string | null | undefined, now = new Date()) {
  if (!start) return null;
  const date = new Date(start);
  if (!Number.isFinite(date.getTime())) return null;
  const started = taipeiDay(date);
  const days = Math.max(0, taipeiDay(now).number - started.number);
  return { date: started.label, duration: days === 0 ? "今天開始" : `已持續 ${days} 天` };
}

export const money = (price: number | null) => price === null ? "未估價" : `NT$ ${currency.format(price)}`;
export const timestamp = (date: string) => dateTime.format(new Date(date));

export function cleanAssetFields(draft: AssetFieldDraft): AssetFields {
  const price = draft.price.trim() === "" ? null : Number(draft.price);
  if (price !== null && (!Number.isFinite(price) || price < 0 || price > 9999999999.99)) {
    throw new Error("預估市價須介於 NT$ 0 至 9,999,999,999.99。");
  }
  const name = draft.name.trim();
  if (!name) throw new Error("請填寫設備名稱。");
  return {
    name,
    brand: draft.brand.trim(),
    model: draft.model.trim(),
    specs: draft.specs.trim(),
    price,
    location: draft.location.trim(),
    status: draft.status,
    custodian: draft.custodian.trim(),
  };
}

export function cleanDraft(draft: AssetDraft) {
  const fields = cleanAssetFields(draft);
  const user_name = draft.user_name.trim();
  if (!user_name) throw new Error("請填寫建檔人。");
  return { ...fields, user_name };
}

export const PHOTO_SLOTS = [
  { id: "appearance", title: "物品外觀" },
  { id: "label", title: "型號標籤" },
] as const;
export type PhotoSlot = (typeof PHOTO_SLOTS)[number]["id"];
export type AssetPhotos = Partial<Record<PhotoSlot, string>> & { extra?: string[] };
export const MAX_EXTRA_PHOTOS = 8;
