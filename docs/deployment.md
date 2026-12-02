# Deployment guide

## Supported topology

| Component | Host | Public URL |
| --- | --- | --- |
| Frontend | Vercel | [commoditychain.duckdns.org](https://commoditychain.duckdns.org) |
| Backend | Existing Render Free service | [commoditychain-1xwi.onrender.com](https://commoditychain-1xwi.onrender.com) |
| API schema and interactive docs | FastAPI on Render | [API documentation](https://commoditychain-1xwi.onrender.com/docs) |

Render is the sole supported hosted backend. The frontend uses a fixed production Render origin and derived WSS origin, including deploy previews. Obsolete frontend backend-URL overrides are ignored. Development targets localhost separately.

## Backend configuration

The repository's [render.yaml](../render.yaml) describes the supported service:

- Root directory: `backend`.
- Python version: `3.11.9` in the hosted configuration.
- Build: `pip install -r requirements.txt`.
- Start: `uvicorn main:app --host 0.0.0.0 --port $PORT --workers 1 --timeout-graceful-shutdown 10`.
- Health path: `/api/health`.
- Manual deployment: `autoDeployTrigger: 'off'`.

Use the existing service. Configure `ALLOWED_ORIGINS` as `https://commoditychain.vercel.app,https://commoditychain.duckdns.org` to allow both the existing Vercel address and the custom domain. HTTP requests to the custom domain redirect to HTTPS. The DuckDNS IPv4 record points to `216.198.79.1`, as verified against Vercel's project recommendations on December 2, 2026; recheck Vercel before future DNS changes. Set optional `GROQ_API_KEY`, `NEWS_API_KEY`, and `EIA_API_KEY` privately in Render; do not put values in source or screenshots. Follow [Render migration](render-migration.md) for operational context and [Render-only cleanup](render-only-deployment.md) for owner-side retirement steps.

## Frontend configuration

Use `frontend` as the project root with the Next.js framework build. Install from the committed npm lockfile and build with `npm run build`. Production builds use the configured Render origin in source. Changing a backend endpoint requires a reviewed code change and frontend rebuild, not a `NEXT_PUBLIC_API_URL` override.

Preview origins need an explicit CORS decision; a working preview page alone does not demonstrate API connectivity. Review [connectivity](render-connectivity.md) when diagnosing HTTP/WSS failures.

## Verify a deployment

1. Record the deployed commit for both frontend and backend. A successful merge does not prove that a manual backend deployment occurred.
2. Check `/api/health` and `/api/ready`, then inspect observed-price counts and timestamps. Separate service availability from provider readiness.
3. Run the existing manual [production smoke workflow](../.github/workflows/render-production-smoke.yml) and review its artifacts using the [smoke guide](production-smoke.md).
4. Verify browser dashboard freshness states, HTTP/WSS connectivity, and the affected feature. Test unavailable data without introducing artificial quotes.
5. Follow the [launch checklist](launch-readiness.md) for dependency, accessibility, privacy, provider-terms, and broader operational gates. EIA remains subject to its documented integration limitations.

Render Free can sleep or encounter provider limits. A one-time smoke check does not establish uptime. Do not add artificial keepalive traffic to bypass host restrictions.

## Rollback

Use a known-good Render deployment and matching frontend release. Confirm their commit identities and repeat the relevant smoke checks. Do not reintroduce retired hosted backends as an undocumented fallback. Only the owner should change cloud secrets, billing, or service configuration after reviewing the relevant impact.
