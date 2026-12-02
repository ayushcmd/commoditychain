# Market intelligence dashboard

Phase 3 adds a separate historical analysis section below the existing heatmap. No new requests, dependencies, API endpoints or hosting configuration. Existing heatmap, futures quote cards and optional EIA panel remain unchanged.

## Methodology

- 7 or 30 UTC calendar-day lookback (inclusive). The seven-day view often has fewer than six market observations and then intentionally shows no comparison; default is 30 days. Input history is limited to what the existing provider returns, not a guaranteed full window.
- Use all configured markets in the chosen sector scope that have a genuine, nonstale, matching-unit USD Yahoo quote, at least six valid positive daily observations in the window and latest history date within five days. Source age over 30 minutes or explicit stale status excludes a market. Missing, simulated, wrong-unit, duplicate or invalid records do not become zero. This can result in no comparison when markets are closed.
- The common date set is the intersection of exact daily observation labels for every eligible market. At least six shared observations and a recent common end date are required. Never interpolate or silently remove a market to increase overlap. Daily bars may include unfinished sessions, and matched date labels are not proof of simultaneous settlement.
- Each included asset is rebased to 100 on the first shared date. Sector series are simple averages of those fixed constituent normalized levels, equivalent to equal initial weights on this price-only hypothetical basket (not periodically rebalanced, not official indices). Coverage may be partial; constituents can change between snapshots or sector/range changes. No claim of cross-snapshot index continuity, total return or investable futures strategy.
- Commodity return is last normalized level minus 100. Interval volatility is sample standard deviation of consecutive shared-date simple percentage returns (at least five returns), without annualization. Intervals can span multiple calendar/trading days. Drawdown is the most negative observed peak-to-subsequent-trough percentage decline in that window; intraday moves are not captured.
- Show all configured markets in scope, including explicit exclusion reasons. Sort eligible rows by return, volatility, worst drawdown or name, then excluded rows. Highest volatility describes included history only. No statistical risk forecast or advice. Equal observation spacing in chart is not calendar spacing.

## Verification

Seven unit tests cover normalization, fixed-cohort sector averages, volatility, drawdown, exact shared dates, missing/stale/wrong-unit data, insufficient/invalid history and sector/range selection. CI and browser review required. On desktop/mobile check 30-day and 7-day views, sector filters, sorting, horizontal table scroll, unavailable and market-closure states, color and text contrast, and no new upstream requests. Existing EIA timeout deferred as requested; #6 and #7 remain open. Frontend-only; no Render redeploy.
