import Link from "next/link";
export default function NotFound(){
  return <main className="app-content"><section className="card launch-error">
    <h1>Page not found</h1><p className="heat-note">This address is not a CommodityChain page. Open the dashboard or use the public overview to find the research tools.</p>
    <div className="launch-error-actions"><Link className="portfolio-primary" href="/" prefetch={false}>Open dashboard</Link><Link className="portfolio-link" href="/about" prefetch={false}>About CommodityChain</Link></div>
  </section></main>;
}
