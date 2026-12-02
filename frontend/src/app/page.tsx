"use client";

import { useDashboardPreferences } from "@/hooks/useDashboardPreferences";
import { DashboardPreferences } from "@/components/DashboardPreferences";
import { dashboardCardIds, toggleFavorite, type DashboardCategory } from "@/lib/dashboardPreferences";
import { COMMODITIES_CONFIG } from "@/lib/constants";
import { usePrices } from "@/hooks/usePrices";
import { Topbar } from "@/components/Topbar";
import dynamic from "next/dynamic";
import Link from "next/link";
import { DeferredSection } from "@/components/DeferredSection";
import { ReferencePrices } from "@/components/ReferencePrices";
import {
  formatPrice, formatPercent, formatChange,
  calcVolatility, VOLATILITY_COLORS, VOLATILITY_LABELS,
} from "@/lib/utils";
import { Commodity } from "@/types";



const MarketHeatmap=dynamic(()=>import("@/components/MarketHeatmap").then(m=>m.MarketHeatmap),{ssr:false,loading:()=> <div className="card deferred-placeholder" role="status">Loading market heatmap…</div>});
const MarketIntelligence=dynamic(()=>import("@/components/MarketIntelligence").then(m=>m.MarketIntelligence),{ssr:false,loading:()=> <div className="card deferred-placeholder" role="status">Loading market intelligence…</div>});

/* ─── Mini bar chart ─────────────────────────────────────── */
function BarChart({ data }: { data: { timestamp: string; price: number }[] }) {
  if (!data || data.length < 2 || !data.every(p => Number.isFinite(p.price))) return <div style={{ height: "40px", fontSize: "10px", color: "var(--text-3)" }}>History unavailable</div>;
  const points = data.slice(-12);
  const prices = points.map(p => p.price);
  const min = Math.min(...prices), max = Math.max(...prices), range = max - min;
  const delta = prices[prices.length - 1] - prices[0];
  const color = delta === 0 ? "var(--text-3)" : delta > 0 ? "var(--up)" : "var(--dn)";
  return (
    <div style={{ display: "flex", gap: "2px", alignItems: "flex-end", height: "40px" }}>
      {prices.map((p, i) => (
        <div key={i} title={`${points[i].timestamp.slice(0,10)}: ${formatPrice(p)}`} style={{
          flex: 1, borderRadius: "2px 2px 0 0",
          height: `${range === 0 ? 20 : Math.max(4, ((p - min) / range) * 40)}px`,
          background: color, opacity: i === prices.length - 1 ? 1 : 0.35,
          transition: "height 0.3s var(--ease)",
        }} />
      ))}
    </div>
  );
}

/* ─── Price card ─────────────────────────────────────────── */
function PriceCard({ c, index, compact, favorite, toggle, disabled }: { c: Commodity; index: number; compact:boolean; favorite:boolean; toggle:()=>void; disabled:boolean }) {
  const pos = c.changePercent >= 0;
  const vol = calcVolatility(c.history);

  return (
    <div
      className={`card fade-up d${Math.min(index + 1, 8)}`}
      style={{ padding: "1.1rem 1.25rem", transition: "transform 0.15s, box-shadow 0.15s" }}
      onMouseEnter={e => {
        const el = e.currentTarget;
        el.style.transform = "translateY(-2px)";
        el.style.boxShadow = "0 8px 24px rgba(0,0,0,0.4), 0 0 0 0.5px rgba(240,123,0,0.2)";
      }}
      onMouseLeave={e => {
        const el = e.currentTarget;
        el.style.transform = "translateY(0)";
        el.style.boxShadow = "var(--shadow-card)";
      }}
    >
      {/* Top accent */}
      <div style={{
        height: "2px", borderRadius: "14px 14px 0 0",
        margin: "-1.1rem -1.25rem 0.9rem",
        background: c.category === "energy"
          ? "linear-gradient(90deg, var(--orange-mid), var(--orange-bright))"
          : "linear-gradient(90deg, #C8A800, #F5C542)",
      }} />

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.7rem" }}>
        <div>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-1)", marginBottom: "1px" }}>{c.name}</div>
          <div style={{ fontSize: "10px", color: "var(--text-3)", fontFamily: "var(--font-mono)" }}>{c.unit}</div>
        </div>
        <div className="dash-card-actions"><FavoriteButton name={c.name} favorite={favorite} toggle={toggle} disabled={disabled}/>
        <span style={{
          fontSize: "9px", fontWeight: 600, padding: "2px 7px", borderRadius: "20px", letterSpacing: "0.04em",
          background: `${VOLATILITY_COLORS[vol]}18`, color: VOLATILITY_COLORS[vol], border: `0.5px solid ${VOLATILITY_COLORS[vol]}40`,
        }}>
          {VOLATILITY_LABELS[vol]}
        </span></div>
      </div>

      {/* Price */}
      <div style={{ fontFamily: "var(--font-mono)", fontSize: "20px", fontWeight: 700, color: "var(--text-1)", letterSpacing: "-0.03em", marginBottom: "4px" }}>
        {formatPrice(c.price, c.currency)}
      </div>

      <div style={{ fontSize: "10px", color: c.isStale ? "var(--orange-bright)" : "var(--text-2)", marginBottom: "6px" }}>
        {c.isStale ? "Stale / last known" : "Provider quote"} · Yahoo Finance
        {c.sourceTimestamp && " · " + new Date(c.sourceTimestamp).toLocaleString("en-IN")}
      </div>

      {/* Change row */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "0.9rem" }}>
        <span className={pos ? "up-pill" : "dn-pill"}>{formatPercent(c.changePercent)}</span>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: pos ? "var(--up)" : "var(--dn)" }}>
          {formatChange(c.change, c.currency)}
        </span>
      </div>

      {!compact && <>
      {/* Bar chart */}
      <div style={{ fontSize: "9px", color: "var(--text-3)", marginBottom: "4px" }}>Recent daily provider bars · relative scale</div>
      <BarChart data={c.history} />

      {/* H/L footer */}
      <div style={{ display: "flex", gap: "12px", marginTop: "10px", paddingTop: "10px", borderTop: "0.5px solid var(--border)" }}>
        {[
          { l: "HIGH",  v: formatPrice(c.high24h, c.currency),      col: "var(--up)" },
          { l: "LOW",   v: formatPrice(c.low24h, c.currency),       col: "var(--dn)" },
          { l: "PREV",  v: formatPrice(c.previousClose, c.currency), col: "var(--text-2)" },
        ].map(s => (
          <div key={s.l} style={{ flex: 1 }}>
            <div style={{ fontSize: "8px", color: "var(--text-3)", letterSpacing: "0.08em", marginBottom: "2px" }}>{s.l}</div>
            <div style={{ fontFamily: "var(--font-mono)", fontSize: "10px", fontWeight: 600, color: s.col }}>{s.v}</div>
          </div>
        ))}
      </div>
      </>}
    </div>
  );
}

function FavoriteButton({name,favorite,toggle,disabled}:{name:string;favorite:boolean;toggle:()=>void;disabled:boolean}){return <button type="button" className="dash-star" aria-label={(favorite?"Remove ":"Add ")+name+(favorite?" from favourites":" to favourites")} aria-pressed={favorite} disabled={disabled} onClick={toggle}>{favorite?"★":"☆"}</button>;}

/* ─── Main page ──────────────────────────────────────────── */
export default function DashboardPage() {
  const { commodities, loading, error, lastUpdated, isConnected, refresh, priceNotice, records } = usePrices();
  const preferences = useDashboardPreferences();
  const {prefs,loaded,update}=preferences;
  const cat=prefs.category;
  const cardIds=dashboardCardIds(prefs);
  const favorite=(id:string)=>update(p=>toggleFavorite(p,id));


  return (
    <>
      <Topbar
        title="Dashboard"
        subtitle="Observed commodity market overview"
        isConnected={isConnected}
        lastUpdated={lastUpdated} priceNotice={priceNotice}
        actions={
          <button onClick={refresh}
            style={{ display: "flex", alignItems: "center", gap: "6px", background: "var(--orange-mid)", border: "none", borderRadius: "9px", padding: "7px 14px", fontSize: "12px", fontWeight: 600, color: "#fff", cursor: "pointer", fontFamily: "var(--font-ui)" }}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M10 6A4 4 0 112 6M10 6V3M10 6H7" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Refresh
          </button>
        }
      />

      <div className="app-content">

        {/* Page heading */}
        <div style={{ marginBottom: "1.5rem" }}>
          <h1 style={{ fontSize: "22px", fontWeight: 700, color: "var(--text-1)", letterSpacing: "-0.03em", marginBottom: "3px" }}>Market Dashboard</h1>
          <p style={{ fontSize: "13px", color: "var(--text-2)" }}>Yahoo Finance quotes — provider delays and market closures may affect freshness</p>
        </div>

        {/* Error */}
        {error && (
          <div style={{ background: "var(--dn-bg)", border: "0.5px solid rgba(220,38,38,0.25)", borderRadius: "9px", padding: "10px 14px", marginBottom: "1rem", fontSize: "12px", color: "var(--dn)" }}>{error}</div>
        )}

        <DashboardPreferences {...preferences} />


        {/* Main grid: cards left, movers + trend right */}
        <div className="dashboard-columns" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: "16px", alignItems: "start" }}>

          {/* Left — filter + cards */}
          <div>
            {/* Filter tabs */}
            <div style={{ display: "flex", gap: "4px", marginBottom: "1rem", background: "var(--bg-card)", border: "0.5px solid var(--border)", borderRadius: "10px", padding: "4px", width: "fit-content" }}>
              {(["all", "energy", "metals"] as DashboardCategory[]).map(t => (
                <button key={t} type="button" aria-pressed={cat===t} disabled={!loaded} onClick={() => update(p=>({...p,category:t}))}
                  style={{ background: cat === t ? "var(--orange-mid)" : "transparent", border: "none", borderRadius: "7px", padding: "5px 14px", fontSize: "12px", fontWeight: 500, color: cat === t ? "#fff" : "var(--text-2)", cursor: "pointer", fontFamily: "var(--font-ui)", transition: "all 0.15s", textTransform: "capitalize" }}>
                  {t === "all" ? "All Markets" : t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            <p className="heat-note">{cardIds.length} configured price cards · {prefs.favoritesOnly?"favourites only":"favourites first"} · {prefs.density}</p>
            {/* Skeletons */}
            {loading && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))", gap: "10px" }}>
                {Array.from({ length: cardIds.length }).map((_, i) => (
                  <div key={i} className="card skeleton" style={{ height: "200px" }} />
                ))}
              </div>
            )}

            {/* Cards */}
            {!loading && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))", gap: "10px" }}>
                {cardIds.map((id,i)=>{
                  const cfg=COMMODITIES_CONFIG.find(c=>c.id===id)!;
                  const matches=records.filter(c=>c.id===id);
                  const q=matches.length===1?matches[0]:undefined;
                  const c=q?commodities.find(c=>c.id===id):undefined;
                  const fav=prefs.favorites.includes(id);
                  if(c)return <PriceCard key={id} c={c} index={i} compact={prefs.density==="compact"} favorite={fav} toggle={()=>favorite(id)} disabled={!loaded}/>;
                  return <div key={id} className="card" style={{padding:"1.1rem 1.25rem"}}>
                    <div className="heat-heading"><strong>{cfg.name}</strong><FavoriteButton name={cfg.name} favorite={fav} toggle={()=>favorite(id)} disabled={!loaded}/></div>
                    <div className="heat-note">{cfg.unit}</div>
                    <div style={{fontSize:"20px",margin:"8px 0"}}>{formatPrice(q?.price??null,cfg.currency)}</div>
                    <div className="heat-note">{!q||q.dataStatus==="unavailable"?"Provider data unavailable":"Incomplete quote — change unavailable"}{q?.isStale?" (stale)":""}</div>
                    {q?.sourceTimestamp&&<div className="heat-note">Yahoo Finance · {new Date(q.sourceTimestamp).toLocaleString("en-IN")}</div>}
                  </div>;
                })}
              </div>
            )}

            {!loading && cardIds.length===0 && (
              <div style={{ textAlign: "center", padding: "3rem", color: "var(--text-3)", fontSize: "13px" }}>No favourites match this category. Choose another category or add favourites in the settings.</div>
            )}
          </div>

          {/* Right panel */}
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>

            {/* Quick nav cards */}
            <div className="card" style={{ padding: "1.1rem 1.25rem" }}>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-1)", marginBottom: "0.75rem" }}>Quick Access</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                {[
                  { label: "AI Analyst",  href: "/analyst",   color: "#8B5CF6" },
                  { label: "Simulator",   href: "/simulator", color: "var(--orange-mid)" },
                  { label: "India Layer", href: "/india",     color: "#16A34A" },
                  { label: "Correlation", href: "/correlation", color: "#3B82F6" },
                ].map(q => (
                  <Link key={q.href} href={q.href} prefetch={false}
                    style={{ display: "block", background: `${q.color}10`, border: `0.5px solid ${q.color}30`, borderRadius: "9px", padding: "9px 10px", textDecoration: "none", transition: "all 0.15s" }}
                    onMouseEnter={e => { e.currentTarget.style.background = `${q.color}20`; e.currentTarget.style.transform = "translateY(-1px)"; }}
                    onMouseLeave={e => { e.currentTarget.style.background = `${q.color}10`; e.currentTarget.style.transform = "translateY(0)"; }}>
                    <div style={{ fontSize: "11px", fontWeight: 600, color: q.color }}>{q.label}</div>
                  </Link>
                ))}
              </div>
            </div>

          </div>
        </div>

        <div className="dashboard-analysis">
          {loaded&&prefs.heatmap&&<DeferredSection title="Market heatmap"><MarketHeatmap records={records} loading={loading}/></DeferredSection>}
          {loaded&&prefs.intelligence&&<DeferredSection title="Market intelligence"><MarketIntelligence records={records} loading={loading}/></DeferredSection>}
        </div>
        {prefs.references && <ReferencePrices />}

        {/* Footer */}
        <div style={{ marginTop: "2.5rem", paddingTop: "1.25rem", borderTop: "0.5px solid var(--border)", display: "flex", justifyContent: "space-between", fontSize: "10px", color: "var(--text-3)", fontFamily: "var(--font-mono)" }}>
          <span>CommodityChain v4 — Data: Yahoo Finance (no simulated fallback) · <Link href="/about" prefetch={false}>About &amp; methodology</Link></span>
          <span>Prices indicative — not financial advice</span>
        </div>
      </div>
    </>
  );
}
