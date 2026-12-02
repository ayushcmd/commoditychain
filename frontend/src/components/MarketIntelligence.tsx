"use client";

import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import type {CommodityQuote} from "@/types";
import {marketIntelligence,type IntelligenceRange} from "@/lib/marketIntelligence";
import type {Sector} from "@/lib/marketPerformance";

const names={energy:"Energy",metals:"Metals"};
const colors={energy:"#F07B00",metals:"#3B82F6"};
const pct=(v:number|null,signed=true)=>v===null?"—":(signed&&v>0?"+":"")+v.toFixed(2)+"%";
const tone=(v:number|null)=>v===null||v===0?"var(--text-1)":v>0?"var(--up)":"var(--dn)";
type Sort="performance"|"volatility"|"drawdown"|"name";
export function MarketIntelligence({records,loading}:{records:CommodityQuote[];loading:boolean}){
  const [range,setRange]=useState<IntelligenceRange>(30);
  const [sector,setSector]=useState<"all"|Sector>("all");
  const [sort,setSort]=useState<Sort>("performance");
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(id);},[]);
  const result=useMemo(()=>marketIntelligence(records,range,sector,now),[records,range,sector,now]);
  const rows=[...result.rows].sort((a,b)=>{
    if(a.reason!==null&&b.reason===null)return 1;
    if(a.reason===null&&b.reason!==null)return -1;
    if(sort==="name")return a.name.localeCompare(b.name);
    const av=a[sort],bv=b[sort];
    return av===null||bv===null?a.name.localeCompare(b.name): (sort==="drawdown"?av-bv:bv-av)||a.name.localeCompare(b.name);
  });
  const series=result.sectors.filter(s=>s.index.length>0);
  const values=series.flatMap(s=>s.index);
  const min=Math.min(100,...values),max=Math.max(100,...values);
  const pad=Math.max((max-min)*.1,.5),lo=min-pad,hi=max+pad;
  const x=(i:number)=>48+i/(Math.max(2,result.dates.length)-1)*508;
  const y=(v:number)=>142-(v-lo)/(hi-lo)*124;
  const labelDate=(d:string)=>d.slice(5);
  return <section className="card intel-section" aria-labelledby="intel-title">
    <div className="heat-heading"><div><h2 id="intel-title">Market intelligence</h2><p>Comparable historical performance and observed risk · Yahoo Finance</p></div>
      <div className="heat-filters" role="group" aria-label="Historical analysis window">{([14,30] as const).map(d=><button type="button" key={d} aria-pressed={range===d} onClick={()=>setRange(d)}>{d} calendar days</button>)}</div></div>
    <div className="heat-filters" role="group" aria-label="Intelligence sector">{(["all","energy","metals"] as const).map(s=><button type="button" key={s} aria-pressed={sector===s} onClick={()=>setSector(s)}>{s==="all"?"All markets":names[s]}</button>)}</div>
    <p className="heat-note">Rebases each included commodity to 100 on the first exact shared observation date. Sector lines are fixed-cohort equal-initial-weight averages, not official indices. Returns are historical observations, not forecasts.</p>
    <div className="heat-summary">
      <div><span>Compared markets</span><strong>{result.included}/{result.total}</strong></div>
      <div><span>Shared observations</span><strong>{result.dates.length}</strong></div>
      <div><span>Highest observed volatility</span><strong className="intel-name">{result.highestVolatility?.name??"—"}</strong><small>{pct(result.highestVolatility?.volatility??null,false)}</small></div>
    </div>
    <p className="heat-note" role="status">{loading?"Loading quotes…":result.dates.length?`Common dates: ${result.dates[0]} → ${result.dates[result.dates.length-1]}. ${result.included} of ${result.total} markets included.`:"No comparable recent history (need at least six shared observations)."} Stale quotes, nonpositive history and insufficient data are excluded. Daily bars may include an unfinished session.</p>
    {series.length>0&&<div className="intel-chart">
      <svg viewBox="0 0 580 172" role="img" aria-label="Sector normalized historical performance chart" width="100%">
        {[lo,(lo+hi)/2,hi].map(v=><g key={v}><line x1="48" x2="556" y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".15"/><text x="42" y={y(v)+3} fontSize="9" fill="currentColor" textAnchor="end">{v.toFixed(1)}</text></g>)}
        <line x1="48" x2="556" y1={y(100)} y2={y(100)} stroke="currentColor" strokeDasharray="4 4" opacity=".45"/>
        {series.map(s=><polyline key={s.sector} points={s.index.map((v,i)=>x(i)+","+y(v)).join(" ")} fill="none" stroke={colors[s.sector]} strokeWidth="2.5" strokeDasharray={s.sector==="metals"?"6 3":undefined} strokeLinejoin="round" strokeLinecap="round"/>)}
        <text x="48" y="162" fontSize="10" fill="currentColor">{labelDate(result.dates[0])}</text>
        <text x="556" y="162" fontSize="10" fill="currentColor" textAnchor="end">{labelDate(result.dates[result.dates.length-1])}</text>
      </svg>
      <div className="intel-legend">{series.map(s=><div key={s.sector}><span style={{color:colors[s.sector]}}>{s.sector==="energy"?"━":"┄"} {names[s.sector]}</span><small>{s.count}/{s.total} markets</small><strong style={{color:tone(s.performance)}}>{pct(s.performance)}</strong></div>)}</div>
      <p className="heat-note">Horizontal spacing represents shared observation order, not elapsed time. Starting level = 100.</p>
    </div>}
    <div className="intel-table-heading"><h3>Commodity statistics</h3><label>Sort by <select value={sort} onChange={e=>setSort(e.target.value as Sort)}><option value="performance">Return</option><option value="volatility">Volatility</option><option value="drawdown">Drawdown</option><option value="name">Name</option></select></label></div>
    <div className="intel-table-wrap" tabIndex={0} role="region" aria-label="Scrollable commodity statistics"><table className="intel-table"><thead><tr><th>Commodity</th><th>Return</th><th>Interval volatility</th><th>Max drawdown</th><th>History coverage</th></tr></thead><tbody>
      {rows.map(r=><tr key={r.id}><th scope="row">{r.name}<small>{names[r.sector]}</small></th><td style={{color:tone(r.performance)}}>{pct(r.performance)}</td><td>{pct(r.volatility,false)}</td><td style={{color:tone(r.drawdown)}}>{pct(r.drawdown)}</td><td>{r.reason??result.dates.length+" shared / "+r.bars+" available"}</td></tr>)}
    </tbody></table></div>
    <p className="heat-note">Volatility = sample standard deviation of consecutive shared-observation percentage returns (not annualized; intervals may span multiple days). Drawdown = largest peak-to-later-trough decline within the shared window. Neither measures future risk. <Link href="/explorer">Explore individual charts</Link>.</p>
  </section>;
}
