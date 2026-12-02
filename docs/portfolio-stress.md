# Hypothetical portfolio stress testing

The existing Watchlist page now contains a scenario workspace. Uses the same validated position values as portfolio analytics, no extra API requests, no new packages, no storage mutation or backend changes.

## Method

For each included long-only hypothetical unit exposure, baseline = provider mark × fixed quantity; shocked mark = baseline mark × (1 + shock/100); scenario value = baseline value × (1 + shock/100); signed contribution = baseline value × shock/100. Total scenario impact is the sum of position contributions. Percentage impact is total impact divided by included baseline. Scenario PnL versus entry cost is a separate measure, using the cost of the same included positions. Small differences from displayed rounded values are normal; underlying calculations are not rounded.

Default includes only positions valued with nonstale provider marks under the existing portfolio rules (genuine Yahoo USD quote, positive mark, matching unit/currency, valid observation timestamp). Explicit opt-in includes last-known marks; unavailable, simulated, unit-review and invalid inputs remain excluded. Show included/total coverage, per-position reason, stale count, and source timestamp. Baseline and scenario always use the identical eligible subset. No eligible positions means null totals, not zero. Sector share is based on the included baseline, not all saved holdings. Impact ranking sorts by absolute dollar contribution, retaining sign. Not statistical risk, volatility, VaR or probability.

Each shock ranges from -100% to +100% in 1 percentage-point UI steps; the pure calculator accepts finite decimals within bounds. -100% permits a hypothetical zero price. Negative scenario prices, leverage, fees, taxes, FX, margin, contract size, expiry, roll yield, short positions, correlations, price paths and second-order effects are not modeled. Presets (reset, broad -20%, broad +20%, energy +30%, mixed energy -25% / metals +10%) are arbitrary illustrative choices, not historical or forward-looking calibrations. No recommendations, execution or forecast. Custom changes are temporary, marks can change as the shared feed refreshes. Do not interpret this as a frozen historical backtest or a real futures portfolio.

## Verification

Seven pure calculation tests cover baseline reconciliation, independent shocks, sector totals, stale opt-in, unavailable/legacy/simulated marks, null totals, boundary validation and nonmutation. CI typecheck/build and deployment previews must pass. Browser: add two positions in different sectors, try presets, adjust each slider, verify matched before/after values and signed contributions, toggle stale inclusion when relevant, reset, remove a position, reload and confirm saved entries were not changed by scenarios; test mobile table scrolling. Browser verification pending. Original issues #6/#7 remain open. No Render redeploy required.
