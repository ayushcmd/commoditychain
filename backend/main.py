import asyncio
import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Load local configuration before routers read credentials. Hosted env takes precedence.
load_dotenv()

from routers.prices      import router as prices_router
from routers.websocket   import router as ws_router, _broadcast_loop
from routers.news        import router as news_router
from routers.fx          import router as fx_router
from routers.analyst     import router as analyst_router
from routers.simulator   import router as simulator_router
from routers.export      import router as export_router
from routers.india       import router as india_router
from routers.correlation import router as correlation_router
from routers.reference_prices import router as reference_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("main")
# EIA authenticates with a query parameter; suppress HTTP client URL logs.
logging.getLogger("httpx").setLevel(logging.WARNING)

ALLOWED_ORIGINS = [origin.strip() for origin in os.getenv("ALLOWED_ORIGINS", "*").split(",") if origin.strip()]


async def _warm_cache():
    from services.commodity_service import get_all_prices
    try:
        data = await get_all_prices()
        logger.info("Initial price snapshot: %d records, %d observed prices", len(data), sum(c.price is not None for c in data))
    except Exception as exc:
        logger.warning("Cache warm failed: %s", type(exc).__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    from services.commodity_service import stop_price_refresh
    logger.info("Starting CommodityChain backend v4")
    # Accept HTTP requests immediately; a provider outage must not block startup.
    tasks = [
        asyncio.create_task(_warm_cache(), name="price-cache-warmup"),
        asyncio.create_task(_broadcast_loop(), name="price-broadcast"),
    ]
    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await stop_price_refresh()


app = FastAPI(title="CommodityChain API", version="4.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in [
    prices_router, ws_router, news_router, fx_router,
    analyst_router, simulator_router, export_router,
    india_router, correlation_router, reference_router,
]:
    app.include_router(r)


@app.head("/", include_in_schema=False)
@app.get("/", include_in_schema=False)
async def root():
    return {"service": "CommodityChain API", "version": "4.0.0", "docs": "/docs"}

