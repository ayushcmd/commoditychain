"use client";

import { useState } from "react";
import {Topbar} from "@/components/Topbar";
import {usePrices} from "@/hooks/usePrices";
import {useWatchlist} from "@/hooks/useWatchlist";
import {buildReport,renderReportHtml,type ResearchReport,type ReportOptions} from "@/lib/researchReport";
import {PRESETS,type Preset} from "@/lib/portfolioStress";
import type {Sector} from "@/lib/marketPerformance";
import type {IntelligenceRange} from "@/lib/marketIntelligence";

export default function ReportsPage(){
  const {records,loading,isConnected,lastUpdated,priceNotice}=usePrices();
  const portfolio=useWatchlist();
  const [options,setOptions]=useState<ReportOptions>({range:30,sector:"all",includePortfolio:false,preset:"decline"});
  const [report,setReport]=useState<ResearchReport|null>(null);
  const [error,setError]=useState("");
  function change(next:Partial<ReportOptions>){setOptions(o=>({...o,...next}));setReport(null);setError("");}
  function generate(){
    try{setReport(buildReport(records,options,portfolio));setError("");}
    catch(e){setReport(null);setError(e instanceof Error?e.message:"Report generation failed.");}
  }
  function download(format:"html"|"json"){
    if(!report)return;
    let href:string|undefined;
    try{
      const body=format==="html"?renderReportHtml(report):JSON.stringify(report,null,2);
      href=URL.createObjectURL(new Blob([body],{type:format==="html"?"text/html;charset=utf-8":"application/json"}));
      const a=document.createElement("a");
      try{a.href=href;a.download="commoditychain-research-"+report.generatedAt.slice(0,10)+"."+format;document.body.appendChild(a);a.click();}
      finally{a.remove();}
      setError("");
    }catch{setError("Download could not start. Try again.");}
    finally{if(href){const url=href;setTimeout(()=>URL.revokeObjectURL(url),1000);}}
  }
  return <>
    <Topbar title="Research reports" subtitle="Frozen, local research snapshots" isConnected={isConnected} lastUpdated={lastUpdated} priceNotice={priceNotice}/>
    <main className="app-content report-page">
      <h1>Research report generator</h1>
      <p className="heat-note">Create a timestamped market snapshot from the existing quote feed. Choose your scope, preview, then download a self-contained HTML report or structured JSON. For PDF, open the downloaded HTML and use your browser's Print / Save as PDF.</p>
      <section className="card report-section" aria-label="Report settings">
        <div className="calendar-controls">
          <label>Market scope<select value={options.sector} onChange={e=>change({sector:e.target.value as "all"|Sector})}><option value="all">All markets</option><option value="energy">Energy</option><option value="metals">Metals</option></select></label>
          <label>Historical window<select value={options.range} onChange={e=>change({range:Number(e.target.value) as IntelligenceRange})}><option value={14}>14 calendar days</option><option value={30}>30 calendar days</option></select></label>
        </div>
        <label className="stress-check"><input type="checkbox" checked={options.includePortfolio} onChange={e=>change({includePortfolio:e.target.checked})}/> Include my hypothetical saved portfolio (private)</label>
        {options.includePortfolio&&<><p className="heat-note">Includes all saved positions, including entry prices and quantities, regardless of market scope. Generated locally; no portfolio data is uploaded. Check the file before sharing.</p>
          <div className="calendar-controls"><label>Illustrative stress preset<select value={options.preset} onChange={e=>change({preset:e.target.value as Preset})}>{PRESETS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label></div>
          {portfolio.storageError&&<p role="alert" className="heat-note">Saved portfolio unavailable. Disable inclusion or check browser storage.</p>}
        </>}
        <div className="report-actions">
          <button className="portfolio-primary" type="button" disabled={loading||(options.includePortfolio&&(!portfolio.loaded||portfolio.storageError))} onClick={generate}>{report?"Regenerate snapshot":"Generate report"}</button>
          <button className="portfolio-link" type="button" disabled={!report} onClick={()=>download("html")}>Download HTML</button>
          <button className="portfolio-link" type="button" disabled={!report} onClick={()=>download("json")}>Download JSON</button>
        </div>
        {loading&&<p role="status" className="heat-note">Waiting for initial quote request.</p>}
        {error&&<p role="alert" className="heat-note">{error}</p>}
      </section>
      {report?<section className="card report-section">
        <div className="heat-heading"><div><h2>Report preview</h2><p>Frozen at {new Date(report.generatedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST · {report.options.includePortfolio?"Private portfolio included":"Market only"}</p></div></div>
        <p className="heat-note">This preview and both downloads use the same frozen snapshot. Regenerate to use newer quotes. Missing data remains explicitly unavailable.</p>
        <iframe className="report-preview" title="Frozen research report preview" sandbox="" referrerPolicy="no-referrer" srcDoc={renderReportHtml(report)}/>
      </section>:<section className="card report-section"><p className="heat-note">Choose settings and generate a report to preview it. No file is created until you request a download.</p></section>}
    </main>
  </>;
}
