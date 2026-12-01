# CommodityChain

> Real-time commodity intelligence platform — live prices, AI analysis, India macro layer, news feed, alerts, and interactive tools.

![Dashboard Preview](./docs/dashboard.png)

**Frontend:** [commoditychain.vercel.app](https://commoditychain.vercel.app) &nbsp;·&nbsp; **Backend API:** [commoditychain-api-ayaveegddsfagxc8.centralindia-01.azurewebsites.net/docs](https://commoditychain-api-ayaveegddsfagxc8.centralindia-01.azurewebsites.net/docs)

---

## Features

| Module | Description |
|---|---|
| Dashboard | Live price cards, bar charts, top movers, market sentiment |
| Explorer | Full price history chart (1W/1M/3M/1Y), OHLC table, watchlist |
| Map | D3 world map — producer/consumer profiles for 20 countries |
| Correlation | 8×8 Pearson correlation heatmap (30-day rolling) |
| Converter | Currency + commodity unit + value converter with live FX rates |
| Watchlist | Hypothetical portfolio with live unrealised PnL |
| Alerts | Browser push notification price alerts (localStorage) |
| Export Data | CSV / JSON price history download |
| News | Commodity-filtered provider headlines with availability and freshness labels |
| Learn | Explainer articles — oil, gold, futures, copper, India context |
| Analyst | Groq Llama 3.3 70B chat with live price context + 3 persona modes |
| Simulator | India macro impact model — drag crude price, see petrol/inflation/INR |
| India  | City-wise petrol/diesel prices + tax breakdown + macro indicators |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 + TypeScript |
| Styling | Custom CSS variable design system (dark + light) |
| Backend | FastAPI + WebSockets |
| AI | Groq Llama 3.3 70B (free tier) |
| Price data | Yahoo Finance (provider observations, potentially delayed) |
| FX rates | open.er-api.com |
| News | NewsAPI + clearly marked cached feed (no mock fallback) |
| Frontend host | Vercel |
| Backend host | Azure App Service (existing); Render Free migration pending verification |
| CI/CD | GitHub Actions |

---

## Local Setup

```bash
# Terminal 1 — Backend
cd backend
py -3.11 -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` · API docs at `http://localhost:8000/docs`

---

## Environment Variables

**backend/.env**
```
ALLOWED_ORIGINS=http://localhost:3000
GROQ_API_KEY=           # console.groq.com — free
NEWS_API_KEY=           # newsapi.org — optional
WEBSITES_PORT=8000
```

**frontend/.env.local**
```
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

---

## Deployment

| Layer | Platform | Notes |
|---|---|---|
| Frontend | Vercel | Auto-deploy on push to `main` |
| Backend (existing) | Azure App Service | Existing GitHub Actions workflow remains enabled; deployment authentication currently blocked |
| Backend (candidate) | Render Free | Staged migration; see [deployment and verification guide](docs/render-migration.md) |

**Render migration:** root `render.yaml` defines a single free Python service, with manual deployment until verification. Do not change production Vercel variables or disable Azure until the candidate is verified.

**Azure App Service settings (existing):**
- Runtime: Python 3.11 · Linux
- Startup command: `uvicorn main:app --host 0.0.0.0 --port 8000`
- Always On: enabled
- WebSockets: enabled

---

## API Reference

| Method | Route | Description |
|---|---|---|
| GET | `/api/health` | Process liveness (no provider calls) |
| GET | `/api/ready` | Cached market-data readiness (503 until usable quotes exist) |
| GET | `/api/prices` | All commodity prices |
| GET | `/api/prices/:id` | Single commodity |
| GET | `/api/news` | News feed with source, availability and fetch timestamp |
| GET | `/api/rates` | Live FX rates |
| POST | `/api/analyst` | AI analysis (Groq) |
| POST | `/api/simulate` | India macro shock model |
| GET | `/api/export/:id` | CSV/JSON download |
| GET | `/api/india/prices` | City-wise petrol/diesel |
| GET | `/api/correlation` | Pearson matrix |
| WS | `/ws/prices` | Live price stream |

---

## Project Structure

```
commoditychain/
  backend/
    main.py                    # FastAPI app, 9 routers
    requirements.txt
    services/
      commodity_service.py     # Yahoo Finance, explicit stale/unavailable states
    routers/
      prices.py / websocket.py / news.py / fx.py
      analyst.py / simulator.py / export.py
      india.py / correlation.py
  frontend/src/
    app/                       # 13 pages (Next.js App Router)
    components/
      Navbar.tsx               # Grouped nav with icons
      PriceCard.tsx / Ticker.tsx / StatsBar.tsx
    hooks/
      usePrices.ts / useTheme.ts / useWatchlist.ts
    lib/
      api.ts / constants.ts / utils.ts
  .github/
    workflows/
      main_commoditychain-api.yml   # Azure backend deploy
```

---

## Build Phases

| Phase | Features |
|---|---|
| 1 | Dashboard, live prices, WebSocket, dark mode |
| 2 | Explorer, News, Converter, Watchlist |
| 3 | AI Analyst, Shock Simulator, Alerts, Learn |
| 4 | Global Map, Correlation Matrix, Export, India Layer |

---

*Built by Ayush Raj
*Stack: Next.js 14 · FastAPI · Groq · Yahoo Finance · Vercel · Azure / planned Render*

<!-- open-workers:bottom:start -->
## License

Licensed under [Apache License 2.0](LICENSE).
<!-- open-workers:bottom:end -->
