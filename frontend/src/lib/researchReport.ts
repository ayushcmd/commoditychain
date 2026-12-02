import type { CommodityQuote, WatchlistItem } from "../types";
import { marketPerformance, summarizeMarket, type Sector } from "./marketPerformance";
import { marketIntelligence, type IntelligenceRange } from "./marketIntelligence";
import { summarizePortfolio } from "./portfolio";
import { PRESETS, presetShocks, stressPortfolio, type Preset } from "./portfolioStress";

export type ReportOptions={range:IntelligenceRange; sector:"all"|Sector; includePortfolio:boolean; preset:Preset};
export type PortfolioInput={items:WatchlistItem[];rejected:number;storageError:boolean;loaded:boolean};
export type ReportTable={title:string;note:string;columns:string[];rows:string[][]};
export type ResearchReport={schemaVersion:1;generatedAt:string;title:string;options:ReportOptions;summary:string[];tables:ReportTable[];limitations:string[]};
const pct=(v:number|null)=>v===null||!Number.isFinite(v)?"N/A":(v>0?"+":"")+v.toFixed(2)+"%";
const dollars=(v:number|null)=>v===null||!Number.isFinite(v)?"N/A":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(v);
const status={provider:"Provider",stale:"Stale / last known",unavailable:"Unavailable"};
const positionStatus={provider:"Provider",last_known:"Last known",unavailable:"Unavailable",unit_review:"Unit review required"};
export function buildReport(records:CommodityQuote[], options:ReportOptions, portfolio:PortfolioInput, now=Date.now()):ResearchReport {
  // The explicit snapshot action is the only place that calls this builder.
  const daily=marketPerformance(records,"daily",now);
  const summary=summarizeMarket(daily.tiles,options.sector);
  const history=marketIntelligence(records,options.range,options.sector,now);
  const dateRange=history.dates.length?history.dates[0]+" to "+history.dates[history.dates.length-1]:"No comparable shared dates";
  const tables:ReportTable[]=[
    {title:"Market observations",note:"USD per quoted unit; change versus provider previous close, not rolling 24 hours. Stale quotes shown but excluded from breadth.",columns:["Commodity","Unit","Observed mark","Change","Status","Source observation time (UTC)"],rows:summary.selected.map(t=>[t.name,t.unit,dollars(t.price),pct(t.change),status[t.status]+(t.status==="provider"&&t.change===null?" / change unavailable":""),t.observedAt?new Date(t.observedAt).toISOString():"N/A"])},
    {title:"Sector performance — previous close",note:"Equal-weight mean of eligible individual returns; not an official sector index.",columns:["Sector","Eligible / configured","Average change"],rows:summary.sectors.map(s=>[s.sector,s.count+"/"+s.total,pct(s.average)])},
    {title:"Historical comparison",note:dateRange+". At least six exact shared observations; stale and nonpositive histories excluded. Interval volatility is sample SD, not annualized; drawdown uses observed points only.",columns:["Commodity","Return","Interval volatility","Max drawdown","History coverage"],rows:history.rows.map(r=>[r.name,pct(r.performance),r.volatility===null?"N/A":r.volatility.toFixed(2)+"%",pct(r.drawdown),r.reason??history.dates.length+" shared / "+r.bars+" available"])},
    {title:"Normalized sector comparison",note:"Base 100 on first shared date; fixed cohort, equal initial weights. Daily provider bars may be unfinished.",columns:["Sector","Included / configured","Return"],rows:history.sectors.map(s=>[s.sector,s.count+"/"+s.total,pct(s.performance)])},
  ];
  const overview=[
    summary.eligible+"/"+summary.total+" markets eligible for previous-close comparison; "+summary.gainers.length+" advancing, "+summary.losers.length+" declining, "+summary.unchanged+" unchanged.",
    summary.stale+" stale marks; "+summary.excluded+" excluded from previous-close statistics.",
    history.included+"/"+history.total+" markets included in the "+options.range+"-calendar-day historical comparison; "+history.dates.length+" shared observations."
  ];
  const limitations=[
    "Source: Yahoo Finance provider observations through CommodityChain. Quotes may be delayed, stale or unavailable. The report creation time is not the observation time.",
    "The historical cohort is based on the selected scope and exact shared date labels; no missing prices are filled. Intervals may span multiple days. Results can change as observations or eligible markets change.",
    "EIA spot references, macroeconomic releases, forecasts, news and AI-generated opinions are not included. Spot and futures data are never substituted.",
    "Educational research snapshot only; not investment advice or a forecast. No guarantee of settlement prices or continuous availability."
  ];
  if(options.includePortfolio){
    if(!portfolio.loaded||portfolio.storageError)throw Error("Saved portfolio could not be read. Turn off portfolio inclusion or retry.");
    const unique=records.filter(q=>records.filter(r=>r.id===q.id).length===1);
    // Portfolio is all saved positions, independent of the market sector filter.
    const p=summarizePortfolio(portfolio.items,unique,now);
    const scenario=stressPortfolio(p.positions,presetShocks(options.preset,p.positions),false);
    const preset=PRESETS.find(x=>x.id===options.preset)!;
    overview.push("Hypothetical portfolio: "+p.pricedCount+"/"+p.totalCount+" valued; "+p.staleCount+" last-known marks included in valuation. Priced value "+dollars(p.value)+", PnL "+dollars(p.pnl)+", return "+pct(p.returnPct)+".");
    if(portfolio.rejected>0)overview.push(portfolio.rejected+" invalid saved records omitted by storage validation.");
    tables.push({title:"Hypothetical portfolio — private",note:"All saved positions, independent of market filter. Valuation uses priced subset only; last-known marks are labeled. Entry and quantity details are included only with explicit opt-in.",columns:["Commodity","Unit","Entry (USD)","Quantity","Mark (USD)","Value","PnL","Status / observation (UTC)"],rows:p.positions.map(r=>[r.name,r.status==="unit_review"?"Unconfirmed":r.unit,dollars(r.item.buyPrice),String(r.item.quantity),dollars(r.mark),dollars(r.value),dollars(r.pnl),positionStatus[r.status]+(r.observedAt?" / "+new Date(r.observedAt).toISOString():"")])});
    tables.push({title:"Illustrative stress scenario — "+preset.label,note:"Energy "+pct(preset.energy)+", metals "+pct(preset.metals)+". "+scenario.includedCount+"/"+scenario.totalCount+" included; stale marks excluded. Baseline "+dollars(scenario.baseline)+", scenario "+dollars(scenario.scenario)+", impact "+dollars(scenario.delta)+" ("+pct(scenario.changePct)+").",columns:["Commodity","Shock","Baseline","Scenario","Impact","Status"],rows:scenario.rows.map(r=>[r.name,pct(r.shock),dollars(r.baseline),dollars(r.scenario),dollars(r.delta),r.reason??"Included"])});
    limitations.push("Portfolio values are hypothetical long-only unit exposures, not actual futures holdings. No leverage, fees, taxes, FX, multipliers or rollover. Scenario presets are arbitrary, not calibrated. This file contains private browser-saved data if portfolio was included; review before sharing.");
  }
  return {schemaVersion:1,generatedAt:new Date(now).toISOString(),title:"CommodityChain research snapshot",options:{...options},summary:overview,tables,limitations};
}
export function escapeHtml(text:string):string{
  const entities:Record<string,string>={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
  return text.replace(/[&<>"']/g,c=>entities[c]);
}
/** Self-contained, no scripts, remote assets or active links. All data is escaped. */
export function renderReportHtml(report:ResearchReport):string{
  const e=escapeHtml;
  const table=(t:ReportTable)=>"<section><h2>"+e(t.title)+"</h2><p>"+e(t.note)+"</p><div class=\"table-wrap\"><table><thead><tr>"+t.columns.map(c=>"<th scope=\"col\">"+e(c)+"</th>").join("")+"</tr></thead><tbody>"+(t.rows.length?t.rows.map(r=>"<tr>"+r.map((c,i)=>i===0?"<th scope=\"row\">"+e(c)+"</th>":"<td>"+e(c)+"</td>").join("")+"</tr>").join(""):"<tr><td colspan=\""+t.columns.length+"\">No saved positions / observations in this section.</td></tr>")+"</tbody></table></div></section>";
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+e(report.title)+'</title><style>body{font:14px/1.55 system-ui,sans-serif;color:#20252d;background:white;margin:0 auto;max-width:1100px;padding:24px}h1{font-size:26px;margin:0;color:#16304c}h2{font-size:18px;margin:24px 0 6px;border-bottom:1px solid #cbd5e1;padding-bottom:5px}p,li{overflow-wrap:anywhere}.meta{color:#526273;font-size:12px}.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #d7dde5;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}thead th{background:#e9eef3}tbody th{font-weight:600}section{margin-bottom:20px} @media print{@page{size:A4 landscape;margin:12mm}body{padding:0;max-width:none;font-size:11px}h1{font-size:22px}h2{font-size:14px;break-after:avoid}p,li{font-size:10px}table{font-size:9px;table-layout:fixed}th,td{padding:4px}thead{display:table-header-group}tr{break-inside:avoid}.table-wrap{overflow:visible}} </style></head><body><header><h1>'+e(report.title)+'</h1><p class="meta">Generated '+e(report.generatedAt)+' (UTC) · '+e(report.options.sector)+' markets · '+report.options.range+' calendar days · '+(report.options.includePortfolio?'Includes private hypothetical portfolio':'Market data only')+'</p></header><h2>Summary</h2><ul>'+report.summary.map(s=>"<li>"+e(s)+"</li>").join("")+'</ul>'+report.tables.map(table).join("")+'<section><h2>Sources and limitations</h2><ul>'+report.limitations.map(s=>"<li>"+e(s)+"</li>").join("")+'</ul><p class="meta">CommodityChain · https://commoditychain.vercel.app/</p></section></body></html>';
}
