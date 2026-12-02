# Instant market loading

The existing shared price connection restores a versioned localStorage snapshot synchronously on subscription after hydration. Cards, ticker and historical charts use the same records as live transport. No extra requests, keepalive, backend, dependency or paid service is introduced.

Only responses passing the shared transport validator are persisted. History and original observation timestamps are retained. Disk snapshots are always restored as stale until validated by the backend, so alerts and freshness-dependent calculations exclude them. A 30-second local timer ages active observations without network traffic. Cache retention is seven days, bounded by both save time and source observations, with a 2 MB limit. Corrupt JSON, incompatible versions, future timestamps, simulated data and expired snapshots are rejected. Storage failures fall back to normal transport.

Updates merge by instrument observation timestamp, then fetch timestamp. Older responses cannot roll prices back. Unavailable responses retain last-known observations marked stale. Existing HTTP cancellation, socket watchdogs, retry/backoff and polling remain intact. Stable component keys retain layout; numeric text uses tabular figures and color transitions respect reduced motion. Transport errors remain available internally but do not add a prominent notice when records are displayed.

## First-time visitors and shared startup data

No shared startup snapshot is published. Provider redistribution permission has not been established; the existing provider guide requires that review. A future approved static snapshot could be hosted with the frontend at no additional infrastructure cost, using the same validation, retention and provenance rules. It must come from genuine authorized observations and must not be generated during a build without an explicit data agreement.

First-time visitors, cleared/blocked storage and expired caches still wait for Render or see the existing unavailable/error state. Restoration occurs after React hydration, not in server-rendered HTML. Browser storage is user-editable and schema validation does not cryptographically authenticate its contents. Cached data never triggers fresh alerts until backend revalidation. No market observations or timestamps are fabricated.

## Validation

Local frontend suite: 110 passing; TypeScript passed. Windows production build compiled but failed prerendering the existing /social-image route in @vercel/og with Invalid URL. Hosted Linux build checks are reported on the PR.
