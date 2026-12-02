"""Validated USD reference FX rates, with explicit source and freshness."""
import asyncio
import logging
import math
from datetime import datetime, timezone, timedelta
import httpx
from fastapi import APIRouter

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["fx"])
KEYS = ("USD", "INR", "EUR", "GBP", "JPY", "AUD", "CAD", "CNY", "SGD", "AED")
_cache = None
_retry_after = None
_lock = asyncio.Lock()


def _now():
    return datetime.now(timezone.utc)


def _parse(data, now):
    if data.get("result") != "success" or data.get("base_code") != "USD":
        raise ValueError("Invalid FX response")
    rates = data["rates"]
    selected = {}
    for key in KEYS:
        value = rates[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0:
            raise ValueError("Invalid FX rate")
        selected[key] = value
    if selected["USD"] != 1:
        raise ValueError("Invalid base rate")
    observed = datetime.fromtimestamp(data["time_last_update_unix"], timezone.utc)
    if observed > now + timedelta(minutes=5) or now - observed > timedelta(days=7):
        raise ValueError("Invalid FX observation time")
    return {"rates": selected, "source": "exchangerate-api", "observedAt": observed.isoformat(),
            "fetchedAt": now.isoformat(), "isFallback": False}


def _snapshot(now, failed=False):
    if _cache and now - datetime.fromisoformat(_cache["observedAt"]) <= timedelta(days=7):
        stale = failed or now - datetime.fromisoformat(_cache["observedAt"]) > timedelta(hours=36)
        return {**_cache, "status": "stale" if stale else "provider", "isStale": stale}
    return {"rates": {}, "source": None, "observedAt": None, "fetchedAt": None,
            "status": "unavailable", "isStale": False, "isFallback": False}


@router.get("/rates")
async def get_rates():
    global _cache, _retry_after
    async with _lock:
        now = _now()
        if _retry_after and now < _retry_after:
            return _snapshot(now, failed=True)
        if _cache and now - datetime.fromisoformat(_cache["fetchedAt"]) < timedelta(hours=1):
            return _snapshot(now)
        try:
            async with httpx.AsyncClient(timeout=8) as client:
                response = await asyncio.wait_for(client.get("https://open.er-api.com/v6/latest/USD"), timeout=10)
                response.raise_for_status()
                _cache = _parse(response.json(), _now())
                _retry_after = None
                return _snapshot(_now())
        except Exception as exc:
            logger.warning("FX request failed: %s", type(exc).__name__)
            _retry_after = _now() + timedelta(minutes=15)
            return _snapshot(_now(), failed=True)
