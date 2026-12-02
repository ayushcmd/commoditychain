"use client";

import {useEffect,useRef,useState} from "react";
import {API_BASE_URL} from "@/lib/constants";
import {requestJson} from "@/lib/http";
import {formatPrice} from "@/lib/utils";
import {parseReferenceFeed,type ReferenceRecord} from "@/lib/referencePrices";

export function ReferencePrices(){
  const [records,setRecords]=useState<ReferenceRecord[]|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function load(){
    if(pending.current)return;
    const c=new AbortController();pending.current=c;setLoading(true);setError("");setRecords(null);
    try{
      const raw=await requestJson<unknown>(API_BASE_URL+"/api/reference-prices",{signal:c.signal},45000);
      if(!c.signal.aborted)setRecords(parseReferenceFeed(raw));
    }catch(e){
      if(!c.signal.aborted)setError(e instanceof Error?e.message:"Reference prices unavailable.");
    }finally{
      if(pending.current===c){pending.current=null;if(!c.signal.aborted)setLoading(false);}
    }
  }
  return <section className="card reference-section">
    <div className="heat-heading"><div><h2>Official energy spot references</h2><p>U.S. Energy Information Administration (EIA) · daily observations</p></div>
      <button className="portfolio-link" type="button" disabled={loading} onClick={load}>{loading?"Loading…":records?"Refresh references":"Load reference prices"}</button></div>
    <p className="heat-note">Separate spot benchmarks, not the futures quotes above. Published daily data can lag market prices. These references do not feed portfolio values, alerts, correlation, indicators or simulations.</p>
    {error&&<p role="alert" className="heat-note">{error}</p>}
    {!records&&!loading&&!error&&<p className="heat-note">Optional on-demand data. No automatic upstream request until loaded.</p>}
    {records&&<div className="reference-grid">{records.map(r=><article key={r.id} className="heat-panel">
      <h3>{r.name}</h3><strong className="mono">{formatPrice(r.price)}</strong><p className="heat-note">USD {r.unit} · spot</p>
      <p className="heat-note">{r.status==="provider"?"Published reference":r.status==="stale"?"Stale / last known":"Unavailable"}{r.reason?" · "+r.reason.replaceAll("_"," "):""}</p>
      {r.observedOn&&<p className="heat-note">Observed {r.observedOn}<br/>Retrieved {r.fetchedAt&&new Date(r.fetchedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</p>}
      <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">Official EIA series</a>
    </article>)}</div>}
    <p className="heat-note"><a href="https://www.eia.gov/opendata/" target="_blank" rel="noopener noreferrer">EIA Open Data</a> · no endorsement implied. Reference feed requires server configuration.</p>
  </section>;
}
