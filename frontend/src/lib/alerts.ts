import type { CommodityQuote } from "../types";

export interface Alert {
  id: string; commodityId: string; commodityName: string;
  type: "above" | "below"; targetPrice: number; createdAt: string;
  triggered: boolean; triggeredAt?: string; unit?: string;
}

export function parseAlerts(raw: string): Alert[] {
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    return data.filter((a): a is Alert => {
      if (!a || typeof a !== "object" || typeof a.id !== "string" || seen.has(a.id) ||
          typeof a.commodityId !== "string" || typeof a.commodityName !== "string" ||
          !["above","below"].includes(a.type) || !Number.isFinite(a.targetPrice) ||
          a.targetPrice <= 0 || typeof a.triggered !== "boolean" ||
          typeof a.createdAt !== "string" || !Number.isFinite(Date.parse(a.createdAt))) return false;
      seen.add(a.id); return true;
    }).slice(0, 200);
  } catch { return []; }
}

export function evaluateAlerts(alerts: Alert[], quotes: CommodityQuote[], now = Date.now()) {
  const hits: { alert: Alert; price: number }[] = [];
  const next = alerts.map(a => {
    if (a.triggered) return a;
    const q = quotes.find(c => c.id === a.commodityId);
    if (!q || q.isSimulated || q.isStale || q.dataStatus !== "provider" ||
      q.source !== "yahoo_finance" || q.price === null || !Number.isFinite(q.price) ||
      !q.sourceTimestamp || !Number.isFinite(Date.parse(q.sourceTimestamp)) ||
      Date.parse(q.sourceTimestamp) > now + 300000 || now - Date.parse(q.sourceTimestamp) > 1800000 ||
      (a.unit && a.unit !== q.unit) || (a.commodityId === "aluminium" && !a.unit)) return a;
    // One-shot condition, inclusive, evaluated even on the first fresh sample.
    if (a.type === "above" ? q.price < a.targetPrice : q.price > a.targetPrice) return a;
    const triggered = { ...a, triggered: true, triggeredAt: new Date(now).toISOString() };
    hits.push({ alert: triggered, price: q.price });
    return triggered;
  });
  return { next, hits };
}

export function notifyHits(hits: ReturnType<typeof evaluateAlerts>["hits"], permission: string,
  notify: (hit: ReturnType<typeof evaluateAlerts>["hits"][number]) => void) {
  if (permission !== "granted") return;
  for (const hit of hits) { try { notify(hit); } catch { /* notification failure must not undo trigger */ } }
}
