import type { PricePoint } from "../types";

export type Series = (number | null)[];
export const MACD_PRESETS = {
  standard: {fast:12,slow:26,signal:9},
  short: {fast:5,slow:10,signal:4},
} as const;
export type MacdPreset = keyof typeof MACD_PRESETS;

/** Daily bars are exchange-date strings, not necessarily finalized closes.
 * Reject malformed, future or duplicate dates rather than interpolating.
 */
export function normalizeHistory(history: PricePoint[], now = Date.now()): PricePoint[] {
  if (!Array.isArray(history) || !Number.isFinite(now)) return [];
  const today = new Date(now).toISOString().slice(0,10);
  const seen = new Set<string>();
  const sorted: PricePoint[] = [];
  for (const p of history) {
    if (!p || typeof p.timestamp !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.timestamp) ||
        p.timestamp > today || typeof p.price !== "number" || !Number.isFinite(p.price) ||
        Math.abs(p.price) > 1e12 || seen.has(p.timestamp)) return [];
    const t = Date.parse(p.timestamp + "T00:00:00Z");
    if (!Number.isFinite(t) || new Date(t).toISOString().slice(0,10) !== p.timestamp) return [];
    seen.add(p.timestamp);
    sorted.push({timestamp:p.timestamp,price:p.price});
  }
  return sorted.sort((a,b)=>a.timestamp.localeCompare(b.timestamp));
}

function validPeriod(n:number) { return Number.isInteger(n) && n > 0; }

export function sma(values:number[], period:number): Series {
  const out:Series = values.map(()=>null);
  if (!validPeriod(period) || !values.every(Number.isFinite)) return out;
  for (let i=period-1;i<values.length;i++) {
    out[i]=values.slice(i-period+1,i+1).reduce((a,b)=>a+b,0)/period;
  }
  return out;
}

// EMA seeded with the first full SMA; no result before its warm-up.
export function ema(values:number[], period:number): Series {
  const out:Series = values.map(()=>null);
  if (!validPeriod(period) || values.length<period || !values.every(Number.isFinite)) return out;
  const alpha=2/(period+1);
  let previous=values.slice(0,period).reduce((a,b)=>a+b,0)/period;
  out[period-1]=previous;
  for(let i=period;i<values.length;i++){
    previous=alpha*values[i]+(1-alpha)*previous;
    out[i]=previous;
  }
  return out;
}

// Wilder RSI: seed with n price differences, then use 1/n smoothing.
// Flat series uses the explicitly documented neutral convention of 50.
export function rsi(values:number[], period=14): Series {
  const out:Series=values.map(()=>null);
  if (!validPeriod(period)||values.length<=period||!values.every(Number.isFinite)) return out;
  let gain=0,loss=0;
  const result=()=>loss===0 ? (gain===0?50:100) : 100-100/(1+gain/loss);
  for(let i=1;i<=period;i++){
    const delta=values[i]-values[i-1];
    gain+=Math.max(delta,0); loss+=Math.max(-delta,0);
  }
  gain/=period;loss/=period;
  out[period]=result();
  for(let i=period+1;i<values.length;i++){
    const delta=values[i]-values[i-1];
    gain=(gain*(period-1)+Math.max(delta,0))/period;
    loss=(loss*(period-1)+Math.max(-delta,0))/period;
    out[i]=result();
  }
  return out;
}

export function macd(values:number[], fast=12, slow=26, signalPeriod=9) {
  const line:Series=values.map(()=>null), signal:Series=values.map(()=>null), histogram:Series=values.map(()=>null);
  if(!validPeriod(fast)||!validPeriod(slow)||!validPeriod(signalPeriod)||fast>=slow) return {line,signal,histogram};
  const f=ema(values,fast),s=ema(values,slow);
  for(let i=slow-1;i<values.length;i++){
    if(f[i]!==null && s[i]!==null) line[i]=f[i]!-s[i]!;
  }
  const valid=line.slice(slow-1);
  if(valid.length && valid.every((n):n is number=>n!==null)){
    const sig=ema(valid,signalPeriod);
    for(let j=0;j<sig.length;j++){
      const i=j+slow-1;
      signal[i]=sig[j];
      if(sig[j]!==null) histogram[i]=line[i]!-sig[j]!;
    }
  }
  return {line,signal,histogram};
}

export function technicalSeries(history:PricePoint[], preset:MacdPreset) {
  const v=history.map(p=>p.price);
  const {fast,slow,signal}=MACD_PRESETS[preset];
  return {sma:sma(v,10),ema:ema(v,10),rsi:rsi(v,14),...macd(v,fast,slow,signal)};
}

/** Compute over all available history before applying calendar display range. */
export function visibleIndices(history:PricePoint[], range:"1W"|"1M", now=Date.now()) {
  const days=range==="1W"?7:30;
  const cutoff=new Date(now-(days-1)*86400000).toISOString().slice(0,10);
  return history.flatMap((p,i)=>p.timestamp>=cutoff?[i]:[]);
}

/** SVG points use observation index spacing. Nulls break the line. */
export function seriesPath(values:Series, indices:number[], x:(i:number)=>number,y:(v:number)=>number) {
  let path="", connected=false;
  for(const i of indices){
    const v=values[i];
    if(v===null || !Number.isFinite(v)){connected=false;continue;}
    path+=(connected?"L":"M")+x(i).toFixed(2)+","+y(v!).toFixed(2)+" ";
    connected=true;
  }
  return path.trim();
}
