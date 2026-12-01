from pydantic import BaseModel, Field
from typing import Literal


class PricePoint(BaseModel):
    timestamp: str
    price: float


class Commodity(BaseModel):
    id: str
    name: str
    ticker: str
    unit: str
    category: Literal["energy", "metals", "agriculture", "other"]
    price: float | None = None
    previousClose: float | None = None
    change: float | None = None
    changePercent: float | None = None
    high24h: float | None = None
    low24h: float | None = None
    volume: float | None = None
    marketStatus: Literal["open", "closed", "pre-market", "unknown"] = "unknown"
    lastUpdated: str | None = None
    history: list[PricePoint] = Field(default_factory=list)
    currency: str = "USD"
    source: Literal["yahoo_finance"] | None = None
    sourceTimestamp: str | None = None
    fetchedAt: str | None = None
    dataStatus: Literal["provider", "stale", "unavailable"]
    isStale: bool = False
    isSimulated: bool = False
