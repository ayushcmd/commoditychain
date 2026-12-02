import type { CommodityQuote, WatchlistItem } from "../types";
import { COMMODITIES_CONFIG } from "./constants";

const MAX = 1e9;
const MIN = 1e-8;
export const PORTFOLIO_KEY = "cc-watchlist";
export function validAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= MIN && value <= MAX;
}
export function positionConfig(id: string) {
  return COMMODITIES_CONFIG.find(c => c.id === id);
}
export function parsePositions(raw: string | null): { items: WatchlistItem[]; rejected: number } {
  if (raw === null) return {items: [], rejected: 0};
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return {items: [], rejected: 1};
    const items: WatchlistItem[] = [];
    const seen = new Set<string>();
    let rejected = 0;
    for (const x of data) {
      if (!x || typeof x !== "object" || typeof x.commodityId !== "string" ||
          !positionConfig(x.commodityId) || seen.has(x.commodityId) ||
          !validAmount(x.buyPrice) || !validAmount(x.quantity) ||
          typeof x.addedAt !== "string" || !Number.isFinite(Date.parse(x.addedAt)) ||
          (x.unit !== undefined && typeof x.unit !== "string") ||
          (x.currency !== undefined && typeof x.currency !== "string")) {
        rejected++; continue;
      }
      seen.add(x.commodityId);
      items.push({commodityId:x.commodityId, buyPrice:x.buyPrice, quantity:x.quantity,
        addedAt:x.addedAt, ...(x.unit !== undefined ? {unit:x.unit} : {}),
        ...(x.currency !== undefined ? {currency:x.currency} : {})});
    }
    return {items,rejected};
  } catch { return {items: [], rejected: 1}; }
}
export function makePosition(id: string, buyPrice: number, quantity: number, addedAt = new Date().toISOString()): WatchlistItem | null {
  const c = positionConfig(id);
  if (!c || !validAmount(buyPrice) || !validAmount(quantity) || !Number.isFinite(Date.parse(addedAt))) return null;
  return {commodityId:id,buyPrice,quantity,addedAt,unit:c.unit,currency:c.currency};
}
export function needsUnitReview(item: WatchlistItem): boolean {
  const c = positionConfig(item.commodityId);
  return !c || (item.commodityId === "aluminium" && !item.unit) ||
    (item.unit !== undefined && item.unit !== c.unit) ||
    (item.currency !== undefined && item.currency !== c.currency);
}

type ValuationStatus = "provider" | "last_known" | "unavailable" | "unit_review";
export interface PositionValue {
  item: WatchlistItem;
  name: string;
  unit: string;
  status: ValuationStatus;
  cost: number | null;
  mark: number | null;
  value: number | null;
  pnl: number | null;
  returnPct: number | null;
  observedAt: string | null;
}
export function valuePosition(item: WatchlistItem, quote: CommodityQuote | undefined, now = Date.now()): PositionValue {
  const cfg = positionConfig(item.commodityId);
  const base: PositionValue = {item,name:cfg?.name ?? item.commodityId,unit:cfg?.unit ?? "unknown",
    status:"unavailable",cost:null,mark:null,value:null,pnl:null,returnPct:null,observedAt:null};
  if (needsUnitReview(item)) return {...base,status:"unit_review"};
  if (!validAmount(item.buyPrice) || !validAmount(item.quantity)) return base;
  const cost = item.buyPrice * item.quantity;
  const ts = quote?.sourceTimestamp ? Date.parse(quote.sourceTimestamp) : NaN;
  if (!quote || quote.id !== item.commodityId || quote.unit !== cfg?.unit || quote.currency !== "USD" ||
      quote.source !== "yahoo_finance" || quote.isSimulated !== false ||
      !["provider","stale"].includes(quote.dataStatus) || !validAmount(quote.price) ||
      !Number.isFinite(ts) || ts > now + 300000) return {...base,cost};
  const value = quote.price * item.quantity;
  const pnl = value - cost;
  return {...base,cost,mark:quote.price,value,pnl,returnPct:pnl/cost*100,observedAt:quote.sourceTimestamp,
    status:quote.isStale || quote.dataStatus === "stale" || now-ts > 1800000 ? "last_known" : "provider"};
}
export function summarizePortfolio(items: WatchlistItem[], quotes: CommodityQuote[], now = Date.now()) {
  const positions = items.map(i => valuePosition(i, quotes.find(q=>q.id===i.commodityId), now));
  const priced = positions.filter(p=>p.value !== null);
  const cost = priced.reduce((a,p)=>a+p.cost!,0);
  const value = priced.reduce((a,p)=>a+p.value!,0);
  const pnl = value-cost;
  return {positions, pricedCount:priced.length, totalCount:positions.length,
    staleCount:priced.filter(p=>p.status==="last_known").length,
    reviewCount:positions.filter(p=>p.status==="unit_review").length,
    cost:priced.length?cost:null,value:priced.length?value:null,pnl:priced.length?pnl:null,
    returnPct:priced.length?pnl/cost*100:null,
    allocation:priced.map(p=>({id:p.item.commodityId,name:p.name,value:p.value!,share:p.value!/value*100}))
      .sort((a,b)=>b.value-a.value)};
}
