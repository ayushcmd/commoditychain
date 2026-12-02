# CommodityChain

Commodity market research platform with timestamped energy and metals futures observations, historical analytics, economic snapshots and educational tools.

**Production frontend:** [commoditychain.vercel.app](https://commoditychain.vercel.app) · **Backend API:** [Render API docs](https://commoditychain-1xwi.onrender.com/docs) · **Public overview:** [About](https://commoditychain.vercel.app/about)

> Public beta / educational research. Prices may be delayed, stale or unavailable. No simulated market-price fallback. Hypothetical exposures and scenarios are not actual holdings or forecasts. No trading service or investment advice. Review [launch readiness](docs/launch-readiness.md) before a broader launch.

## Features

| Module | Description |
|---|---|
| Dashboard | Eight configured futures instruments, source/age labels, heatmap, historical risk comparison, local favourites and compact cards |
| Explorer | Available 1-week/1-month daily observations, moving averages, RSI and MACD |
| Map | Illustrative country profiles; not a current trade statistics dataset |
| Correlation | Pearson correlations of exact matched daily return intervals, sample counts |
| Converter | Unit and source-labeled FX conversion |
| Watchlist | Browser-local hypothetical unit exposures, coverage-aware valuation and price shock stress tests |
| Alerts | One-shot threshold evaluation on fresh quotes while the alerts page is open; browser notifications depend on permission |
| Export | Raw CSV and JSON observations |
| Reports | Frozen browser-generated HTML/JSON research snapshots; optional portfolio inclusion; browser Print to PDF |
| Calendar | Selected source-linked release dates, IST and review status |
| News | Provider-supplied filtered headlines, explicit freshness/availability |
| Learn | Introductory educational material; editorial review pending |
| Analyst | Groq-hosted AI analysis with bounded requests and provider context where available |
| Simulator | Illustrative India economic scenario assumptions, not calibrated forecasts |
| India | Source-linked published fuel and macro observations, review dates and separate hypothetical scenario |
| About | Public instrument registry and source/methodology overview |

## Stack and deployment

Next.js 14 and TypeScript frontend on Vercel; FastAPI, Python 3.11 and WebSockets on Render Free. Yahoo Finance futures provider, ExchangeRate-API, NewsAPI and optional Groq and EIA API integrations. Next.js 14 is outside the supported release lifecycle; a tested supported-version migration is required before declaring launch security complete. Render is the sole supported hosted backend; see [Render deployment](docs/render-migration.md), [connectivity](docs/render-connectivity.md) and [launch readiness](docs/launch-readiness.md).

## Local development

From the repository root, use separate terminals:

```bash
cd backend
python -m venv .venv
# Activate .venv using your shell's activation command.
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

```bash
cd frontend
npm ci
npm run dev
```

Frontend localhost:3000; API localhost:8000/docs. Set local configuration as below.

## Environment

Backend local .env (never commit real keys):

```dotenv
ALLOWED_ORIGINS=http://localhost:3000
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
NEWS_API_KEY=
EIA_API_KEY=
```

Frontend needs no backend URL environment variables. Development uses http://localhost:8000 and ws://localhost:8000; production builds (including deploy previews) use the fixed Render origin and its derived WSS origin.

Production Render environment: exact Vercel origin in ALLOWED_ORIGINS; configure provider keys privately. Render uses the assigned PORT and a single worker. Manual deployments are intentional; confirm deployed SHA after backend changes. Production frontend always uses the Render HTTPS/WSS origin. Obsolete backend URL overrides are ignored. EIA spot reference is optional and separate from the futures stream; current upstream timeout is deferred, not resolved.

See [Render-only cleanup and owner checklist](docs/render-only-deployment.md) for removing unused dashboard configuration safely.

## Checks

```bash
cd backend
python -m unittest discover -s tests -v
```

```bash
cd frontend
npm run test:realtime
npm run type-check
npm run build
```

GitHub Actions: Price provenance checks; manual Render production smoke test; India official data review; manual Launch dependency audit. Passing CI is not a guarantee of production uptime or security. See [production smoke](docs/production-smoke.md), [India snapshot maintenance](docs/india-snapshot-maintenance.md), [search discovery](docs/search-discovery.md), [frontend performance](docs/frontend-performance.md), and [launch readiness](docs/launch-readiness.md).

## API

- GET /api/health, /api/ready, /api/prices, /api/prices/{id}, /api/ticker
- GET /api/rates, /api/news, /api/correlation
- GET /api/india/prices, /api/india/macro, /api/reference-prices
- GET /api/export, /api/export/{id}
- POST /api/analyst, /api/simulate
- WS /ws/prices

API details: /docs on the backend. Never include provider secrets in requests to the frontend or in reports/screenshots.

## Data and privacy

Provider terms, redistribution rights and quotas must be reviewed by the operator before broader public use. Portfolio, alert and personalization preferences are stored in the browser, not synchronized across accounts. Reports include private position information only when opted in. AI queries are sent to the configured model provider by the backend. Browser-local data is not encrypted storage or a substitute for an account security model. Free hosting can sleep or be rate-limited; no artificial keepalive or uptime guarantee.
