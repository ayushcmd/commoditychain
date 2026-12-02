"use client";

import { useState } from "react";
import type { PositionValue } from "@/lib/portfolio";
import { PRESETS, presetShocks, stressPortfolio, SHOCK_MIN, SHOCK_MAX, type Shocks, type Preset } from "@/lib/portfolioStress";
import { formatPrice, formatChange, formatPercent } from "@/lib/utils";

const amount=(n:number|null)=>n===null?"—":formatPrice(n);
const signed=(n:number|null)=>n===null?"—":formatChange(n);
const pct=(n:number|null)=>n===null?"—":formatPercent(n);
const tone=(n:number|null)=>n===null||n===0?"var(--text-1)":n>0?"var(--up)":"var(--down)";
const names={energy:"Energy",metals:"Metals"};

export function PortfolioStress({positions,loaded}:{positions:PositionValue[];loaded:boolean}){
  const [shocks,setShocks]=useState<Shocks>({});
  const [preset,setPreset]=useState<Preset|"custom">("base");
  const [includeLastKnown,setIncludeLastKnown]=useState(false);
  // Newly added positions start at zero shock in custom mode; preset mode applies to all saved positions.
  const activeShocks=preset==="custom"?shocks:presetShocks(preset,positions);
  const result=stressPortfolio(positions,activeShocks,includeLastKnown);
  const max=Math.max(result.baseline??0,result.scenario??0);
  const changeShock=(id:string,v:number)=>{setShocks({...activeShocks,[id]:v});setPreset("custom");};
  const choosePreset=(id:Preset)=>{setPreset(id);setShocks({});};
  return <section className="card portfolio-section stress-section" aria-labelledby="stress-heading">
    <div className="portfolio-heading"><div><h2 id="stress-heading">Portfolio stress testing</h2><p className="portfolio-note">Hypothetical instantaneous price shocks · USD · no transactions</p></div>
      <span className="stress-label">Scenario, not forecast</span></div>
    <p className="portfolio-note">Applies independent percentage changes to the observed marks of your hypothetical long positions. Quantities stay fixed. No probabilities, future prices, leverage, fees, tax, FX, futures contract multipliers or rollover are modeled.</p>
    {!loaded?<p role="status" className="portfolio-note">Loading saved positions…</p>:positions.length===0?<p className="portfolio-note">Add a hypothetical position above to run a scenario.</p>:<>
      <div className="stress-presets" role="group" aria-label="Illustrative scenario presets">
        {PRESETS.map(p=><button type="button" key={p.id} aria-pressed={preset===p.id} onClick={()=>choosePreset(p.id)}>{p.label}<small>Energy {formatPercent(p.energy)} · metals {formatPercent(p.metals)}</small></button>)}
      </div>
      <p className="portfolio-note">Presets are arbitrary examples, not historical calibrations. Adjust each commodity below for a custom scenario.</p>
      <label className="stress-check"><input type="checkbox" checked={includeLastKnown} onChange={e=>setIncludeLastKnown(e.target.checked)}/> Include last-known / stale marks in the scenario</label>
      <div className="stress-sliders">
        {result.rows.map(r=><div className="stress-slider" key={r.id}>
          <label htmlFor={"stress-"+r.id}><span>{r.name}</span><strong style={{color:tone(r.shock)}}>{pct(r.shock)}</strong></label>
          <input id={"stress-"+r.id} aria-label={r.name+" hypothetical price shock"} type="range" min={SHOCK_MIN} max={SHOCK_MAX} step={1} value={r.shock??0} onChange={e=>changeShock(r.id,Number(e.target.value))}/>
          <div className="stress-range"><span>−100%</span><span>0%</span><span>+100%</span></div>
          <p className="portfolio-note">{r.reason??(r.status==="last_known"?"Last-known quote included":"Provider quote included")}{r.observedAt&&" · "+new Date(r.observedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST"}</p>
        </div>)}
      </div>
      <p className="portfolio-note" role="status">{result.includedCount}/{result.totalCount} saved positions included. {result.excludedCount>0?"Partial scenario: excluded positions are not counted as zero. ":""}{result.staleCount>0?result.staleCount+" last-known mark(s) included; estimates may be outdated. ":""}{result.includedCount===0?"No eligible baseline; scenario totals unavailable.":""}</p>
      <div className="portfolio-grid">
        {[{label:"Included baseline value",v:amount(result.baseline)},{label:"Hypothetical shocked value",v:amount(result.scenario)},{label:"Scenario gain / loss vs mark",v:signed(result.delta),color:tone(result.delta)},{label:"Change vs included baseline",v:pct(result.changePct),color:tone(result.changePct)},{label:"Included entry cost",v:amount(result.cost)},{label:"Scenario PnL vs entry cost",v:signed(result.scenarioPnl),color:tone(result.scenarioPnl)}].map(x=><div key={x.label} className="stress-stat"><span className="portfolio-label">{x.label}</span><strong className="mono" style={{color:x.color??"var(--text-1)"}}>{x.v}</strong></div>)}
      </div>
      {result.includedCount>0&&<>
        <h3 className="stress-subheading">Before and after valuation</h3>
        {[{label:"Baseline",value:result.baseline!,color:"var(--text-2)"},{label:"Scenario",value:result.scenario!,color:result.delta!<0?"var(--down)":result.delta!>0?"var(--up)":"var(--text-2)"}].map(b=><div key={b.label} className="stress-bar-row"><span>{b.label}</span><div className="portfolio-track" aria-hidden="true"><div style={{width:(max>0?b.value/max*100:0)+"%",background:b.color}}/></div><strong className="mono">{amount(b.value)}</strong></div>)}
        <h3 className="stress-subheading">Sector exposure and scenario impact</h3>
        <div className="table-scroll"><table className="stress-table"><thead><tr><th>Sector</th><th>Included</th><th>Baseline share</th><th>Baseline</th><th>Scenario</th><th>Impact</th></tr></thead><tbody>
          {result.sectors.filter(s=>s.total>0).map(s=><tr key={s.sector}><th scope="row">{names[s.sector]}</th><td>{s.count}/{s.total}</td><td>{s.share===null?"—":s.share.toFixed(1)+"%"}</td><td>{amount(s.baseline)}</td><td>{amount(s.scenario)}</td><td style={{color:tone(s.delta)}}>{signed(s.delta)}</td></tr>)}
        </tbody></table></div>
        <h3 className="stress-subheading">Position contributions</h3>
        <p className="portfolio-note">Sorted by absolute dollar impact. Impacts are signed contributions to this scenario, not statistical risk estimates.</p>
        <div className="table-scroll"><table className="stress-table"><thead><tr><th>Commodity</th><th>Shock</th><th>Hypothetical mark</th><th>Baseline</th><th>Scenario</th><th>Impact</th></tr></thead><tbody>
          {result.impact.map(r=><tr key={r.id}><th scope="row">{r.name}{r.status==="last_known"&&<small>Last-known</small>}</th><td>{pct(r.shock)}</td><td>{amount(r.scenarioMark)}<small>{r.unit}</small></td><td>{amount(r.baseline)}</td><td>{amount(r.scenario)}</td><td style={{color:tone(r.delta)}}>{signed(r.delta)}</td></tr>)}
        </tbody></table></div>
      </>}
      <p className="portfolio-note">Scenario changes are temporary and never alter your saved entry prices or quantities. Marks refresh with the existing price feed; this is a changing baseline, not a frozen backtest.</p>
    </>}
  </section>;
}
