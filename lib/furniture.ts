import type { Asset } from "./assets";

export const FURNITURE_TYPES = [
  { label: "椅子／座椅", pattern: /(?:椅(?!墊|套|腳|輪|背)|凳|座椅|\bchairs?\b|\bstools?\b)/i },
  { label: "桌子", pattern: /(?:茶几|邊几|工作檯|吧檯|櫃檯|桌(?!上型|面|板|腳|布|墊)|\btables?\b|\bdesks?\b)/i },
  { label: "沙發", pattern: /(?:沙發|沙发|\bsofas?\b|\bcouch(?:es)?\b)/i },
  { label: "櫃子／層架", pattern: /(?:櫃(?!台|檯)|柜|層架|置物架|書架|書櫥|\bcabinets?\b|\bshel(?:f|ves)\b)/i },
  { label: "其他傢俱", pattern: null },
] as const;

export type FurnitureNeed = {
  type: (typeof FURNITURE_TYPES)[number]["label"];
  quantity: number;
  keywords: string;
};

function normalize(text: string) {
  return text.normalize("NFKC").toLocaleLowerCase("zh-TW");
}

export function matchFurniture(assets: Asset[], needs: FurnitureNeed[]) {
  const available = assets.filter(({ status }) => status === "閒置");
  const results = needs.map((need) => {
    const pattern = FURNITURE_TYPES.find(({ label }) => label === need.type)?.pattern;
    const words = normalize(need.keywords).split(/[\s、，,]+/).filter(Boolean);
    const matches = available.filter((asset) => {
      const name = normalize(asset.name);
      if (!pattern) return words.length > 0 && words.every((word) => name.includes(word));
      const searchable = normalize([asset.name, asset.brand, asset.model, asset.specs].join(" "));
      return pattern.test(name) && words.every((word) => searchable.includes(word));
    });
    return { need, matches, picks: [] as Asset[] };
  });

  // Move a previous match only when it has an alternative, so assets are never counted twice.
  const assignments = new Map<string, number>();
  function assign(request: number, visited: Set<string>): boolean {
    for (const asset of results[request].matches) {
      if (visited.has(asset.id)) continue;
      visited.add(asset.id);
      const previous = assignments.get(asset.id);
      if (previous === undefined || assign(previous, visited)) {
        assignments.set(asset.id, request);
        return true;
      }
    }
    return false;
  }

  const bySpecificity = results.map(({ matches }, index) => ({ count: matches.length, index }))
    .sort((a, b) => a.count - b.count);
  for (const { index, count } of bySpecificity) {
    for (let unit = 0; unit < Math.min(count, needs[index].quantity); unit++) {
      if (!assign(index, new Set())) break;
    }
  }
  results.forEach(({ matches, picks }, index) => {
    picks.push(...matches.filter(({ id }) => assignments.get(id) === index));
  });
  return results;
}
