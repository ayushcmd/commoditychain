# Explorer technical analysis

This frontend-only enhancement reuses the existing Yahoo Finance daily history (currently fetched as period=30d, interval=1d). It does not request more history, create synthetic observations or increase backend/provider load. Dates are exchange-session labels supplied by the backend, not proof of final settlement; the most recent daily bar can be incomplete. Cached history may be older than the latest quote. The UI discloses this, shows observation dates, and marks stale quotes. No claim of live or finalized daily closes.

## Definitions and availability

- SMA(10): arithmetic mean of the last ten observations; first value at observation 10.
- EMA(10): first ten-observation SMA as seed, then alpha=2/(10+1). No pre-seed estimates.
- RSI(14): first fourteen differences' average gains/losses followed by Wilder smoothing alpha=1/14; first value at observation 15. No losses and positive gains =100; no gains and positive losses=0; completely flat =50 by explicit convention. 30/70 are reference levels, not buy/sell signals.
- Standard MACD(12,26,9): fast EMA minus slow EMA; first line value at observation 26, first signal (9-period SMA-seeded EMA of valid MACD values) and histogram at 34. Typical 30-day history may not contain enough observations.
- Short MACD(5,10,4): deliberately nonstandard default suited to existing history; first line at 10, signal and histogram at 13. It is not equivalent to standard MACD.
- Histogram = MACD line minus signal line. All monetary series use the provider's quoted USD unit. RSI is unitless.

Periods count available daily observations, not calendar days or inferred trading sessions. Compute indicators across all returned valid history before filtering the visible 1W/1M calendar range (UTC date labels). Missing sessions are not filled or interpolated. Reject malformed, duplicate, impossible or future dates and nonfinite/absurdly large (absolute value above 1e12) price observations as an invalid series. Negative finite daily prices are supported by these indicators; recent-price percentage change is unavailable if the previous price is nonpositive. Limited initial history can materially change recursive indicators compared with longer-history chart platforms. No cross-provider equivalence is asserted.

Sources for general definitions: https://www.fidelity.com/learning-center/trading-investing/technical-analysis/what-is-technical-analysis and https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/overview?filter=Trend . Implementation uses the explicitly documented seeding conventions.

## Verification

Seven unit tests cover ordering/date validation, SMA/EMA, Wilder RSI including flat and directional series and reference values, MACD warm-up and standard/short presets, range independence and missing-value paths. CI also builds/type-checks. Browser: select each commodity, switch date ranges, toggle overlays, switch MACD preset, use keyboard/touch date slider and chart click, inspect stale and insufficient history, verify phone layout and source date. No browser or production data run performed during implementation. The existing backend, exports, correlation window, portfolio calculations and provider settings are unchanged. No Render redeploy needed. Original #6 and #7 remain open.

Educational charting only; no forecasts, trade execution, automatic signals, investment recommendations or performance guarantees.
