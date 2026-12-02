"use client";

import Link from "next/link";

export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){
  return <main className="app-content">
    <section className="card launch-error" role="alert">
      <h1>This page could not be displayed</h1>
      <p className="heat-note">Try opening the page again. If it still fails, reload the browser or return to the dashboard. Saved browser settings and positions are not cleared.</p>
      <div className="launch-error-actions">
        <button type="button" className="portfolio-primary" onClick={reset}>Try again</button>
        <Link href="/" prefetch={false} className="portfolio-link">Return to dashboard</Link>
      </div>
    </section>
  </main>;
}
