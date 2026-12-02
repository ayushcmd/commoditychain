"use client";

import { useState, useEffect } from "react";
import { NewsFeed, NewsFailureReason } from "@/types";
import { api } from "@/lib/api";
import { Navbar } from "@/components/Navbar";
import { usePrices } from "@/hooks/usePrices";

const COMMODITY_FILTERS = [
  { id: "all",         label: "All" },
  { id: "crude-wti",   label: "Crude Oil" },
  { id: "crude-brent", label: "Brent" },
  { id: "natural-gas", label: "Natural Gas" },
  { id: "gold",        label: "Gold" },
  { id: "silver",      label: "Silver" },
  { id: "copper",      label: "Copper" },
  { id: "aluminium",   label: "Aluminium" },
  { id: "platinum",    label: "Platinum" },
];

const REASON_MESSAGES: Record<NewsFailureReason, string> = {
  not_configured: "The news provider is not configured.",
  rate_limited: "The news provider has reached its request limit. Please try again later.",
  timeout: "The news provider timed out.",
  provider_access_denied: "The news provider rejected access.",
  provider_error: "The news provider is temporarily unavailable.",
  invalid_response: "The news provider returned an invalid response.",
  no_valid_articles: "The provider returned no usable article records.",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    timeZoneName: "short",
  });
}

export default function NewsPage() {
  const { isConnected, lastUpdated, priceNotice } = usePrices();
  const [feed, setFeed] = useState<NewsFeed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    setFeed(null);
    setError(null);
    api.getNews(filter, controller.signal)
      .then(value => { if (active) setFeed(value); })
      .catch(() => {
        if (active) setError(controller.signal.aborted
          ? "News request timed out. Please try again."
          : "News could not be loaded or verified. No unverified headlines will be shown.");
      })
      .finally(() => { clearTimeout(timer); if (active) setLoading(false); });
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [filter, refresh]);

  const currentFeed = feed?.commodity === filter ? feed : null;
  const articles = currentFeed?.articles ?? [];
  const reason = currentFeed?.reason ? REASON_MESSAGES[currentFeed.reason] : null;

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-base)" }}>
      <Navbar isConnected={isConnected} lastUpdated={lastUpdated} priceNotice={priceNotice} activePage="News" />

      <main style={{ maxWidth: "1100px", margin: "0 auto", padding: "2rem 1.5rem 4rem" }}>
        <div style={{ marginBottom: "1.5rem" }}>
          <h1 style={{ fontSize: "22px", fontWeight: 600, letterSpacing: "-0.02em", color: "var(--text-primary)", marginBottom: "4px" }}>Market News</h1>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)" }}>Provider-supplied commodity headlines from the last seven days; coverage may be delayed</p>
        </div>

        {/* Filter tabs */}
        <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", marginBottom: "1.5rem" }}>
          {COMMODITY_FILTERS.map(f => (
            <button key={f.id} onClick={() => { if (f.id !== filter) { setLoading(true); setError(null); setFeed(null); setFilter(f.id); } }}
              style={{ background: filter === f.id ? "var(--orange-mid)" : "var(--bg-card)", border: filter === f.id ? "none" : "0.5px solid var(--border)", borderRadius: "20px", padding: "5px 14px", fontSize: "12px", fontWeight: 500, color: filter === f.id ? "#fff" : "var(--text-secondary)", cursor: "pointer", transition: "all 0.15s", fontFamily: "var(--font-ui)" }}>
              {f.label}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "1rem" }}>
          <div role="status" style={{ fontSize: "12px", color: currentFeed?.status === "provider" ? "var(--text-secondary)" : "var(--orange-bright)" }}>
            {loading ? "Loading provider news…" : error ? error : currentFeed?.status === "provider"
              ? "NewsAPI · Provider feed (may be delayed)"
              : currentFeed?.status === "stale" ? "Stale cached feed — " + reason
              : reason ?? "News unavailable."}
            {currentFeed?.fetchedAt && <div style={{ color: "var(--text-tertiary)", marginTop: "4px" }}>Last successful fetch: {formatDate(currentFeed.fetchedAt)}</div>}
          </div>
          <button disabled={loading} onClick={() => { setLoading(true); setRefresh(v => v + 1); }}
            style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "8px", padding: "6px 12px", color: "var(--text-primary)", cursor: loading ? "default" : "pointer" }}>Retry / refresh</button>
        </div>

        {/* Articles grid */}
        {loading ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))", gap: "12px" }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ background: "var(--bg-card)", border: "0.5px solid var(--border)", borderRadius: "12px", height: "180px", opacity: 0.4 }} />
            ))}
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))", gap: "12px" }}>
            {articles.map(a => (
              <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer"
                style={{ textDecoration: "none", display: "block", background: "var(--bg-card)", border: "0.5px solid var(--border)", borderRadius: "12px", padding: "1.1rem 1.25rem", transition: "border-color 0.15s, transform 0.15s", position: "relative", overflow: "hidden" }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--orange-border)"; e.currentTarget.style.transform = "translateY(-1px)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.transform = "translateY(0)"; }}>

                {/* Top accent */}
                <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "1.5px", background: "var(--orange-mid)", opacity: 0.7 }} />

                {/* Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--text-tertiary)" }}>{a.source}</span>
                  <span style={{ fontSize: "10px", color: "var(--text-tertiary)" }}>{currentFeed?.status === "stale" ? "Cached article" : "Via NewsAPI"}</span>
                </div>

                {/* Title */}
                <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)", lineHeight: 1.55, marginBottom: "10px" }}>{a.title}</div>

                {/* Description */}
                <div style={{ fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: "12px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{a.description}</div>

                {/* Footer */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "10px", borderTop: "0.5px solid var(--border)" }}>
                  <span style={{ fontSize: "10px", color: "var(--text-tertiary)", fontFamily: "var(--font-mono)" }}><time dateTime={a.publishedAt}>{formatDate(a.publishedAt)}</time></span>
                  <span style={{ fontSize: "10px", color: "var(--orange-mid)", fontWeight: 500 }}>Read article</span>
                </div>
              </a>
            ))}
          </div>
        )}

        {!loading && articles.length === 0 && (
          <div style={{ textAlign: "center", padding: "4rem", color: "var(--text-tertiary)" }}>{error || currentFeed?.status === "unavailable" ? "No verified provider headlines available." : currentFeed?.status === "stale" ? "No cached articles remain in the publication window." : "No matching articles found in the provider feed."}</div>
        )}
      </main>
    </div>
  );
}
