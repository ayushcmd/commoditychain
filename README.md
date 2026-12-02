<p align="center">
  <img src="frontend/public/logo.svg" alt="CommodityChain logo" width="80" height="80" />
</p>

# CommodityChain

<p align="center">
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-111111?style=for-the-badge&amp;logo=nextdotjs&amp;logoColor=white" alt="Next.js" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-149ECA?style=for-the-badge&amp;logo=react&amp;logoColor=white" alt="React" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" /></a>
  <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&amp;logo=python&amp;logoColor=white" alt="Python" /></a>
  <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&amp;logo=fastapi&amp;logoColor=white" alt="FastAPI" /></a>
  <br />
  <a href="https://d3js.org/"><img src="https://img.shields.io/badge/D3-F9A03C?style=for-the-badge&amp;logo=d3&amp;logoColor=111111" alt="D3" /></a>
  <a href="https://vercel.com/"><img src="https://img.shields.io/badge/Vercel-111111?style=for-the-badge&amp;logo=vercel&amp;logoColor=white" alt="Vercel" /></a>
  <a href="https://render.com/"><img src="https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&amp;logo=render&amp;logoColor=111111" alt="Render" /></a>
  <a href="https://github.com/ayushcmd/commoditychain/actions"><img src="https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&amp;logo=githubactions&amp;logoColor=white" alt="GitHub Actions" /></a>
</p>

**Understand commodity markets, explore their connections, and turn observations into research.**

CommodityChain brings energy and metals futures, historical analytics, India economic context, and educational tools into one workspace. Built for students, curious market watchers, and developers exploring financial data.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Price provenance checks](https://github.com/ayushcmd/commoditychain/actions/workflows/price-provenance.yml/badge.svg)](https://github.com/ayushcmd/commoditychain/actions/workflows/price-provenance.yml)

[Open dashboard](https://commoditychain.duckdns.org) · [API documentation](https://commoditychain-1xwi.onrender.com/docs) · [About & methodology](https://commoditychain.duckdns.org/about) · [Documentation](docs/README.md) · [Report a bug](https://github.com/ayushcmd/commoditychain/issues/new/choose)

## Dashboard preview

<p align="center">
  <a href="docs/assets/dashboard.png">
    <img src="docs/assets/dashboard.png" alt="CommodityChain desktop dashboard in dark mode, showing all eight futures cards, navigation, and the market heatmap" width="100%" />
  </a>
</p>

*Desktop dashboard preview supplied December 2, 2026. Click the image to view it at full resolution. Displayed values are a historical snapshot, not current quotes.*

## Why CommodityChain?

Commodity research often means switching between price screens, charts, economic releases, and spreadsheets. CommodityChain connects these views so you can:

- Compare eight configured energy and metals instruments with visible sources and observation times.
- Explore daily history, technical indicators, market performance, and relationships between returns.
- Model hypothetical exposures and price shocks without connecting a brokerage account.
- Connect global commodity movements with published India fuel and macro observations.
- Export observations or save a research snapshot for further study.

**Status: public beta for educational research.** Prices can be delayed, stale, or unavailable. There is no simulated market-price fallback. Scenarios are illustrative, and hypothetical exposures are not actual holdings. This project is not a trading service or investment advice. See [launch readiness](docs/launch-readiness.md) for outstanding work.

## What you can explore

| Area | Tools and behavior |
| --- | --- |
| Market dashboard | Timestamped price cards, source and freshness labels, market heatmap, historical comparisons, local favourites, and compact display settings |
| Historical research | Explorer with available 1-week/1-month daily observations, moving averages, RSI and MACD; matched daily-return correlations with sample counts |
| Portfolio experiments | Browser-local hypothetical unit exposures, coverage-aware valuation, and price shock stress tests |
| Research exports | CSV/JSON observations and frozen HTML/JSON reports, optional portfolio inclusion, and browser Print to PDF |
| News and calendar | Provider-supplied headlines with availability labels; selected source-linked release dates with IST and review status |
| AI analyst | Optional Groq-hosted analysis with bounded requests and provider context where available |
| India context | Source-linked published fuel and macro observations, review dates, and a separate illustrative scenario model |
| Learning tools | Introductory articles, illustrative country profiles, and unit/FX conversion with source labels |
| Price alerts | One-shot checks on fresh quotes while the alerts page is open; browser notifications require permission |

Configured instruments: WTI crude, Brent crude, natural gas, gold, silver, copper, aluminium, and platinum. Review the [instrument registry](https://commoditychain.duckdns.org/about) for identifiers and units. Optional EIA spot references are separate from the futures stream; availability remains subject to the [documented limitations](docs/eia-reference-prices.md).

## How it works

```mermaid
flowchart LR
    Sources[Market data and optional providers] --> API[FastAPI backend on Render]
    API -->|HTTP and WebSocket| UI[Next.js frontend on Vercel]
    UI --> Browser[Browser-local preferences and exposures]
    UI --> Files[CSV, JSON and HTML research exports]
```

The backend retrieves provider observations, caches results, and exposes prices and analytics through HTTP and WebSockets. The frontend presents availability and timestamps alongside research tools. A connected socket does not establish that a quote is fresh. See [architecture](docs/architecture.md) and the [price data contract](docs/price-data-contract.md).

## Tech stack



| Layer | Current repository implementation |
| --- | --- |
| Interface | Next.js 14 App Router, React 18, TypeScript |
| Styling and maps | Custom CSS, D3 Geo, TopoJSON |
| API and streaming | Python 3.11, FastAPI, Uvicorn, WebSockets |
| Futures observations | Yahoo Finance through `yfinance` |
| Other integrations | ExchangeRate-API, NewsAPI, optional Groq and EIA |
| Hosting | Vercel frontend; Render Free backend with manual deployment |
| Checks | Node test runner, TypeScript, Python unittest, GitHub Actions |

The repository currently pins Next.js 14.2.5. The existing [launch review](docs/launch-readiness.md) records framework and dependency remediation as outstanding; this documentation update does not resolve it.

## Get started

Use **Git, Python 3.11, Node.js 20, and npm**. Node 20 matches current CI configuration.

```bash
git clone https://github.com/ayushcmd/commoditychain.git
cd commoditychain
```

Create `backend/.env` with local configuration:

```dotenv
ALLOWED_ORIGINS=http://localhost:3000
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
NEWS_API_KEY=
EIA_API_KEY=
```

Provider keys are optional for starting the app. Features that need an unconfigured provider can be unavailable. Keep real keys private.

**Terminal 1 — backend (PowerShell):**

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

For macOS/Linux, use `python3.11 -m venv .venv` and `source .venv/bin/activate` instead of the environment creation and activation commands above. If PowerShell activation is restricted, use `.\.venv\Scripts\python.exe` directly for installation and startup.

**Terminal 2 — frontend:**

```bash
cd frontend
npm ci
npm run dev
```

Open the [local dashboard](http://localhost:3000) and [local API docs](http://localhost:8000/docs). Development uses `http://localhost:8000` and `ws://localhost:8000` automatically. No frontend backend-URL environment variables are required. Production builds and deploy previews use the fixed Render origin; see [getting started](docs/getting-started.md) for details and troubleshooting.

## Project layout

```text
commoditychain/
├── .github/       Community policies, issue/PR templates, and workflows
├── backend/       FastAPI routers, provider services, snapshots, and tests
├── docs/          Guides, data contracts, operations notes, and screenshots
├── frontend/      Next.js routes, components, research tools, and tests
├── LICENSE
├── README.md
└── render.yaml    Supported hosted backend configuration
```

## Development and documentation

Run backend checks from `backend/`:

```bash
python -m unittest discover -s tests -v
```

Run frontend checks from `frontend/`:

```bash
npm run test:realtime
npm run type-check
npm run build
```

Start with the [documentation index](docs/README.md), [contribution guide](.github/CONTRIBUTING.md), and [deployment guide](docs/deployment.md). GitHub Actions cover price provenance, manual production smoke checks, India data review, and a manual dependency audit. Passing functional checks does not establish production uptime or security.

## Data, privacy, and limitations

- Provider terms, quotas, and redistribution permissions need operator review before broader public use. The software license does not grant rights to third-party data.
- Portfolio entries, alerts, and display preferences stay in browser storage and do not synchronize across accounts. Browser storage is not encrypted account storage.
- Reports include private position information only when opted in. Review exports before sharing them.
- AI queries go through the backend to the configured model provider. Avoid entering confidential information.
- India snapshots, calendar entries, and illustrative Learn/Map content have different update and review cycles. Check their sources and review dates.
- Render Free can sleep; provider limits and outages can interrupt data. No uptime guarantee or artificial keepalive is provided.

Read the [provider guide](docs/market-data-providers.md), [financial data notes](docs/financial-data-accuracy.md), and [launch readiness checklist](docs/launch-readiness.md) before relying on or operating a deployment.

## Community and contact

Bug reports, documentation improvements, tests, and focused code contributions are welcome. Please read [Contributing](.github/CONTRIBUTING.md) and the [Code of Conduct](.github/CODE_OF_CONDUCT.md) first.

- **Bugs and ideas:** [GitHub Issues](https://github.com/ayushcmd/commoditychain/issues/new/choose)
- **Usage help:** [Support guide](.github/SUPPORT.md)
- **Private security reports:** [Security policy](.github/SECURITY.md)
- **Maintainer:** Ayush Raj — [@ayushcmd](https://github.com/ayushcmd)
- **Email:** [ayush_24a12res897@iitp.ac.in](mailto:ayush_24a12res897@iitp.ac.in)

## License

CommodityChain source code is available under the [MIT License](LICENSE). Third-party libraries, services, and datasets retain their own terms and notices.
