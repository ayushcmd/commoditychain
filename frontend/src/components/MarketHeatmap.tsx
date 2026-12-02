"use client";

import {useEffect,useMemo,useState} from "react";
import type {CommodityQuote} from "@/types";
import {marketPerformance,summarizeMarket,heatTone,type PerformancePeriod,type Sector} from "@/lib/marketPerformance";
import {formatPrice} from "@/lib/utils";

const PERIODS: {id:PerformancePeriod;label:string}[]=[{id:"daily",label:"Vs previous close"},{id:"5bars",label:"5 date intervals"},{id:"10bars",label:"10 date intervals"}];
const percent=(n:number|null)=>n===null?"—":(n>0?"+":"")+n.toFixed(2)+"%";
const tone=(n:number|null)=>n===null||n===0?"var(--text-1)":n>0?"var(--up)":"var(--dn)";
const names={energy:"Energy",metals:"Metals"};

export function MarketHeatmap({records,loading}:{records:CommodityQuote[];loading:boolean}){
  const [period,setPeriod]=useState<PerformancePeriod>("daily");
  const [sector,setSector]=useState<"all"|Sector>("all");
  const [selected,setSelected]=useState<string|null>(null);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(id);},[]);
  const performance=useMemo(()=>marketPerformance(records,period,now),[records,period,now]);
  const summary=useMemo(()=>summarizeMarket(performance.tiles,sector),[performance,sector]);
  const detail=summary.selected.find(t=>t.id===selected)??summary.selected[0];
  const label=PERIODS.find(p=>p.id===period)!.label;
  return <section className="card heat-section" aria-labelledby="heatmap-title">
    <div className="heat-heading"><div><h2 id="heatmap-title">Market heatmap</h2><p>Observed performance · Yahoo Finance</p></div>
      <div className="heat-filters" role="group" aria-label="Performance period">{PERIODS.map(p=><button type="button" key={p.id} aria-pressed={period===p.id} onClick={()=>setPeriod(p.id)}>{p.label}</button>)}</div>
    </div>
    <div className="heat-filters" role="group" aria-label="Market sector">{(["all","energy","metals"] as const).map(s=><button key={s} type="button" aria-pressed={s===sector} onClick={()=>{setSector(s);setSelected(null);}}>{s==="all"?"All markets":names[s]}</button>)}</div>
    <p className="heat-note">{period==="daily"?"Price versus provider previous close; not a rolling 24-hour return.":performance.start&&performance.end?`Common daily-bar endpoints: ${performance.start} → ${performance.end}. Missing exact endpoints are excluded.`:"Not enough shared date labels for this period."} Historical daily bars may include an unfinished session; no missing prices are filled.</p>
    <div className="heat-grid">{summary.selected.map(t=><button key={t.id} type="button" aria-pressed={detail?.id===t.id}
      className={`heat-tile heat-${heatTone(t)}`} onClick={()=>setSelected(t.id)}>
      <span>{t.name}</span><strong>{percent(t.change)}</strong>
      <small>{t.status==="stale"?"Stale · excluded":t.status==="unavailable"?"Unavailable":t.change===null?"Insufficient data":"Provider"}</small>
    </button>)}</div>
    <div className="heat-scale"><span>Decline</span>{["down-strong","down-medium","down-soft","flat","up-soft","up-medium","up-strong"].map(t=><i key={t} className={"heat-"+t}/>)}<span>Gain</span><span>Gray = excluded</span></div>
    <div className="heat-summary">
      <div><span>Ranked coverage</span><strong>{summary.eligible}/{summary.total}</strong></div>
      <div><span>Advancing</span><strong style={{color:"var(--up)"}}>{summary.gainers.length}</strong></div>
      <div><span>Declining</span><strong style={{color:"var(--dn)"}}>{summary.losers.length}</strong></div>
      <div><span>Unchanged</span><strong>{summary.unchanged}</strong></div>
    </div>
    <p className="heat-note" role="status">{loading?"Loading quote records.":summary.eligible===0?"No eligible fresh provider observations for ranking.":`${summary.eligible} eligible observations; ${summary.excluded} excluded (${summary.stale} stale).`} Rankings exclude quotes older than 30 minutes or explicitly stale. Provider data may still be delayed.</p>
    <div className="heat-details-grid">
      <div className="heat-panel"><h3>Sector performance</h3><p className="heat-note">Equal-weight mean of eligible percentage returns, not a sector index.</p>
        {summary.sectors.map(s=><div className="heat-row" key={s.sector}><span>{names[s.sector]} <small>{s.count}/{s.total}</small></span><strong style={{color:tone(s.average)}}>{percent(s.average)}</strong></div>)}
      </div>
      <div className="heat-panel"><h3>Top gainers</h3>{summary.gainers.length?summary.gainers.slice(0,3).map(t=><button className="heat-row heat-row-button" key={t.id} onClick={()=>setSelected(t.id)}><span>{t.name}</span><strong style={{color:"var(--up)"}}>{percent(t.change)}</strong></button>):<p className="heat-note">No eligible gainers.</p>}</div>
      <div className="heat-panel"><h3>Top losers</h3>{summary.losers.length?summary.losers.slice(0,3).map(t=><button className="heat-row heat-row-button" key={t.id} onClick={()=>setSelected(t.id)}><span>{t.name}</span><strong style={{color:"var(--dn)"}}>{percent(t.change)}</strong></button>):<p className="heat-note">No eligible losers.</p>}</div>
    </div>
    {detail&&<div className="heat-panel heat-detail" aria-live="polite">
      <div className="heat-heading"><h3>{detail.name}</h3><strong style={{color:detail.status==="provider"?tone(detail.change):"var(--text-2)"}}>{percent(detail.change)}</strong></div>
      <p className="heat-note">{label} · {detail.reason}. {detail.status==="stale"?"Stale / last-known; not ranked.":""}</p>
      <p className="heat-note">Last observed quote: {formatPrice(detail.price)} {detail.unit}{detail.observedAt?" · "+new Date(detail.observedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST":""}</p>
      {detail.start&&detail.end&&<p className="heat-note">Comparison dates: {detail.start} → {detail.end}</p>}
    </div>}
  </section>;
}
