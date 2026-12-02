"use client";

import { requestJson } from "@/lib/http";
import { API_BASE_URL } from "@/lib/constants";
import { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { usePrices } from "@/hooks/usePrices";

interface Metadata {
  source: string; url: string; observedAt: string; releaseDate: string; reviewAfter: string;
  status: "published" | "review_due"; modelled: false; fetchedAt: null;
}
interface CityPrice extends Metadata { city: string; state: string; petrol: number; diesel: number; }
interface IndiaData {
  schemaVersion: 2; cities: CityPrice[]; fuelStatus: string; fuelMetadata: Metadata | null; coverage: string;
  crude_current: number | null; crude_reference: number; crude_deviation: number | null;
  adjustment_inr: number | null; crude_data_status: string; crude_source_timestamp: string | null;
  scenario: { modelled: true; coefficient: number; note: string };
}
interface MacroData {
  schemaVersion: 2; macro: Record<string, number>;
  metric_metadata: Record<string, Metadata & { dataPeriod: string; note: string }>;
  price_breakdown_note: string;
}
const LABELS: Record<string, [string, string]> = {
  gdp_growth_pct: ["Real GDP growth", "% YoY"], cpi_inflation_pct: ["CPI inflation", "% YoY"],
  wpi_inflation_pct: ["WPI inflation", "% YoY"], trade_deficit_usd_bn: ["Merchandise trade deficit", "USD bn/month"],
  forex_reserves_usd_bn: ["Foreign exchange reserves", "USD bn"],
};
const card = { background: "var(--bg-card)", border: "0.5px solid var(--border)", borderRadius: "14px", padding: "1.25rem", minWidth: 0 };
const muted = { fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1.6 };
const button = { background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: "6px", padding: "6px 10px", color: "var(--text-primary)", cursor: "pointer" };
const validNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const validMeta = (m: Metadata | null | undefined) => {
  if (!m || m.modelled !== false || !["published", "review_due"].includes(m.status) || typeof m.source !== "string" || !m.source ||
      ![m.observedAt, m.releaseDate, m.reviewAfter].every(v => typeof v === "string" && Number.isFinite(Date.parse(v)))) return false;
  try { const u = new URL(m.url); return u.protocol === "https:" && !u.username && !u.password &&
    ["ppac.gov.in","www.ppac.gov.in","pib.gov.in","www.pib.gov.in","rbi.org.in","www.rbi.org.in"].includes(u.hostname); } catch { return false; }
};
function Source({ meta }: { meta: Metadata }) {
  return <div style={{ ...muted, fontSize: "11px" }}>
    Observed {meta.observedAt} · <a href={meta.url} target="_blank" rel="noreferrer">{meta.source}</a>
    {" · "}<span style={{ color: meta.status === "review_due" ? "var(--orange-mid)" : "var(--text-secondary)" }}>
      {meta.status === "review_due" ? "Historical · review due" : "Dated publication"}
    </span><div>Released {meta.releaseDate} · Review by {meta.reviewAfter}</div>
  </div>;
}

export default function IndiaPage() {
  const { isConnected, lastUpdated, priceNotice } = usePrices();
  const [fuel, setFuel] = useState<IndiaData | null>(null);
  const [macro, setMacro] = useState<MacroData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [sort, setSort] = useState<"city" | "petrol" | "diesel">("city");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(false);
    Promise.allSettled([
      requestJson<IndiaData>(`${API_BASE_URL}/api/india/prices`, { signal: controller.signal }).then(d => {
        if (d?.schemaVersion !== 2 || !Array.isArray(d.cities) || !d.scenario?.modelled ||
            ![d.crude_current,d.crude_deviation,d.adjustment_inr].every(v=>v===null || validNumber(v)) ||
            !validNumber(d.crude_reference) ||
            (d.cities.length > 0 && !validMeta(d.fuelMetadata)) ||
            !d.cities.every(c=>validMeta(c) && typeof c.city === "string" && typeof c.state === "string" &&
              validNumber(c.petrol) && c.petrol > 0 && validNumber(c.diesel) && c.diesel > 0)) throw Error("Invalid fuel snapshot");
        return d;
      }),
      requestJson<MacroData>(`${API_BASE_URL}/api/india/macro`, { signal: controller.signal }).then(d => {
        if (d?.schemaVersion !== 2 || !d.macro || !d.metric_metadata ||
            !Object.entries(d.macro).every(([key,v])=>validNumber(v) && validMeta(d.metric_metadata[key])))
          throw Error("Invalid macro snapshot");
        return d;
      }),
    ]).then(([a,b]) => {
      if (controller.signal.aborted) return;
      setFuel(a.status === "fulfilled" ? a.value : null);
      setMacro(b.status === "fulfilled" ? b.value : null);
      setError(a.status === "rejected" || b.status === "rejected");
      setLoading(false);
    });
    return () => controller.abort();
  }, [retry]);
  const cities = [...(fuel?.cities ?? [])].sort((a,b)=>sort === "city" ? a.city.localeCompare(b.city) : b[sort]-a[sort]);
  const impact = fuel?.adjustment_inr ?? null;
  const impactColor = impact === null || impact === 0 ? "var(--text-secondary)" : impact > 0 ? "var(--down)" : "var(--up)";
  return <div style={{ minHeight: "100vh", background: "var(--bg-base)" }}>
    <Navbar isConnected={isConnected} lastUpdated={lastUpdated} priceNotice={priceNotice} activePage="India" />
    <main style={{ maxWidth: "1100px", margin: "0 auto", padding: "2rem 1.5rem 4rem" }}>
      <h1 style={{ fontSize: "22px", fontWeight: 600, color: "var(--text-primary)" }}>India Price Layer</h1>
      <p style={{ ...muted, marginBottom: "16px" }}>Official dated observations and a separate illustrative crude-price sensitivity. Published snapshots are not live.</p>
      {loading && <p role="status">Loading India data…</p>}
      {error && <p role="alert">Some data could not be loaded. Available sections are shown. <button style={button} onClick={()=>setRetry(v=>v+1)} disabled={loading}>Retry</button></p>}
      <div style={{ ...card, margin: "12px 0" }}>
        <h2 style={{ fontSize: "14px", fontWeight: 600 }}>Illustrative crude oil impact</h2>
        <p style={muted}>Hypothetical reference: USD {fuel?.crude_reference ?? 82.5}/barrel. Not a prediction of pump prices.</p>
        {fuel?.crude_current != null && impact !== null ? <>
          <p style={muted}>WTI provider quote: USD {fuel.crude_current.toFixed(2)}/barrel · {fuel.crude_data_status} · {fuel.crude_source_timestamp ?? "Unknown time"}</p>
          <div style={{ color: impactColor, fontSize: "20px", fontWeight: 600 }}>{impact > 0 ? "+" : ""}{impact.toFixed(2)} INR/L modeled sensitivity</div>
          <p style={muted}>Uncalibrated coefficient: {fuel.scenario.coefficient} INR/L per USD/barrel. Positive = potential cost pressure, negative = potential relief.</p>
        </> : <p style={muted}>Crude quote unavailable; no calculated impact.</p>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: "16px" }}>
        <section style={card}>
          <h2 style={{ fontSize: "14px", fontWeight: 600 }}>Published retail fuel prices</h2>
          {fuel?.fuelMetadata && <Source meta={fuel.fuelMetadata}/>}
          <p style={{ ...muted, margin: "8px 0" }}>{fuel?.coverage ?? "Verified snapshot unavailable."} These observations are not modified by crude prices.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "8px" }}>
            {(["city","petrol","diesel"] as const).map(s=><button key={s} style={{...button, background: sort===s ? "var(--surface-orange)" : button.background}} onClick={()=>setSort(s)}>Sort {s}</button>)}
          </div>
          <div style={{ overflowX: "auto" }}><table style={{ width:"100%", borderCollapse:"collapse", fontSize:"12px", textAlign:"left" }}>
            <thead><tr>{["City","Petrol (INR/L)","Diesel (INR/L)"].map(h=><th key={h} style={{padding:"8px"}}>{h}</th>)}</tr></thead>
            <tbody>{cities.map(c=><tr key={c.city} style={{borderTop:"1px solid var(--border)"}}>
              <td style={{padding:"10px 8px"}}>{c.city}<div style={muted}>{c.state}</div></td>
              <td style={{padding:"10px 8px",fontFamily:"var(--font-mono)"}}>{c.petrol.toFixed(2)}</td>
              <td style={{padding:"10px 8px",fontFamily:"var(--font-mono)"}}>{c.diesel.toFixed(2)}</td>
            </tr>)}</tbody>
          </table></div>
          {!cities.length && !loading && <p style={muted}>No verified city observations available.</p>}
          <p style={{...muted, marginTop:"12px"}}>{macro?.price_breakdown_note ?? "No verified dated tax breakdown available."}</p>
        </section>
        <section style={card}>
          <h2 style={{ fontSize: "14px", fontWeight: 600 }}>India macro indicators</h2>
          {Object.entries(macro?.macro ?? {}).map(([key,value])=>{
            const m=macro!.metric_metadata[key]; const label=LABELS[key] ?? [key,""];
            return <div key={key} style={{padding:"12px 0",borderBottom:"1px solid var(--border)"}}>
              <div style={{ display:"flex", justifyContent:"space-between", gap:"8px", flexWrap:"wrap" }}>
                <strong style={{fontSize:"12px"}}>{label[0]}</strong>
                <span style={{fontFamily:"var(--font-mono)",fontWeight:600}}>{value.toLocaleString("en-IN",{maximumFractionDigits:3})} {label[1]}</span>
              </div><div style={muted}>{m.dataPeriod} · {m.note}</div><Source meta={m}/>
            </div>;
          })}
          {!Object.keys(macro?.macro ?? {}).length && !loading && <p style={muted}>No verified macro data available.</p>}
          <p style={{...muted,marginTop:"12px"}}>Unverified metrics are omitted. See Converter for separately sourced exchange rates.</p>
        </section>
      </div>
    </main>
  </div>;
}
