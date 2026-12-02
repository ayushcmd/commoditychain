# Frontend performance pass

Phase 3 feature #4, following PR #37. Focus on work avoided at initial render rather than speculative speed claims.

## Changes

- Dashboard price cards and quick access precede the larger analytical panels. Heatmap and market intelligence are separate next/dynamic client chunks, mounted only when their enabled placeholder approaches the viewport (300px observer margin) or the user presses Load now. Browsers without IntersectionObserver mount them immediately. Hidden preferences remain respected; after a section mounts it stays mounted until hidden or navigation. No extra quote subscription or upstream data request. The existing EIA panel and API remain unchanged, optional and on demand.
- Sidebar links and dashboard quick access disable automatic Next route prefetch; quick access uses client navigation instead of a full page reload. This trades potentially slower first visits to individual routes for less speculative initial loading.
- Map uses one lazily initialized, shared in-flight geometry request and decoded topology per browser module lifetime. Filter changes redraw the SVG from cached geometry instead of fetching and decoding the atlas again. HTTP errors, invalid topology and empty decoded features are retryable; geometry fetch/body consumption has a 15-second abort deadline. The existing pinned-major world-atlas CDN dependency remains; this change does not vendor the asset or verify the static country profiles. Map has no price consumer, so it no longer opens the market quote connection merely to show status; its header omits market status. Other quote pages retain the existing transport lifecycle.
- Memoize derived quote notice fields and timestamp on record changes. No change to quote validation, reconnect, poll interval, stale handling, alerts, portfolio or API cache policy.

## Baseline and measurement

PR #37 verified CI build run 46835418911: dashboard route 12.3 kB, 113 kB First Load JS; map 3.87 kB, 97.2 kB First Load JS; shared 87.2 kB. Record the corresponding PR build table and compare on the same Next version. Build sizes are not measured user-visible latency, transferred bytes or Core Web Vitals. Dynamic chunks can still be downloaded when the observer margin is reached immediately; no percentage speed improvement is promised. Browser DevTools Network/Performance (disable cache for initial load) or Lighthouse mobile profiles: compare main/preview, note device/network/cache, initial requests and JS, LCP/CLS/INP where available. Use normal testing, not production keepalive. Browser benchmark and cold-start validation remain pending.

## Tests and manual checks

Seven unit tests cover lazy single-flight caching, retry, independent resources, synchronous failures and mocked map HTTP/topology/decoding. Require existing frontend/backend CI, typecheck/build and previews. Verify scrolling and explicit Load now; hide/restore sections, compact layout and favourites; ensure rendered analytics still update with the feed; verify map route opens without a quote socket, filter repeatedly (one successful atlas request), leave/revisit, simulate CDN error and retry, and compare mobile layout. CDN outages and JS chunk failures can still affect optional panels; reload page for a failed dynamic chunk. No new packages, backend or hosting changes. EIA remains deferred. Issues #6/#7 remain open.
