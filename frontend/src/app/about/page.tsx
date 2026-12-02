import Link from "next/link";
import { Topbar } from "@/components/Topbar";
import { COMMODITIES_CONFIG } from "@/lib/constants";
import { pageMetadata } from "@/lib/seo";

export const metadata=pageMetadata("/about");
const tools=[
  {title:"Market dashboard",href:"/",text:"Follow eight configured energy and metals futures instruments, with observed timestamps, stale-data labels, price cards and sector comparisons."},
  {title:"Historical price explorer",href:"/explorer",text:"Inspect available daily price bars and technical indicators, including moving averages, RSI and MACD. History depends on provider coverage."},
  {title:"Return correlation",href:"/correlation",text:"Compare matched historical return intervals. Sample counts and unavailable results help distinguish evidence from missing data."},
  {title:"India economic snapshots",href:"/india",text:"Read source-linked published fuel and macroeconomic figures with observation dates. Modeled scenarios are shown separately."},
  {title:"Unit and currency converter",href:"/converter",text:"Convert compatible commodity units and supported currencies using source-labeled exchange rates."},
  {title:"Economic calendar",href:"/calendar",text:"Check selected official economic release schedules, local dates and review status. Confirm schedule changes with the issuing agency."},
  {title:"Hypothetical portfolio and stress testing",href:"/watchlist",text:"Track hypothetical long-only commodity unit exposures and examine illustrative price shocks. Saved positions stay in your browser."},
  {title:"Research report generator",href:"/reports",text:"Generate a frozen snapshot of available market observations and optional private portfolio analysis. Download HTML or JSON, or print to PDF."},
];
export default function AboutPage(){
  return <>
    <Topbar title="About CommodityChain" subtitle="Commodity market research" isConnected={false} lastUpdated={null} showMarketStatus={false}/>
    <main className="app-content public-overview">
      <section className="card overview-hero">
        <p className="overview-kicker">CommodityChain · Research platform</p>
        <h1>Commodity market intelligence, with transparent data sources</h1>
        <p>Research energy and metals markets, compare historical performance, and explore economic relationships from a single dashboard. CommodityChain is designed for educational research and hypothetical analysis, not trade execution or investment advice.</p>
        <div className="overview-actions"><Link href="/" prefetch={false} className="portfolio-primary">Open market dashboard</Link><Link href="/explorer" prefetch={false} className="portfolio-link">Explore price history</Link></div>
      </section>
      <section className="overview-section" aria-labelledby="market-list-title">
        <h2 id="market-list-title">Covered commodity instruments</h2>
        <p>Configured Yahoo Finance futures symbols. These are not guaranteed live prices or physical spot prices.</p>
        <div className="overview-grid">{COMMODITIES_CONFIG.map(c=><article className="card overview-item" key={c.id}><h3>{c.name}</h3><p>{c.ticker} · {c.currency} {c.unit}</p></article>)}</div>
      </section>
      <section className="overview-section" aria-labelledby="research-tools-title">
        <h2 id="research-tools-title">Explore the research tools</h2>
        <div className="overview-grid">{tools.map(t=><article key={t.href} className="card overview-item"><h3><Link href={t.href} prefetch={false}>{t.title}</Link></h3><p>{t.text}</p></article>)}</div>
      </section>
      <section className="card overview-method" aria-labelledby="method-title">
        <h2 id="method-title">Data sources and limitations</h2>
        <p>Market observations use Yahoo Finance futures symbols. Prices may be delayed, unavailable or stale; missing observations are not replaced with simulated market quotes. Historical analytics describe observed periods and do not predict future performance.</p>
        <p>Currency observations are attributed to ExchangeRate-API. Indian economic snapshots link to official PPAC, PIB and RBI publications; review dates indicate when the snapshot needs checking. The optional EIA daily spot reference panel is separate from futures data and may be unavailable.</p>
        <p>AI analysis may contain errors. Hypothetical scenarios are illustrative, not calibrated forecasts. Portfolio and alert settings are stored locally in your browser; browser notifications are not guaranteed while the relevant page is closed. No trading or brokerage service is offered.</p>
      </section>
    </main>
  </>;
}
