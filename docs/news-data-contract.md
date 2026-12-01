# News data contract

GET /api/news?commodity=gold&limit=12 returns an object, not the old unmarked article array.

- `commodity`: requested filter, one of the nine configured markets or all; invalid filters and limits outside 1–30 return HTTP 422.
- `status`: provider (successful upstream response, including a genuine empty result), stale (last successful response retained after a failure), unavailable (no usable cached response).
- `source`: newsapi when a provider response is available; null otherwise.
- `reason`: null on success; otherwise not_configured, rate_limited, timeout, provider_access_denied, provider_error, invalid_response or no_valid_articles.
- `fetchedAt`: UTC time of last successful provider request, distinct from each article's publication timestamp.
- `articles`: provider-supplied titles, publisher names, descriptions and original URLs, deduplicated and sorted by publication time. Only articles dated within the last seven days are retained. Missing descriptions remain empty. Root URLs, non-HTTP(S) URLs and malformed or removed records are rejected. Link structure is validated; individual publisher pages are not fetched or independently fact-checked. Paywalls and link rot remain possible.
- No mock articles, fabricated sentiment tags, or invented reading-time estimates.

## Caching and failures

Per-filter in-memory cache: 3 hours fresh, up to 48 hours since retrieval during provider failures, with a seven-day publication window. Each fetch requests up to 30 results, independent of the caller's limit. Concurrent requests for the same filter share a refresh. Failures cool down for 15 minutes; rate limits pause uncached requests across filters for at least an hour, honoring Retry-After up to 24 hours. This is process-local caching, not a distributed quota or persistence guarantee. Nine filters at a three-hour healthy refresh interval can make about 72 upstream requests per continuously running process per day; restarts, multiple instances, errors and shared accounts may increase usage. The UI retry button respects server caching.

Set NEWS_API_KEY in the backend environment; no key means an explicit unavailable/stale feed. The upstream request has a 10-second overall request deadline and uses a header instead of putting the key in the query string.

## Deployment and testing

Deploy compatible frontend and backend together. If rolling separately, deploy frontend first: it deliberately rejects legacy unmarked arrays rather than displaying old mock articles. The legacy frontend expects an array and cannot consume the new envelope.

Run `cd backend && python -m unittest discover -s tests -v`. MockTransport tests cover missing credentials, successful and empty responses, validation, caching, filter isolation, HTTP 429, cooldowns, timeout, stale expiry, recovery and access denial. The existing PR workflow runs these tests plus frontend type checks and the production build.

Actual provider credentials, commercial/production licensing, real provider availability and link accessibility need verification in the deployed environment. A valid provider key and plan that permits the deployment are required.
