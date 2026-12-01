from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from models.commodity import Commodity
from services.commodity_service import get_all_prices, get_price_by_id, cache_readiness

router = APIRouter(prefix="/api", tags=["prices"])


@router.get("/prices", response_model=list[Commodity])
async def list_prices():
    """Return all commodity prices (served from cache, TTL 60s)."""
    return await get_all_prices()


@router.get("/prices/{commodity_id}", response_model=Commodity)
async def get_price(commodity_id: str):
    """Return a single commodity by id."""
    commodity = await get_price_by_id(commodity_id)
    if not commodity:
        raise HTTPException(status_code=404, detail=f"Commodity '{commodity_id}' not found")
    return commodity


@router.get("/ticker")
async def ticker():
    """Lightweight ticker payload — name, price, change% only."""
    commodities = await get_all_prices()
    return [
        {
            "id": c.id,
            "name": c.name,
            "price": c.price,
            "changePercent": c.changePercent,
            "currency": c.currency,
            **c.model_dump(include={"source", "sourceTimestamp", "fetchedAt", "dataStatus", "isStale", "isSimulated"}),
        }
        for c in commodities
    ]


@router.get("/health")
async def health():
    """Process liveness only: safe for platform health checks."""
    return {"status": "ok"}


@router.get("/ready")
async def readiness():
    """Market-data readiness without external network calls."""
    report = cache_readiness()
    return JSONResponse(report, status_code=200 if report["marketData"]["usableQuotes"] else 503)
