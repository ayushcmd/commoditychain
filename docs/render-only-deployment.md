# Render-only deployment cleanup

## Repository audit — 2026-12-02

The user explicitly authorized retiring other hosted backend configurations. PR #40 was merged and functional checks passed before the cleanup. Render is the sole hosted API. Vercel and Netlify are frontend hosts, not alternative backend services; retain their frontend build/preview support.

| Finding | Repository action |
| --- | --- |
| .github/workflows/main_commoditychain-api.yml | Delete obsolete Azure build, OIDC login and deployment workflow (including its credential references). |
| backend/Procfile | Delete redundant generic hosting startup file; render.yaml defines the service start command. |
| Frontend API/WS URL overrides | Remove NEXT_PUBLIC_API_URL and NEXT_PUBLIC_WS_URL reads. All production builds use one fixed Render HTTPS origin and derived WSS origin; local development uses localhost:8000. |
| render.yaml | Retain the existing Free service, runtime, region, start command, health check, CORS and manual deploy settings; refresh comments. |
| README / migration / verification docs | Replace obsolete candidate-host and rollback instructions with Render-only operations. |
| GitHub Actions | Preserve functional CI, India review, Render production smoke and launch dependency audit. CI now triggers for changes to any workflow. |

No other alternate-host deployment file was found in the inspected tracked configuration and relevant backend/frontend source files. Do not interpret this as an audit of all past commits, external accounts, or currently deployed binaries. Historical issues, PRs, commits and logs are not rewritten. No cloud resource, repository setting, secret or hosted environment variable has been changed through this PR. Connector access to Actions secret/variable/environment listings was unavailable.

## Owner-side cleanup (after merge and deployment verification)

1. Confirm production Vercel deployment uses the merged commit and its network requests use only the Render HTTPS/WSS origin for CommodityChain API requests. Run the manual Render production smoke test. The application still contacts data providers via its backend and uses frontend font/map assets; these are not replacement backends.
2. In GitHub Settings → Secrets and variables → Actions, inspect repository and environment secrets/variables for obsolete Azure deployment credentials (previous workflow referenced AZUREAPPSERVICE_CLIENTID_*, AZUREAPPSERVICE_TENANTID_* and AZUREAPPSERVICE_SUBSCRIPTIONID_*). Remove only those dedicated to the retired service; check shared workflow/environment usage first. If an old workflow is still queued or running, cancel it; deleting the file does not cancel earlier runs. Check any separately configured integrations or deploy keys before removal.
3. In Vercel and Netlify frontend environment settings, delete obsolete NEXT_PUBLIC_API_URL and NEXT_PUBLIC_WS_URL entries from production, preview and development as applicable. They are ignored by the new code; redeploy production frontend to apply the fixed target. Do not delete unrelated provider keys, site verification settings, frontend projects or preview builds.
4. If an unused Azure App Service, identity or hosting plan still exists, inspect its resource dependencies, backups and billing privately. Revoke service-specific credentials and remove only resources confirmed dedicated to the retired backend. Check shared identity or resource groups before deleting. Repository cleanup does not stop cloud billing or delete cloud resources. No cloud account access or billing verification was available here.
5. Retain the existing Render service and required environment settings (including configured provider keys); do not create another service. No Render runtime changes are needed for this repository cleanup. Rollback is a known-good Render deployment and matching Vercel release, not another host.

## Acceptance

Regression tests enforce fixed production/local endpoints even with obsolete overrides, assert the old workflow/startup file is absent, and check the remaining workflow/config policy. Functional CI and frontend previews must pass before merging. Browser network verification and owner-side cleanup remain pending. This does not remediate the framework dependency security issue or other outstanding launch gates; EIA remains deferred.
