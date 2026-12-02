# Manual Render production verification (#17)

After merge, open GitHub Actions → Render production smoke test → Run workflow, on main. Default excludes the AI request; select include_analyst only if you intend to consume one Groq request. The workflow is manual-only, uses the public Render service and production frontend origin, needs no credentials and has no deploy/merge/write permission. It may wake an idle instance. Do not schedule it or use it as a keepalive.

The report records first request latency (120-second liveness budget), exact allowed/denied HTTP CORS origin and analyst preflight, bounded readiness polling, all eight quote records and units/provenance, two sequential WebSocket connections, FX, India schema and source metadata, return correlation, WTI CSV and JSON exports, and news provider status. Optional AI checks one model response. Failure returns nonzero and uploads a report containing safe diagnostics, not raw provider bodies, API keys or answers. All-stale-but-genuine observations are accepted and counted separately, not called live; no usable prices fails readiness. News/FX unavailable fails the corresponding check. An empty valid news feed is allowed. Historical India review-due status is reported, not falsely treated as current.

## Acceptance and limits

- Run once after normal inactivity if possible. The first HTTP latency alone does not prove that Render was asleep; inspect Render logs and resource metrics. A second WebSocket handshake is not a full browser reconnect or broadcast cadence test.
- Check deployed main SHA in Render and Vercel dashboard; the script does not prove deployment identity, inspect private environment variables, or make browser requests. Verify production frontend connection and fallback, user alert triggering/reload, downloads, mobile layout and theme manually.
- Open the production-smoke artifact even if the run fails. Do not change credentials or provider quotas in response to generic errors; inspect logs privately. Review individual checks and stale/unavailable counts. A single passing run is not an uptime guarantee or a provider licensing audit.
- Render is the sole supported hosted backend; this workflow changes no deployment settings. Follow docs/render-migration.md and docs/render-connectivity.md for rollback to a previously verified Render deployment. No auto-closure of issues.
- The tests use mock HTTP and synthetic quote records; no live smoke run was executed during PR creation. The new workflow can be dispatched after it is present on main. Run the India official data review separately to verify #6.

Local invocation (from repo root, with the existing backend requirements installed): `python backend/scripts/production_smoke.py --output production-smoke.json`. Optional `--include-analyst`.
