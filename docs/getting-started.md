# Getting started

## Prerequisites

Install Git, Python 3.11, and Node.js 20 with npm. These versions match the current repository's runtime/CI configuration; they are not a claim of long-term runtime support. See [launch readiness](launch-readiness.md) for the planned framework and dependency remediation.

```bash
git clone https://github.com/ayushcmd/commoditychain.git
cd commoditychain
```

Contributors should clone their fork and follow [Contributing](../.github/CONTRIBUTING.md).

## Configure the backend

Create `backend/.env`:

```dotenv
ALLOWED_ORIGINS=http://localhost:3000
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
NEWS_API_KEY=
EIA_API_KEY=
```

The backend loads this file during startup; existing process environment variables take precedence. Keep real values private. Groq enables the AI analyst; NewsAPI supplies headlines; EIA is an optional separate spot-reference integration with [documented limitations](eia-reference-prices.md). Empty keys can leave those features unavailable. The futures stream uses Yahoo Finance through `yfinance`; no Yahoo API key is configured here. Access and provider quotas still affect availability.

## Start the backend

In PowerShell, from the repository root:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

This invokes the environment directly and does not require activating a PowerShell script.

On macOS/Linux:

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

Open [local API docs](http://localhost:8000/docs). The health endpoint is [local health](http://localhost:8000/api/health); provider readiness is reported separately by [local readiness](http://localhost:8000/api/ready). An available process does not guarantee fresh observations.

## Start the frontend

In a separate terminal, from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open [the local dashboard](http://localhost:3000). Development targets the local backend at `http://localhost:8000` and `ws://localhost:8000`. You do not need `NEXT_PUBLIC_API_URL` or `NEXT_PUBLIC_WS_URL`; obsolete overrides are ignored.

`npm run build` creates a production frontend build, and `npm run start` serves it. Production builds, including previews, target the fixed hosted Render backend rather than your local API. Use `npm run dev` for local frontend/backend integration.

## First walkthrough

1. Open Dashboard and check the quote source, observation time, and freshness state.
2. Open Explorer and select an instrument to inspect the available daily observations.
3. Try Correlation and review the matched-return sample counts.
4. Add a hypothetical exposure in Watchlist and explore a price shock. Entries stay in this browser.
5. Export observations or create a research report. Review optional position inclusion before sharing.

AI, news, and reference feeds can be unavailable without provider configuration. Alerts evaluate while their page is open; they are not a background monitoring service.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Frontend cannot reach the API | Start Uvicorn on port 8000, use `npm run dev`, and inspect the browser request/error state |
| Browser reports a CORS failure | Set `ALLOWED_ORIGINS` to the exact frontend origin, including port, and restart the backend; if Next chose another port, update the origin |
| Port already in use | Stop the old development process or use a free port; the default frontend API target expects 8000 |
| Quotes are unavailable or stale | Check source timestamps and provider state; see [provider guidance](market-data-providers.md). Do not insert fabricated values |
| Hosted API is slow initially | Render Free may be waking from sleep; see [connectivity](render-connectivity.md) |
| AI/news is unavailable | Check the relevant server-side key and provider limits without publishing key values |
| Dependency installation fails | Confirm Python/Node versions and share a redacted error through [Support](../.github/SUPPORT.md) |

## Next steps

Read [architecture](architecture.md), [contribution checks](../.github/CONTRIBUTING.md), [deployment](deployment.md), or the full [documentation index](README.md).
