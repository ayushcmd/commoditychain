# Personalized dashboard

Phase 3 feature #3 adds a dashboard settings panel and accessible favourite buttons on price cards. Preferences are browser-local under cc-dashboard-preferences-v1, separate from saved positions, alerts and theme. Defaults retain all eight configured commodity cards in original order, detailed card layout and every analytical section.

## Behavior

- Star/unstar any configured commodity either on a price card or from the settings panel. Favourites appear first in configured order. Favourite-only mode intersects with the saved all/energy/metals price-card filter. Empty intersections show a clear empty state; no implicit return to all markets.
- Card identities come from the commodity registry, not quote availability. Missing records retain an unavailable card and favourite action. Duplicate feed identities do not produce duplicate cards.
- Compact mode hides the mini chart and high/low/previous-close footer while retaining price, unit, change and source/staleness labels. Detailed mode restores the original presentation.
- Toggle market heatmap, historical market intelligence and the optional EIA panel independently. Hiding a panel unmounts it; reopening uses its component defaults (and EIA still needs an explicit load). Filters in these analytical sections remain independent of price-card favourites, with original coverage rules. No changes to price calculations, report contents, portfolio, alerts, feed, EIA timeout or hosting.
- Preferences load after hydration, controls are disabled until ready. The parser accepts only version 1 and known fields, validates allowed values and deduplicates supported IDs. Invalid storage falls back to defaults. Writes read the latest stored preferences first; storage events synchronize tabs when there are no unsaved session edits. No transactional cross-tab guarantees. Storage errors are visible; edits can still work for the session and may not persist. Reset saves defaults for this key only; no other browser data is cleared. No accounts, remote preference sync or uploads.

## Verification

Seven pure regression tests cover defaults, malformed storage, field validation, immutable favorite toggling, ordering, empty/filter combinations, and serialization. CI/typecheck/build and preview checks must pass. Browser verification remains pending: star two commodities from different sectors, refresh and check persistence, select favourite-only, switch sector, unstar last match, choose compact/detailed, hide and restore each panel, reset (saved portfolio remains unchanged), open a second tab, and verify session warning with storage blocked. Test mobile and light/dark themes. Frontend only; no Render redeploy required. EIA issue deferred; #6 and #7 remain open.
