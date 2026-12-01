# Render Free migration — staged verification (#17)

The Azure deployment is currently blocked by an OIDC identity mismatch at the Azure login step. This candidate does not modify or disable the Azure workflow, change Vercel production variables, or create paid infrastructure. Keep the migration issue open until runtime verification and cutover are complete.

## 1. Create the candidate service (before merging)

1. Sign in at https://dashboard.render.com and connect your GitHub account.
2. Create a Blueprint from ayushcmd/commoditychain. Select the branch `infra/issue-17-render-migration` and the root `render.yaml` file. Review the resource list; it should contain exactly one Free web service, no database or paid resources. Confirm the branch is the PR branch, not main. Automatic service deploys are off during verification.
3. If the Blueprint setup cannot select the branch, create a Web Service manually using that branch and these identical settings:

| Setting | Value |
| --- | --- |
| Runtime | Python |
| Region | Singapore (or an available free region if configuring manually) |
| Plan | Free |
| Root Directory | backend |
| Build | pip install -r requirements.txt |
| Start | uvicorn main:app --host 0.0.0.0 --port $PORT --workers 1 --timeout-graceful-shutdown 10 |
| Health check | /api/health |
| Auto-Deploy | Off |
| PYTHON_VERSION | 3.11.9 |
| ALLOWED_ORIGINS | https://commoditychain.vercel.app |

4. In Render Environment, add GROQ_API_KEY and NEWS_API_KEY privately if available and appropriate for your provider plans. Both are optional for price service startup. Yahoo Finance and the existing FX endpoint do not require these keys. Do not paste keys in source, logs, or issue comments. The AI and news functionality require valid provider configuration; API quota/plan restrictions still apply.
5. Deploy the PR branch. Copy the actual assigned HTTPS URL from the Render Dashboard. Do not assume a particular hostname.

## 2. Verify process and data readiness

Set BASE to the actual service origin (no trailing slash), e.g. on a Unix shell:

```sh
BASE=https://YOUR-ACTUAL-SERVICE.onrender.com
curl -i --max-time 120 "$BASE/api/health"
curl -i --max-time 30 "$BASE/api/ready"
curl -fsS --max-time 30 "$BASE/api/prices"
curl -i --max-time 30 -H "Origin: https://commoditychain.vercel.app" "$BASE/api/health"
```

- Liveness: HTTP 200 with status ok. This only establishes that the process can serve requests; Render uses this check so upstream failures don't cause restart loops.
- Readiness: HTTP 503 while warming or with zero complete genuine price records. HTTP 200 with ready/degraded once at least one usable provider or explicitly stale quote exists. Inspect counts and timestamps; HTTP 200 alone is not sufficient to approve migration. Readiness never calls the provider.
- Prices: expect configured commodity identities, explicit source/dataStatus/isSimulated fields and real source timestamps. Unavailable records are null, never fake prices. Check that genuine quotes render and that symbols/units match the intended instruments. A stale quote may be expected outside trading hours.
- HTTP CORS: the allowed origin receives its matching access-control-allow-origin header. Add the exact Vercel preview URL origin to ALLOWED_ORIGINS for preview testing (comma-separated). Do not broadly allow all Vercel subdomains. CORS is not authentication and does not restrict direct API clients or WebSockets.
- Check /docs, /api/news?commodity=gold (requires key for articles), /api/rates and a small analyst request if configured. See /docs for request schemas. Inspect provider status rather than assuming a successful HTTP response means data is correct.
- Connect to wss://YOUR-ACTUAL-SERVICE.onrender.com/ws/prices using a WebSocket client; verify a JSON quote array arrives and subsequent snapshots arrive, and reply {"pong":true} to application pings. Test disconnect/reconnect. Run a browser preview test as described below.

Startup schedules warmup without blocking ASGI startup. Each quote request waits at most eight seconds for the process-local shared refresh, then returns explicitly stale cached quotes or unavailable records. The upstream task continues; the next request can obtain completed data. Cancelling one caller does not cancel the shared refresh. Shutdown cancels asyncio tasks, but cannot forcibly stop an already running synchronous yfinance thread. Upstream requests remain sequential with existing provider timeouts; bounded worker pools, history cache and backoff remain issue #5.

## 3. Vercel preview only

- Use a Preview environment override scoped to the migration branch, or a separate temporary preview project if branch-specific environment variables are unavailable.
- Set NEXT_PUBLIC_API_URL to the actual Render HTTPS origin, with no trailing slash. Set NEXT_PUBLIC_WS_URL to the same origin using wss:// (or remove the override to derive it automatically). Do not include /api or /ws/prices in these base URLs.
- Add the exact preview origin to Render ALLOWED_ORIGINS. Redeploy that preview; Next.js public environment variables are embedded at build time.
- Verify dashboard, Explorer, charts, alerts, watchlist, exports, news, analyst, and HTTP fallback in browser developer tools. Check both REST and WS payloads and cold-start behavior after normal inactivity. Do not configure artificial keepalive jobs.
- Leave production Vercel variables and the Azure workflow as-is until all verification succeeds.

## 4. Cutover and rollback (separate approval)

After CI and the candidate runtime checks pass, review/merge the PR with owner approval. Point the Render service/Blueprint to main; remove obsolete branch-specific staging overrides as appropriate and verify the main commit before enabling automatic deploys. Do not delete the staging branch until this transition succeeds. Update production Vercel URL variables, redeploy, and verify again. Only after stable production verification, separately approve disabling Azure deployment and any Azure resource cleanup. Save old production variables for rollback; note that the current Azure deployment is blocked, so reverting its URL alone may not restore service.

## Free-tier limitations

Render Free is a hobby/testing tier (512 MB, shared CPU). It can sleep after 15 minutes without inbound traffic, with wake-up taking about a minute, and has an ephemeral filesystem, 750 instance hours per workspace/month, bandwidth/build allowances and outbound-traffic restrictions. A persistent WebSocket may keep the instance active if it receives inbound messages; this is normal client traffic, not an uptime guarantee. Cold starts may exceed the frontend's existing 45-second HTTP deadline; the fallback transport retries. Cache is process-local and lost on restart. One Uvicorn worker avoids duplicated caches and unnecessary memory. Verify actual provider access and memory usage; do not assume Yahoo Finance accepts Render IPs or that NewsAPI permits production use. Render docs: https://render.com/docs/free ; https://render.com/docs/blueprint-spec ; https://render.com/docs/health-checks ; https://render.com/docs/websocket .

## Automated checks

Run `cd backend && python -m unittest discover -s tests -v` after installing requirements. The existing PR workflow also runs frontend transport tests, TypeScript and build. Mocked tests do not prove cloud deployment success. The migration remains unverified until the candidate is deployed and tested.
