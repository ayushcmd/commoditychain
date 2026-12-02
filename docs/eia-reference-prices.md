# Optional EIA daily reference prices

Phase 2 adds a separate reference-data adapter and a manual Dashboard load action. EIA is **not** a replacement for Yahoo Finance futures: spot prices, observation times and instrument definitions differ. No changes to /api/prices, WS, alerts, portfolio, indicators, exports, correlation, simulation or primary provider behavior. No metals provider enabled.

## Official source verification (2026-12-02)

EIA API v2 offers free registration and permits services that retrieve/display/analyze its data, subject to its terms, attribution and applicable third-party rights. See https://www.eia.gov/opendata/terms-of-service.php and https://www.eia.gov/opendata/documentation.php ; registration at https://www.eia.gov/opendata/. No endorsement implied. EIA logo not used. Selected daily series and routes:
- RWTC (WTI Cushing spot), RBRTE (Brent spot), petroleum/pri/spt, USD/barrel. https://www.eia.gov/opendata/browser/petroleum/pri/spt
- RNGWHHD (Henry Hub spot), natural-gas/pri/fut, USD/MMBtu. https://www.eia.gov/opendata/browser/natural-gas/pri/fut?data=value&facets=series&frequency=daily&series=RNGWHHD%3B (the route also contains futures; exact spot series is mandatory).

API response uses expected series and unit metadata ($/BBL and $/MMBTU). Strict adapter rejects unexpected metadata rather than guessing. No live authenticated response was tested in development: schema verified against documentation/indexed series information, synthetic fixtures only. API activation and real response verification required before relying on data.

## Configuration and budget

After merge and green checks, manually redeploy Render backend from main and let Vercel deploy frontend. The endpoint /api/reference-prices returns three status records; with no EIA_API_KEY configured, no upstream call and explicit unavailable/not_configured. To activate, obtain your own free EIA API key through EIA; review terms, then set EIA_API_KEY as a secret environment variable on the Render service. Never paste a key into GitHub, Vercel frontend env, chat, source code, screenshots or public URLs. HTTPX INFO request URL logging is suppressed because authentication uses a query parameter. Do not enable HTTP client debug logging in production. No hosting settings have been changed by this PR.

Click Load reference prices on Dashboard. Calls are on demand, fixed series only; up to three concurrent requests, 8-second total request deadlines, max twelve rows per query, six-hour successful cache TTL, one-hour per-series failure cooldown and six-hour shared 429 cooldown. Healthy continuous demand at most ~12 requests/day per continuously running process; failures may retry after cooldown, restarts reset process-local state. Existing in-flight calls can finish after a 429. No distributed quota, persistence or background refresh. Free Render cold starts remain possible.

Status provider indicates a successful reference with observation age <=7 days; stale if older or refresh fails. Cache may be retained up to seven days after retrieval and observation age at most 30 days. Never replace dates with request time. Unavailable records have null price/date. Negative finite spot values permitted; no synthetic values or futures fallback. Source links are independent of API configuration. No guarantees of uninterrupted access or current market price.

## Verify

CI: parser and cache tests (mock provider, no credentials), frontend response validation, typecheck/build. After deploying, open /api/reference-prices (no key should return three unavailable records); configure EIA key only if desired, click Load reference prices, compare each observed date/unit/value to linked EIA history, check reload returns same fetchedAt within TTL. Verify existing /api/prices and /ws/prices unaffected. If actual units/schema mismatch, retain fail-closed behavior, capture sanitized response metadata only, then adjust adapter/tests. Browser verification and live authenticated API tests pending. Original #6/#7 remain open.
