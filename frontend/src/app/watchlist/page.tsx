"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { PortfolioStress } from "@/components/PortfolioStress";
import { usePrices } from "@/hooks/usePrices";
import { useWatchlist } from "@/hooks/useWatchlist";
import { COMMODITIES_CONFIG } from "@/lib/constants";
import { summarizePortfolio, positionConfig, validAmount, needsUnitReview } from "@/lib/portfolio";
import { formatPrice, formatPercent, formatChange } from "@/lib/utils";

const statusLabel = {provider:"Provider quote",last_known:"Last-known / stale",unavailable:"Quote unavailable",unit_review:"Confirm unit / currency"};
const amount = (n:number|null) => n===null ? "—" : formatPrice(n);
const signed = (n:number|null) => n===null ? "—" : formatChange(n);
const color = (n:number|null) => n===null || n===0 ? "var(--text-1)" : n>0 ? "var(--up)" : "var(--down)";

export default function WatchlistPage() {
  const { records,isConnected,lastUpdated,priceNotice } = usePrices();
  const { items,add,remove,loaded,storageError,rejected } = useWatchlist();
  const [selected,setSelected] = useState("gold");
  const [price,setPrice] = useState("");
  const [quantity,setQuantity] = useState("1");
  const [editing,setEditing] = useState(false);
  const [error,setError] = useState("");
  const [now,setNow] = useState(()=>Date.now());
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30000); return ()=>clearInterval(id);},[]);
  const portfolio=summarizePortfolio(items,records,now);
  const cfg=positionConfig(selected)!;
  const existing=items.find(i=>i.commodityId===selected);
  const partial=portfolio.pricedCount!==portfolio.totalCount;
  function select(id:string) {
    const item=items.find(i=>i.commodityId===id);
    setSelected(id);
    setEditing(Boolean(item));
    // Ambiguous legacy units must be explicitly re-entered, not silently converted.
    setPrice(item && !needsUnitReview(item) ? String(item.buyPrice) : "");
    setQuantity(item && !needsUnitReview(item) ? String(item.quantity) : "1");
    setError("");
  }
  function save() {
    if (!loaded) return;
    if (existing && !editing) { setError("Choose Edit to replace the existing position."); return; }
    const p=Number(price), q=Number(quantity);
    if (!validAmount(p)||!validAmount(q)) {setError("Price and quantity must be between 0.00000001 and 1,000,000,000."); return;}
    if (!add(selected,p,q)) {setError("Position could not be saved. Check browser storage."); return;}
    setError(""); setEditing(false);setPrice("");setQuantity("1");
  }
  return <div style={{minHeight:"100vh",background:"var(--bg-base)"}}>
    <Navbar isConnected={isConnected} lastUpdated={lastUpdated} priceNotice={priceNotice} activePage="Watchlist"/>
    <main style={{maxWidth:1100,margin:"0 auto",padding:"2rem 1.5rem 4rem"}}>
      <div className="portfolio-heading">
        <div><h1 style={{fontSize:22,fontWeight:600}}>Portfolio &amp; Watchlist</h1>
          <p style={{fontSize:13,color:"var(--text-2)",marginTop:4}}>Hypothetical long positions · USD · saved in this browser</p></div>
        <Link href="/explorer" className="portfolio-link">Open Explorer</Link>
      </div>
      <p className="portfolio-note">Educational mark-to-market estimates using commodity quote units, not futures contracts or actual holdings. Excludes fees, leverage, tax, FX and contract rollover. Provider quotes may be delayed.</p>
      {storageError && <p role="alert" className="portfolio-note">Browser storage is unavailable or a save failed. Changes may not persist.</p>}
      {rejected>0 && <p role="alert" className="portfolio-note">{rejected} invalid saved record(s) omitted. A subsequent save replaces storage with validated records.</p>}
      <div className="portfolio-grid">
        {[
          {label:"Priced cost basis",v:amount(portfolio.cost)},
          {label:"Estimated marked value",v:amount(portfolio.value)},
          {label:"Unrealized PnL (priced)",v:signed(portfolio.pnl),tone:color(portfolio.pnl)},
          {label:"Return on priced cost",v:portfolio.returnPct===null?"—":formatPercent(portfolio.returnPct),tone:color(portfolio.returnPct)},
        ].map(s=><div className="card portfolio-stat" key={s.label}>
          <div className="portfolio-label">{s.label}</div><div className="portfolio-number" style={{color:s.tone??"var(--text-1)"}}>{s.v}</div>
        </div>)}
      </div>
      <p role="status" className="portfolio-note">
        {loaded ? `${portfolio.pricedCount} of ${portfolio.totalCount} positions valued` : "Loading saved positions"}.
        {partial && " Partial subtotal only; unpriced positions excluded."}
        {portfolio.staleCount>0 && ` Includes ${portfolio.staleCount} last-known quote(s).`}
        {portfolio.reviewCount>0 && ` ${portfolio.reviewCount} position(s) need unit confirmation.`}
      </p>
      <section className="card portfolio-section">
        <h2>{editing?"Edit / confirm position":"Add hypothetical position"}</h2>
        <form className="portfolio-form" onSubmit={e=>{e.preventDefault();save();}}>
          <label>Commodity<select value={selected} onChange={e=>select(e.target.value)}>
            {COMMODITIES_CONFIG.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <label>Entry price (USD {cfg.unit})<input type="number" min="0.00000001" max="1000000000" step="any" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
          <label>Quantity ({cfg.unit.replace(/^per /,"")} units)<input type="number" min="0.00000001" max="1000000000" step="any" required value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
          <button className="portfolio-primary" disabled={!loaded || (Boolean(existing)&&!editing)} type="submit">{editing?"Save changes":"Add position"}</button>
        </form>
        {existing && needsUnitReview(existing) && <p className="portfolio-note">Legacy entry: {existing.buyPrice} × {existing.quantity}. Confirm the correct USD price and quantity in the current quoted unit; no automatic conversion.</p>}
        {existing && !editing && <p className="portfolio-note">One position per commodity. <button className="portfolio-link" type="button" onClick={()=>select(selected)}>Edit existing position</button></p>}
        {error && <p role="alert" className="portfolio-note" style={{color:"var(--down)"}}>{error}</p>}
      </section>
      {portfolio.allocation.length>0 && <section className="card portfolio-section">
        <h2>Allocation by marked value</h2><p className="portfolio-note">Percent of the priced subtotal{portfolio.staleCount?" including last-known quotes":""}; not a risk measure.</p>
        <div className="portfolio-allocation">
          {portfolio.allocation.map(a=><div key={a.id} className="portfolio-allocation-row">
            <span>{a.name}</span><div className="portfolio-track" aria-hidden="true"><div style={{width:`${a.share}%`}}/></div>
            <span className="mono">{a.share.toFixed(1)}%</span><span className="mono">{amount(a.value)}</span>
          </div>)}
        </div>
      </section>}
      <PortfolioStress positions={portfolio.positions} loaded={loaded} />
      <section className="portfolio-section" style={{padding:0}}>
        <h2>Saved positions</h2>
        {loaded && !items.length ? <div className="card portfolio-section">No positions yet. Add a hypothetical position above or through Explorer.</div> :
        portfolio.positions.map(p=><article key={p.item.commodityId} className="card portfolio-section">
          <div className="portfolio-heading">
            <div><h3>{p.name}</h3><p className="portfolio-note">{p.unit} · {statusLabel[p.status]}{p.observedAt? " · "+new Date(p.observedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST":""}</p></div>
            <div style={{display:"flex",gap:8}}><button className="portfolio-link" onClick={()=>select(p.item.commodityId)}>Edit</button>
              <button className="portfolio-link" onClick={()=>{if(remove(p.item.commodityId)){setError("");if(selected===p.item.commodityId){setEditing(false);setPrice("");setQuantity("1");}}else setError("Could not remove position.");}}>Remove</button></div>
          </div>
          <div className="portfolio-grid">
            {[
              {label:p.status==="unit_review"?"Saved entry (unit unconfirmed)":"Entry price",v:amount(p.item.buyPrice)},
              {label:"Quantity",v:String(p.item.quantity)},
              {label:"Observed mark",v:amount(p.mark)},
              {label:"Marked value",v:amount(p.value)},
              {label:"Unrealized PnL",v:signed(p.pnl),tone:color(p.pnl)},
              {label:"Return",v:p.returnPct===null?"—":formatPercent(p.returnPct),tone:color(p.returnPct)},
            ].map(s=><div key={s.label}><div className="portfolio-label">{s.label}</div><div className="mono" style={{fontSize:14,overflowWrap:"anywhere",color:s.tone??"var(--text-1)"}}>{s.v}</div></div>)}
          </div>
          {p.status==="unit_review" && <p className="portfolio-note">Valuation paused until you re-enter price and quantity for the correct unit.</p>}
          {p.status==="unavailable" && <p className="portfolio-note">Position retained. A supported positive provider quote is required for valuation.</p>}
        </article>)}
      </section>
    </main>
  </div>;
}
