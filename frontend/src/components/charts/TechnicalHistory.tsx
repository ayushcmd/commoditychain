"use client";

import { useMemo,useState,useId } from "react";
import type { PricePoint } from "@/types";
import { technicalSeries,visibleIndices,seriesPath,MACD_PRESETS, type Series,type MacdPreset } from "@/lib/technicalIndicators";
import { formatPrice } from "@/lib/utils";

type Range="1W"|"1M";
type Line={label:string;values:Series;color:string;dash?:string};
const COLORS={price:"var(--text-1)",sma:"#D97706",ema:"#3984D9",rsi:"#B187E8",macd:"#3984D9",signal:"#D97706"};
const num=(v:number|null|undefined)=>v===null||v===undefined||!Number.isFinite(v)?"—":v.toFixed(2);

function Plot({title,history,indices,lines,active,onSelect,unit,bounds,guides=[],bars,height=200}:{
  title:string;history:PricePoint[];indices:number[];lines:Line[];active:number;onSelect:(index:number)=>void;
  unit:string;bounds?:[number,number];guides?:number[];bars?:Series;height?:number;
}){
  const uid=useId();
  const width=680,left=72,right=14,top=14,bottom=30;
  const w=width-left-right,h=height-top-bottom;
  const valid=[...lines.flatMap(l=>indices.map(i=>l.values[i])),...(bars?indices.map(i=>bars[i]):[])]
    .filter((v):v is number=>typeof v==="number"&&Number.isFinite(v));
  if(!valid.length) return <div className="tech-empty">{title}: insufficient observations in this displayed range.</div>;
  const lo=bounds?.[0]??Math.min(...valid,...guides),hi=bounds?.[1]??Math.max(...valid,...guides);
  const pad=bounds?0:(hi-lo===0?Math.max(Math.abs(hi)*.01,.01):(hi-lo)*.06);
  const min=lo-pad,max=hi+pad;
  const x=(i:number)=>left+(indices.length===1?w/2:(i-indices[0])*w/(indices.length-1));
  const y=(v:number)=>top+(max===min?h/2:(max-v)/(max-min)*h);
  const ticks=[max,(max+min)/2,min];
  const labels=[...new Set([indices[0],indices[Math.floor((indices.length-1)/2)],indices[indices.length-1]])];
  const column=Math.min(18,w/Math.max(indices.length,1)*.64);
  return <div className="tech-plot">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={uid}
      onClick={e=>{const rect=e.currentTarget.getBoundingClientRect();if(rect.width<=0)return;const pos=(e.clientX-rect.left)*width/rect.width;const index=Math.round((pos-left)/w*(indices.length-1));onSelect(indices[Math.min(indices.length-1,Math.max(0,index))]);}}>
      <title id={uid}>{title} over observed daily bars. Choose an observation using the date control below the charts.</title>
      {ticks.map((v,i)=><g key={i}><line x1={left} x2={width-right} y1={y(v)} y2={y(v)} stroke="var(--border-strong)"/>
        <text x={left-6} y={y(v)+4} textAnchor="end" fill="var(--text-2)" fontSize="11">{num(v)}</text></g>)}
      {guides.filter(v=>v>=min&&v<=max).map(v=><g key={v}><line x1={left} x2={width-right} y1={y(v)} y2={y(v)} stroke="var(--text-3)" strokeDasharray="5 5"/>
        <text x={width-right-3} y={y(v)-3} textAnchor="end" fill="var(--text-2)" fontSize="10">{v}</text></g>)}
      {bars&&indices.map(i=>{const v=bars[i];return v===null?null:<rect key={i} x={x(i)-column/2} y={Math.min(y(0),y(v))} width={column} height={Math.max(.8,Math.abs(y(v)-y(0)))} fill={v===0?"var(--text-3)":v>0?"var(--up)":"var(--down)"} opacity=".65"/>;})}
      {lines.map(l=><path key={l.label} d={seriesPath(l.values,indices,x,y)} fill="none" stroke={l.color} strokeWidth="2" strokeDasharray={l.dash} strokeLinejoin="round" strokeLinecap="round"/>)}
      {indices.includes(active)&&<line x1={x(active)} x2={x(active)} y1={top} y2={height-bottom} stroke="var(--text-3)" strokeDasharray="3 4"/>}
      {lines.map(l=>indices.includes(active)&&l.values[active]!==null?<circle key={l.label} cx={x(active)} cy={y(l.values[active]!)} r="3.5" fill={l.color} stroke="var(--bg-card)" strokeWidth="1"/>:null)}
      {labels.map((i,j)=><text key={i} x={x(i)} y={height-8} textAnchor={j===0?"start":j===labels.length-1?"end":"middle"} fontSize="11" fill="var(--text-2)">{history[i].timestamp.slice(5)}</text>)}
    </svg>
    <div className="tech-legend">{lines.map(l=><span key={l.label}><i style={{background:l.color}}/>{l.label}</span>)}{bars&&<span>Histogram</span>}<span>{unit}</span></div>
  </div>;
}

export function TechnicalHistory({history,currency,unit,isStale,range,onRange}:{
  history:PricePoint[];currency:string;unit:string;isStale:boolean;range:Range;onRange:(r:Range)=>void;
}){
  const [preset,setPreset]=useState<MacdPreset>("short");
  const [showSma,setShowSma]=useState(true),[showEma,setShowEma]=useState(true);
  const [showRsi,setShowRsi]=useState(true),[showMacd,setShowMacd]=useState(true);
  const [selectedDate,setSelectedDate]=useState<string|null>(null);
  const indices=visibleIndices(history,range);
  const selected=history.findIndex(p=>p.timestamp===selectedDate);
  const active=indices.includes(selected)?selected:indices[indices.length-1]??-1;
  const data=useMemo(()=>technicalSeries(history,preset),[history,preset]);
  const price=history.map(p=>p.price);
  const params=MACD_PRESETS[preset];
  const macdLabel=`MACD (${params.fast}, ${params.slow}, ${params.signal})`;
  const choose=(i:number)=>setSelectedDate(history[i]?.timestamp??null);
  const lines:Line[]=[{label:"Daily bar",values:price,color:COLORS.price}];
  if(showSma)lines.push({label:"SMA 10",values:data.sma,color:COLORS.sma,dash:"6 3"});
  if(showEma)lines.push({label:"EMA 10",values:data.ema,color:COLORS.ema});
  const summaries=[
    {label:"SMA 10",value:data.sma[active],min:10},
    {label:"EMA 10",value:data.ema[active],min:10},
    {label:"RSI 14",value:data.rsi[active],min:15},
    {label:macdLabel,value:data.line[active],min:params.slow},
    {label:"MACD signal",value:data.signal[active],min:params.slow+params.signal-1},
    {label:"MACD histogram",value:data.histogram[active],min:params.slow+params.signal-1},
  ];
  return <section className="card tech-section">
    <div className="tech-heading"><div><h2>Technical analysis</h2><p>Yahoo Finance daily bars · {history.length} available observations</p></div>
      <div className="tech-controls" aria-label="Displayed date range">{(["1W","1M"] as Range[]).map(r=><button type="button" key={r} aria-pressed={range===r} onClick={()=>{onRange(r);setSelectedDate(null);}}>{r}</button>)}</div></div>
    <p className="tech-note">{isStale?"Quote is stale; historical bars may also be out of date. ":""}Daily provider bars may include an unfinished session. Indicators use available observations (not calendar days), with no invented bars. Limited history affects EMA, RSI and MACD warm-up.</p>
    <div className="tech-controls" aria-label="Indicator visibility">
      {([{label:"SMA 10",value:showSma,set:setShowSma},{label:"EMA 10",value:showEma,set:setShowEma},{label:"RSI 14",value:showRsi,set:setShowRsi},{label:"MACD",value:showMacd,set:setShowMacd}]).map(t=><button key={t.label} type="button" aria-pressed={t.value} onClick={()=>t.set(!t.value)}>{t.label}</button>)}
    </div>
    <label className="tech-preset">MACD periods <select value={preset} onChange={e=>setPreset(e.target.value==="standard"?"standard":"short")}><option value="short">5 / 10 / 4 — shorter, nonstandard</option><option value="standard">12 / 26 / 9 — standard</option></select></label>
    {active<0?<p className="tech-empty">No valid dated observations in this range. No indicators can be calculated.</p>:<>
      <div className="tech-readout"><span>Observation {history[active].timestamp}</span><strong>{formatPrice(history[active].price,currency)} {unit}</strong></div>
      <Plot title="Price and moving averages" history={history} indices={indices} lines={lines} active={active} onSelect={choose} unit={currency+" "+unit} height={230}/>
      {showRsi&&<><h3>Relative strength index · 14</h3><Plot title="RSI (14)" history={history} indices={indices} lines={[{label:"RSI",values:data.rsi,color:COLORS.rsi}]} active={active} onSelect={choose} unit="0–100" bounds={[0,100]} guides={[30,70]} height={150}/></>}
      {showMacd&&<><h3>{macdLabel}</h3><Plot title={macdLabel} history={history} indices={indices} lines={[{label:"MACD",values:data.line,color:COLORS.macd},{label:"Signal",values:data.signal,color:COLORS.signal,dash:"6 3"}]} bars={data.histogram} active={active} onSelect={choose} unit={currency+" "+unit} guides={[0]} height={170}/></>}
      <label className="tech-scrub">Inspect observation <span>{history[active].timestamp}</span>
        <input aria-label="Select historical observation" aria-valuetext={history[active].timestamp} type="range" min="0" max={indices.length-1} step="1" value={indices.indexOf(active)} disabled={indices.length<2} onChange={e=>choose(indices[Number(e.target.value)])}/>
      </label>
      <div className="tech-grid">{summaries.map(s=><div key={s.label}><span>{s.label}</span><strong>{num(s.value)}</strong><small>{s.value===null||s.value===undefined?`Needs ${s.min} observations; ${active+1} at selected date`:"At selected observation"}</small></div>)}</div>
    </>}
    <p className="tech-note">SMA averages the last ten observations; EMA weights recent observations more. RSI measures gains versus losses (30/70 reference levels, not automatic trade signals). MACD compares fast and slow EMAs; the signal and histogram need additional history. Charts use equally spaced observations, not calendar spacing. Educational indicators only, not forecasts or trading recommendations.</p>
  </section>;
}
