# Market heatmap and sector performance

The Dashboard now includes an interactive heatmap, replacing the former stale-inclusive top-movers and sentiment summary. The existing detailed quote cards and quick-access links remain. No new network requests, backend endpoints, provider configuration or packages are needed.

## Methodology

Eight fixed, equal-size tiles correspond to the configured commodities; tile area is not trading volume, liquidity, market cap or portfolio weight. Color intensity uses absolute percentage-change thresholds of 1% and 3%; zero is neutral. Gray indicates an excluded or unavailable value, including stale observations even when a last-known percentage can be calculated. A selected tile reveals its status, last observed price, unit, timestamp and comparison dates.

- Default: simple percentage change from the provider previous close to the observed quote. Not a rolling 24-hour return. Requires a positive baseline and finite mark; signed negative futures marks can produce returns below -100%.
- Historical options: five or ten date intervals, based on the sorted union of available daily observation labels for all configured markets with valid quote provenance. Choose the newest label and the label five/ten intervals earlier. Require those exact two endpoints for every eligible comparison; no substitution or interpolation. The interval labels are not five/ten guaranteed exchange sessions or calendar days. Daily bars may include unfinished sessions. Historical endpoints older than five calendar days are marked stale. A sector filter does not alter the shared dates.
- Ranking requires genuine Yahoo Finance USD quotes matching configured units/category, valid timestamps no more than five minutes in the future, and no explicit stale flag or source age over 30 minutes. Stale quote/historical values may be displayed but not ranked. Missing/invalid baselines, duplicate records or malformed history are excluded. This intentionally yields fewer or zero ranked observations during market closures; it is not an uptime fault.
- Market breadth counts strictly positive, negative and zero eligible returns; gainers/losers contain only their respective signs. Sector means are equal-weight arithmetic averages of eligible returns, with explicit coverage counts; not tradable sector indices, forecasts or sentiment surveys. The market snapshot may contain asynchronously observed prices. No investment advice or trading signals.
- Timestamp-based freshness re-evaluates every 30 seconds without additional API calls. Source publication/final settlement status is not independently verified.

## Verification

Seven regression tests cover empty/partial coverage, stale and malformed inputs, actual signs and sector filtering, exact historical endpoints, old/invalid history and return/color boundaries. Before merge require CI/typecheck/build and preview checks. Browser test at desktop and mobile widths: all eight tiles, period toggles, sector toggles, keyboard tile selection, detail values and dates, empty ranking on stale/closed markets, retained existing quote cards and Quick Access. No actual browser test performed during implementation. Frontend-only change; no Render deployment required. Original issues #6 and #7 remain separate.
