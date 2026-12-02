import type { CommodityQuote } from "../types";
import { COMMODITIES_CONFIG } from "./constants";
import { quoteStatus, type Sector } from "./marketPerformance";
import { normalizeHistory } from "./technicalIndicators";

export type IntelligenceRange = 14 | 30;
export const MIN_COMMON_BARS = 6;
const DAY = 86400000;

type Candidate = {
  id: string; name: string; sector: Sector; color: string;
  reason: string | null; history: Map<string, number>; observedAt: string | null;
};
export type IntelligenceRow = {
  id: string; name: string; sector: Sector; color: string; observedAt: string | null;
  reason: string | null; bars: number; performance: number | null;
  volatility: number | null; drawdown: number | null; index: number[];
};

/** Sample SD of simple returns, in percent, without annualizing. */
export function returnVolatility(prices: number[]): number | null {
  if (prices.length < MIN_COMMON_BARS || !prices.every(p=>Number.isFinite(p)&&p>0)) return null;
  const returns = prices.slice(1).map((p,i)=>(p/prices[i]-1)*100);
  if (!returns.every(Number.isFinite)) return null;
  const mean=returns.reduce((a,b)=>a+b,0)/returns.length;
  const v=Math.sqrt(returns.reduce((a,r)=>a+(r-mean)**2,0)/(returns.length-1));
  return Number.isFinite(v)?v:null;
}
/** Largest peak-to-subsequent-trough decline within the supplied observations. */
export function maxDrawdown(prices: number[]): number | null {
  if(prices.length<2||!prices.every(p=>Number.isFinite(p)&&p>0))return null;
  let peak=prices[0],worst=0;
  for(const p of prices){peak=Math.max(peak,p);worst=Math.min(worst,(p/peak-1)*100);}
  return worst;
}

export function marketIntelligence(records: CommodityQuote[], range: IntelligenceRange, sector: "all"|Sector, now=Date.now()) {
  const cutoff = new Date(now-(range-1)*DAY).toISOString().slice(0,10);
  const candidates: Candidate[] = COMMODITIES_CONFIG.filter(c=>sector==="all"||c.category===sector).map(c=>{
    const matches=records.filter(q=>q.id===c.id);
    const q=matches.length===1&&matches[0].unit===c.unit&&matches[0].category===c.category?matches[0]:undefined;
    const status=quoteStatus(q,now);
    const base={id:c.id,name:c.name,sector:c.category,color:c.color,observedAt:status!=="unavailable"&&q?q.sourceTimestamp:null};
    const history=new Map<string,number>();
    let reason:string|null=null;
    if(status==="unavailable"||!q)reason="No valid provider quote";
    else if(status==="stale")reason="Stale quote";
    else {
      const points=normalizeHistory(q.history,now).filter(p=>p.timestamp>=cutoff);
      if(points.length<MIN_COMMON_BARS)reason="Fewer than six observations";
      else if(points.some(p=>p.price<=0))reason="Nonpositive historical mark";
      else if(now-Date.parse(points[points.length-1].timestamp+"T00:00:00Z")>5*DAY)reason="Historical end older than five days";
      else for(const p of points)history.set(p.timestamp,p.price);
    }
    return {...base,reason,history};
  });
  const eligible=candidates.filter(c=>c.reason===null);
  // Fixed cohort: all included markets must have the exact same observed date labels.
  // Never forward fill, silently drop a sparse market, or change constituents along the path.
  const dates=eligible.length?[...eligible[0].history.keys()].filter(d=>eligible.every(c=>c.history.has(d))).sort():[];
  const commonReady=dates.length>=MIN_COMMON_BARS&&now-Date.parse(dates[dates.length-1]+"T00:00:00Z")<=5*DAY;
  const rows:IntelligenceRow[]=candidates.map(c=>{
    const base={id:c.id,name:c.name,sector:c.sector,color:c.color,observedAt:c.observedAt,bars:c.history.size};
    const empty={...base,performance:null,volatility:null,drawdown:null,index:[] as number[]};
    if(c.reason!==null)return {...empty,reason:c.reason};
    if(!commonReady)return {...empty,reason:"Insufficient or old shared dates"};
    const prices=dates.map(d=>c.history.get(d)!);
    const index=prices.map(p=>p/prices[0]*100);
    const volatility=returnVolatility(prices);
    if(!index.every(Number.isFinite)||volatility===null)return {...empty,reason:"Invalid return calculation"};
    return {...base,reason:null,index,performance:index[index.length-1]-100,volatility,drawdown:maxDrawdown(prices)};
  });
  const included=rows.filter(r=>r.reason===null);
  const sectors=(["energy","metals"] as const).map(s=>{
    const group=included.filter(r=>r.sector===s);
    const index=group.length?dates.map((_,i)=>group.reduce((a,r)=>a+r.index[i],0)/group.length):[];
    return {sector:s,count:group.length,total:rows.filter(r=>r.sector===s).length,index,
      performance:index.length?index[index.length-1]-100:null};
  }).filter(s=>s.total>0);
  return {dates:commonReady&&included.length?dates:[],rows,sectors,total:rows.length,included:included.length,
    commonCount:dates.length,cutoff,highestVolatility:[...included].sort((a,b)=>b.volatility!-a.volatility!||a.id.localeCompare(b.id))[0]??null};
}
