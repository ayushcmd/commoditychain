# Yahoo Finance rate limiting and provider alternatives

The Render deployment logs reported YFRateLimitError for all eight markets. This is an upstream refusal, not proof of insufficient Render CPU/RAM. The update pins yfinance 1.8.0 (PyPI release 2026-11-03), makes provider exceptions visible, stops new work on a detected rate limit and preserves genuine cached prices. No proxies or attempts to evade provider controls. Updating does not guarantee access.

- Three worker threads maximum, no accumulating submission queue; an already-running synchronous call cannot be forcibly interrupted. Caller budget remains eight seconds. Ticker wait 15s, refresh wait 45s. Daily history cached 15 minutes, quote TTL 60s. Provider-wide cooldown 15 minutes, doubling on repeated rate-limit episodes to one hour. Already in-flight work may finish. No immediate retries. All state is process-local.
- /api/ready reports provider counters, cooldown and active workers alongside readiness. Counters count history-method invocations, not actual HTTP transactions inside yfinance.
- Healthy theoretical upper bound at 60 refreshes/hour: 480 intraday + 32 daily history calls/hour versus 960 previously. This is not a benchmark or provider quota guarantee.
- yfinance is unofficial and its project documentation states Yahoo data is intended for personal use. A public production dashboard needs appropriate data rights.

## Alternatives reviewed

| Provider | Free access | Suitability |
| --- | --- | --- |
| EIA Open Data | Free registration | Best candidate for separately labeled energy reference series (WTI, Brent, natural gas). Daily spot series are not equivalent to current futures. EIA reuse policy applies. |
| Alpha Vantage | Standard 25 requests/day; verified educational/open-source projects may qualify for expanded access | WTI, Brent, natural gas daily/weekly/monthly; copper/aluminium lower frequency; gold/silver spot endpoints. Verify individual access and redistribution terms. Not an eight-market minute-by-minute replacement. |
| Twelve Data | Basic 800 daily credits; limited trial symbols/entitlements | Verify commodities instruments, credits and public display rights; individual free plan is for personal/internal use, not assumed suitable for public production. |
| FRED | API registration, series-specific rights | Economic reference data; many series are delayed or monthly. Third-party rights may apply. |

Sources:
- https://pypi.org/project/yfinance/1.8.0/
- https://github.com/ranaroussi/yfinance/releases
- https://www.eia.gov/opendata/
- https://www.eia.gov/about/copyrights_reuse.php
- https://www.alphavantage.co/documentation/
- https://www.alphavantage.co/support/
- https://twelvedata.com/pricing
- https://twelvedata.com/pricing-business
- https://fred.stlouisfed.org/docs/api/terms_of_use.html

No secondary provider is enabled: the current schema and frontend explicitly require Yahoo futures provenance. A separate reference-data endpoint or a properly licensed equivalent-instrument provider requires explicit source, instrument type, units, observation frequency and timestamp, plus frontend/export/analyst changes. Never silently substitute spot prices for futures.

## Verification

Run CI and deploy this branch to a candidate service before production rollout. Check /api/health, /api/ready, /api/prices, WS snapshots, provider counters and actual Render logs. If Yahoo still refuses access, leave the cooldown intact and prioritize a separate licensed/reference-data integration. Do not declare market-data recovery until real observations arrive.
