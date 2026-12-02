# Hypothetical portfolio and watchlist

The next product phase extends the existing Watchlist route rather than adding another account system or a second copy of saved positions. One hypothetical long position per commodity, entry price in USD per quoted unit, quantity in quoted units, optional edit/remove. Local browser storage uses the existing cc-watchlist key. No transactions, exchange orders, broker integration, realized returns, actual holdings or investment recommendations. No new packages or backend requests.

## Calculation

For each validated position, cost = entry price × quantity, marked value = positive genuine provider quote × quantity, unrealized PnL = marked value − cost, return = PnL / cost × 100. Portfolio return is cost-weighted, not an average of percentages. Allocation uses marked values of the priced subset. Fees, leverage, taxes, FX and futures contract size/expiry/rollover are excluded: this is educational unit-exposure modeling, not a futures portfolio calculator.

Missing/unavailable/simulated/mismatched/nonpositive quotes or invalid timestamps never create PnL. Old observations (>30 minutes) and explicitly stale quotes are included only as last-known estimates and counted separately. Unpriced positions stay visible; totals use matching cost and marked value from priced positions only, labeled partial when any positions are excluded. No priced positions means unavailable totals, not zero. Future timestamps beyond five minutes are rejected. This tool supports positive finite entry prices/quantities and quote marks between 1e-8 and 1e9, not negative futures pricing.

Frontend aluminium unit corrected to match backend (USD per metric tonne). Old aluminium entries without explicit units, or any mismatched unit/currency, are paused until the user re-enters both price and quantity; no automatic conversion. Other legacy entries are assumed to use the unchanged USD quote units. Invalid stored records are omitted with a warning; editing/removing a position rewrites validated records. Storage failure is surfaced; same-tab updates are synchronized, cross-tab events are observed, simultaneous tab writes are not transactional.

## Acceptance

CI tests cover weighted return, missing quote retention, stale marks, invalid provenance, legacy aluminium, malformed storage and explicit units. Browser test: create/edit/remove from Watchlist and Explorer, reload, check coverage and allocation, confirm legacy aluminium only after manually re-entering the correct units, use mobile and blocked local storage. No live browser test performed during implementation. Existing open issues #6 and #7 remain separate. No Render redeploy or hosting changes required.
