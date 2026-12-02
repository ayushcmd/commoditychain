# Architecture

CommodityChain has a Next.js frontend and a FastAPI backend. The supported hosted topology is Vercel for the frontend and Render for the backend. Local development runs them separately on ports 3000 and 8000.

```mermaid
flowchart TD
    User[Browser] --> Frontend[Next.js routes and components]
    Frontend -->|HTTP requests| Routers[FastAPI routers]
    Routers --> Services[Provider service and cache]
    Services --> Yahoo[Yahoo Finance futures]
    Routers --> Providers[FX, news, optional AI and EIA providers]
    Snapshot[Published India snapshot] --> Routers
    Services --> Stream[WebSocket broadcast]
    Stream --> Frontend
    Frontend --> Storage[Browser-local preferences and exposures]
    Frontend --> Exports[Research files and observation exports]
```

## Code map

| Location | Responsibility |
| --- | --- |
| `backend/main.py` | Environment loading, app lifecycle, CORS, router registration, health/readiness |
| `backend/services/commodity_service.py` | Futures retrieval, cached observations, refresh and provider budget behavior |
| `backend/routers/` | Prices, streaming, FX, news, analyst, correlation, export, India, references, and scenarios |
| `backend/data/` | Reviewed published snapshots such as India observations |
| `backend/scripts/` | Production smoke checks and India review tooling |
| `frontend/src/app/` | App Router pages, route metadata, and recovery UI |
| `frontend/src/components/` | Dashboard sections, charts, navigation, and reusable interface elements |
| `frontend/src/hooks/` | Price connection state and browser-local preferences |
| `frontend/src/lib/` | Data contracts, analytics, portfolio math, reports, and transport helpers |
| `backend/tests/`, `frontend/tests/` | Backend unittest and frontend Node regression checks |

## Data boundaries

Quotes carry provenance and availability information. Source observation time and retrieval time have different meanings. A connected transport does not establish freshness. Missing observations must remain unavailable; spot references must not be substituted into the futures stream.

Historical analytics use available daily observations and disclose coverage or sample counts where applicable. Hypothetical positions and scenario assumptions are separate from provider observations. Published India and calendar snapshots have their own review cycles.

Portfolio, alert, and display data is browser-local rather than synchronized account storage. Research exports can optionally include private position data. AI requests pass through the backend to its configured provider. Provider keys belong on the server.

## Interfaces and operations

Explore request/response schemas in the [hosted API docs](https://commoditychain-1xwi.onrender.com/docs) or local `/docs`. Core interfaces include prices, rates, news, correlations, India observations, exports, analyst/scenario requests, and `/ws/prices`.

Read the [price contract](price-data-contract.md), [realtime transport](realtime-transport.md), [news contract](news-data-contract.md), and [financial calculations](financial-data-accuracy.md) before changing these boundaries. Deployment and operational constraints are in [deployment](deployment.md) and [launch readiness](launch-readiness.md).
