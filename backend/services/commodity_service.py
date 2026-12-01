"""Observed Yahoo Finance quotes; no automatic synthetic fallback."""
import asyncio
import logging
import math
from datetime import datetime, timezone, timedelta

import yfinance as yf
from models.commodity import Commodity, PricePoint

logger = logging.getLogger(__name__)

COMMODITIES_CONFIG = [
    {"id": "crude-wti",   "name": "Crude Oil WTI", "ticker": "WTI",   "yf_symbol": "CL=F",  "unit": "per barrel",  "category": "energy",  "currency": "USD"},
    {"id": "crude-brent", "name": "Brent Crude",   "ticker": "BRENT", "yf_symbol": "BZ=F",  "unit": "per barrel",  "category": "energy",  "currency": "USD"},
    {"id": "natural-gas", "name": "Natural Gas",   "ticker": "NG=F",  "yf_symbol": "NG=F",  "unit": "per MMBtu",   "category": "energy",  "currency": "USD"},
    {"id": "gold",        "name": "Gold",          "ticker": "GC=F",  "yf_symbol": "GC=F",  "unit": "per troy oz", "category": "metals",  "currency": "USD"},
    {"id": "silver",      "name": "Silver",        "ticker": "SI=F",  "yf_symbol": "SI=F",  "unit": "per troy oz", "category": "metals",  "currency": "USD"},
    {"id": "copper",      "name": "Copper",        "ticker": "HG=F",  "yf_symbol": "HG=F",  "unit": "per lb",      "category": "metals",  "currency": "USD"},
    {"id": "aluminium",   "name": "Aluminium",     "ticker": "ALI=F", "yf_symbol": "ALI=F", "unit": "per lb",      "category": "metals",  "currency": "USD"},
    {"id": "platinum",    "name": "Platinum",      "ticker": "PL=F",  "yf_symbol": "PL=F",  "unit": "per troy oz", "category": "metals",  "currency": "USD"},
]


CACHE_TTL = 60
STALE_AFTER = timedelta(minutes=30)
_cache: dict[str, Commodity] = {}
_last_real: dict[str, Commodity] = {}
_cache_ts: datetime | None = None
_refresh_task: asyncio.Task | None = None
REQUEST_WAIT_SECONDS = 8


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _finite(value):
    try:
        number = float(value)
        return number if math.isfinite(number) else None
    except (TypeError, ValueError, OverflowError):
        return None


def _fetch_yfinance(symbol: str) -> dict | None:
    """Price and timestamp come from the same observed intraday bar."""
    try:
        ticker = yf.Ticker(symbol)
        bars = ticker.history(period="5d", interval="5m", auto_adjust=False, timeout=10)
        observations = []
        for idx, row in bars.iterrows():
            price = _finite(row.get("Close"))
            if price is not None and idx.tzinfo is not None:
                observations.append((idx, row, price))
        if not observations:
            return None
        observations.sort(key=lambda item: item[0])
        idx, row, price = observations[-1]
        stamp = idx.to_pydatetime().astimezone(timezone.utc)
        if stamp > _now() + timedelta(minutes=5):
            return None
        history = []
        previous_close = None
        try:
            daily = ticker.history(period="30d", interval="1d", auto_adjust=False, timeout=10)
            for day, record in daily.sort_index().iterrows():
                close = _finite(record.get("Close"))
                if close is None:
                    continue
                history.append(PricePoint(timestamp=day.strftime("%Y-%m-%d"), price=close))
                if day.date() < idx.date():
                    previous_close = close
        except Exception as exc:
            logger.warning("Daily history unavailable for %s: %s", symbol, type(exc).__name__)
        window = [r for t, r, _ in observations if t >= idx - timedelta(hours=24)]
        highs = [v for r in window if (v := _finite(r.get("High"))) is not None]
        lows = [v for r in window if (v := _finite(r.get("Low"))) is not None]
        return dict(price=price, previousClose=previous_close,
                    high24h=max(highs) if highs else None,
                    low24h=min(lows) if lows else None,
                    history=history, sourceTimestamp=stamp.isoformat())
    except Exception as exc:
        logger.warning("Yahoo Finance unavailable for %s: %s", symbol, type(exc).__name__)
        return None


def _identity(cfg):
    return {key: cfg[key] for key in ("id", "name", "ticker", "unit", "category", "currency")}


def _mark_age(quote: Commodity) -> Commodity:
    if quote.sourceTimestamp and quote.dataStatus == "provider":
        if _now() - datetime.fromisoformat(quote.sourceTimestamp) > STALE_AFTER:
            return quote.model_copy(update={"dataStatus": "stale", "isStale": True})
    return quote


def _observed(cfg, data) -> Commodity:
    price, previous = data["price"], data["previousClose"]
    change = round(price - previous, 4) if previous is not None else None
    pct = round(change / previous * 100, 4) if change is not None and previous else None
    return _mark_age(Commodity(
        **_identity(cfg), price=price, previousClose=previous, change=change,
        changePercent=pct, high24h=data["high24h"], low24h=data["low24h"],
        volume=None, marketStatus="unknown", history=data["history"],
        source="yahoo_finance", sourceTimestamp=data["sourceTimestamp"],
        lastUpdated=data["sourceTimestamp"], fetchedAt=_now().isoformat(),
        dataStatus="provider", isStale=False, isSimulated=False,
    ))


async def _fetch_all() -> list[Commodity]:
    results = []
    for cfg in COMMODITIES_CONFIG:
        data = await asyncio.to_thread(_fetch_yfinance, cfg["yf_symbol"])
        cid = cfg["id"]
        if data is not None:
            quote = _observed(cfg, data)
            previous = _last_real.get(cid)
            if previous and datetime.fromisoformat(quote.sourceTimestamp) < datetime.fromisoformat(previous.sourceTimestamp):
                quote = previous.model_copy(update={"dataStatus": "stale", "isStale": True})
            else:
                _last_real[cid] = quote
        elif cid in _last_real:
            quote = _last_real[cid].model_copy(update={"dataStatus": "stale", "isStale": True})
        else:
            quote = Commodity(**_identity(cfg), dataStatus="unavailable")
        results.append(quote)
    return results


def _stale() -> bool:
    return _cache_ts is None or (_now() - _cache_ts).total_seconds() >= CACHE_TTL


def _cached_snapshot(*, refreshing: bool = False) -> list[Commodity]:
    """Always return configured identities, with no invented numeric data."""
    result = []
    for cfg in COMMODITIES_CONFIG:
        quote = _cache.get(cfg["id"])
        if quote is None:
            quote = Commodity(**_identity(cfg), dataStatus="unavailable")
        elif refreshing and quote.dataStatus == "provider":
            quote = quote.model_copy(update={"dataStatus": "stale", "isStale": True})
        result.append(_mark_age(quote))
    return result


def cache_readiness() -> dict:
    """Read only process-local state; never contact an upstream provider."""
    records = _cached_snapshot(refreshing=_stale())
    counts = {status: sum(c.dataStatus == status for c in records)
              for status in ("provider", "stale", "unavailable")}
    complete = [c for c in records if c.source == "yahoo_finance" and not c.isSimulated
                and all(v is not None and math.isfinite(v)
                        for v in (c.price, c.previousClose, c.change, c.changePercent))]
    refreshing = _refresh_task is not None and not _refresh_task.done()
    if not complete:
        status = "warming" if refreshing or _cache_ts is None else "unavailable"
    else:
        status = "ready" if len(complete) == len(records) and counts["provider"] == len(records) else "degraded"
    return {
        "status": status,
        "marketData": {
            "configured": len(records), **counts, "usableQuotes": len(complete),
            "refreshInProgress": refreshing,
            "cacheUpdatedAt": _cache_ts.isoformat() if _cache_ts else None,
        },
    }


async def _refresh_cache():
    global _cache, _cache_ts
    try:
        fresh = await _fetch_all()
        _cache = {c.id: c for c in fresh}
        _cache_ts = _now()
    except Exception as exc:
        logger.warning("Price refresh failed: %s", type(exc).__name__)
        # Preserve prior genuine observations and avoid a tight retry loop.
        _cache = {c.id: c for c in _cached_snapshot(refreshing=True)}
        _cache_ts = _now()


async def get_all_prices() -> list[Commodity]:
    global _refresh_task
    if _stale():
        # No await between checking and publishing the task; one refresh per event loop.
        if _refresh_task is None or _refresh_task.done():
            _refresh_task = asyncio.create_task(_refresh_cache(), name="commodity-refresh")
        try:
            # A timed-out/disconnected caller must not cancel other callers' refresh.
            await asyncio.wait_for(asyncio.shield(_refresh_task), timeout=REQUEST_WAIT_SECONDS)
        except asyncio.TimeoutError:
            return _cached_snapshot(refreshing=True)
    return _cached_snapshot()


async def stop_price_refresh():
    global _refresh_task
    task, _refresh_task = _refresh_task, None
    if task is not None and not task.done():
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


async def get_price_by_id(cid: str) -> Commodity | None:
    return next((c for c in await get_all_prices() if c.id == cid), None)
