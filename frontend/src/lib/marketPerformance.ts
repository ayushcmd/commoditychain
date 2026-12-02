import type { CommodityQuote } from "../types";
import { COMMODITIES_CONFIG } from "./constants";
import { normalizeHistory } from "./technicalIndicators";

export type PerformancePeriod = "daily" | "5bars" | "10bars";
export type MarketStatus = "provider" | "stale" | "unavailable";
export type Sector = "energy" | "metals";
export type PerformanceTile = {
  id: string; name: string; category: Sector; unit: string;
  status: MarketStatus; change: number | null; price: number | null;
  observedAt: string | null; start: string | null; end: string | null;
  reason: string;
};
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e12;
export function simpleReturn(start: unknown, end: unknown): number | null {
  if (!finite(start) || start <= 0 || !finite(end)) return null;
  const pct = (end - start) / start * 100;
  return Number.isFinite(pct) ? pct : null;
}
export function quoteStatus(q: CommodityQuote | undefined, now: number): MarketStatus {
  if (!q || q.source !== "yahoo_finance" || q.isSimulated !== false ||
      !["provider","stale"].includes(q.dataStatus) || q.currency !== "USD" ||
      !finite(q.price) || typeof q.sourceTimestamp !== "string") return "unavailable";
  const ts = Date.parse(q.sourceTimestamp);
  if (!Number.isFinite(ts) || ts > now + 300000) return "unavailable";
  return q.dataStatus === "stale" || q.isStale || now - ts > 1800000 ? "stale" : "provider";
}
export function marketPerformance(records: CommodityQuote[], period: PerformancePeriod, now = Date.now()) {
  const entries = COMMODITIES_CONFIG.map(c => {
    const matches = records.filter(q => q.id === c.id);
    const q = matches.length === 1 && matches[0].unit === c.unit && matches[0].category === c.category ? matches[0] : undefined;
    const status = quoteStatus(q,now);
    const history = q && status !== "unavailable" ? normalizeHistory(q.history,now) : [];
    return {c,q,status,history};
  });
  // Shared exchange-date labels, derived from the union of observed dates.
  // Require both exact endpoints for every comparison; never substitute a nearby date.
  const dates = [...new Set(entries.flatMap(e=>e.history.map(p=>p.timestamp)))].sort();
  const intervals = period === "5bars" ? 5 : 10;
  const end = period === "daily" ? null : dates[dates.length-1] ?? null;
  const start = period === "daily" ? null : dates[dates.length-1-intervals] ?? null;
  const oldEnd = end !== null && now-Date.parse(end+"T00:00:00Z") > 5*86400000;
  const tiles: PerformanceTile[] = entries.map(({c,q,status,history})=>{
    const base: PerformanceTile = {id:c.id,name:c.name,category:c.category,unit:c.unit,status,
      change:null,price:status !== "unavailable" && q ? q.price : null,
      observedAt:status !== "unavailable" && q ? q.sourceTimestamp : null,start,end,reason:""};
    if (!q || status === "unavailable") return {...base,reason:"No valid observed quote"};
    if (period === "daily") {
      const change = simpleReturn(q.previousClose,q.price);
      return {...base,change,reason:change===null?"Previous close missing or nonpositive":status==="stale"?"Last-known quote; excluded from rankings":"Quote versus previous close"};
    }
    const a = history.find(p=>p.timestamp===start),b=history.find(p=>p.timestamp===end);
    const change = a && b ? simpleReturn(a.price,b.price) : null;
    const effectiveStatus = oldEnd ? "stale" : status;
    return {...base,status:effectiveStatus,change,
      reason:change===null?"Insufficient history or invalid common endpoints":oldEnd?"Historical end date older than five days":status==="stale"?"Last-known quote; excluded from rankings":"Matched daily-bar endpoints"};
  });
  return {tiles,start,end};
}
export function summarizeMarket(tiles: PerformanceTile[], category: "all"|Sector = "all") {
  const selected=tiles.filter(t=>category==="all"||t.category===category);
  const eligible=selected.filter((t):t is PerformanceTile & {change:number}=>t.status==="provider"&&t.change!==null&&Number.isFinite(t.change));
  const gainers=eligible.filter(t=>t.change>0).sort((a,b)=>b.change-a.change||a.id.localeCompare(b.id));
  const losers=eligible.filter(t=>t.change<0).sort((a,b)=>a.change-b.change||a.id.localeCompare(b.id));
  const sectors=(["energy","metals"] as const).map(sector=>{
    const group=eligible.filter(t=>t.category===sector);
    return {sector,count:group.length,total:selected.filter(t=>t.category===sector).length,
      average:group.length?group.reduce((a,t)=>a+t.change,0)/group.length:null};
  }).filter(s=>s.total>0);
  return {selected,eligible:eligible.length,total:selected.length,gainers,losers,
    unchanged:eligible.length-gainers.length-losers.length,
    stale:selected.filter(t=>t.status==="stale").length,
    excluded:selected.length-eligible.length,sectors};
}
export function heatTone(tile: PerformanceTile): string {
  if(tile.status!=="provider"||tile.change===null||!Number.isFinite(tile.change))return "muted";
  if(tile.change===0)return "flat";
  const strength=Math.abs(tile.change)>=3?"strong":Math.abs(tile.change)>=1?"medium":"soft";
  return (tile.change>0?"up":"down")+"-"+strength;
}
