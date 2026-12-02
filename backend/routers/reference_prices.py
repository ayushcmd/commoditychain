"""Optional daily EIA spot references. Never used as futures quote fallback."""
import asyncio
import logging
import math
import os
from datetime import date, datetime, timedelta, timezone
from typing import Protocol

import httpx
from fastapi import APIRouter

router = APIRouter(prefix="/api", tags=["reference prices"])
logger = logging.getLogger(__name__)
TTL = timedelta(hours=6)
FAILURE_TTL = timedelta(hours=1)
RATE_LIMIT_TTL = timedelta(hours=6)
MAX_CACHE = timedelta(days=7)
STALE_AGE = timedelta(days=7)
MAX_AGE = timedelta(days=30)

SERIES = {
    "wti-spot": ("WTI Cushing spot", "RWTC", "petroleum/pri/spt", "$/BBL", "per barrel",
                 "https://www.eia.gov/dnav/pet/hist/RWTCd.htm"),
    "brent-spot": ("Brent spot", "RBRTE", "petroleum/pri/spt", "$/BBL", "per barrel",
                   "https://www.eia.gov/dnav/pet/hist/RBRTED.htm"),
    "henry-hub-spot": ("Henry Hub natural gas spot", "RNGWHHD", "natural-gas/pri/fut", "$/MMBTU", "per MMBtu",
                       "https://www.eia.gov/dnav/ng/hist/RNGWHHDD.htm"),
}


def _now():
    return datetime.now(timezone.utc)


class ReferenceFailure(Exception):
    pass


class ReferenceProvider(Protocol):
    async def fetch(self, series_id: str, key: str, now: datetime) -> dict: ...


def parse_eia(payload, series_id, now):
    _, code, _, units, _, _ = SERIES[series_id]
    if not isinstance(payload, dict) or payload.get("error") or not isinstance(payload.get("response"), dict):
        raise ReferenceFailure("invalid_response")
    rows = payload["response"].get("data")
    if not isinstance(rows, list) or not rows or len(rows) > 12:
        raise ReferenceFailure("invalid_response")
    points = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("series") != code or str(row.get("units", "")).upper() != units:
            raise ReferenceFailure("invalid_response")
        try:
            stamp = date.fromisoformat(row["period"])
            if stamp.isoformat() != row["period"] or stamp > now.date() or stamp in points:
                raise ValueError
            raw = row.get("value")
            if raw is None:
                continue
            if isinstance(raw, bool) or not isinstance(raw, (str, int, float)):
                raise ValueError
            value = float(raw)
            if not math.isfinite(value) or abs(value) > 1e9:
                raise ValueError
        except (ValueError, TypeError, KeyError, OverflowError):
            raise ReferenceFailure("invalid_response") from None
        points[stamp] = value
    if not points:
        raise ReferenceFailure("no_observations")
    latest = max(points)
    if now.date() - latest > MAX_AGE:
        raise ReferenceFailure("no_recent_observations")
    return {"price": points[latest], "observedOn": latest.isoformat(),
            "fetchedAt": now.isoformat()}


class EIAProvider:
    async def fetch(self, series_id, key, now):
        _, code, route, _, _, _ = SERIES[series_id]
        params = {"api_key": key, "frequency": "daily", "data[0]": "value",
                  "facets[series][]": code, "sort[0][column]": "period",
                  "sort[0][direction]": "desc", "offset": "0", "length": "12"}
        try:
            async with httpx.AsyncClient(timeout=6, follow_redirects=False) as client:
                response = await asyncio.wait_for(
                    client.get("https://api.eia.gov/v2/" + route + "/data/", params=params),
                    timeout=8)
            if response.status_code == 429:
                raise ReferenceFailure("rate_limited")
            if response.status_code in (401, 403):
                raise ReferenceFailure("access_denied")
            if response.status_code != 200:
                raise ReferenceFailure("provider_error")
            if len(response.content) > 262144:
                raise ReferenceFailure("invalid_response")
            return parse_eia(response.json(), series_id, _now())
        except (asyncio.TimeoutError, httpx.TimeoutException):
            raise ReferenceFailure("timeout") from None
        except (httpx.HTTPError, ValueError):
            raise ReferenceFailure("provider_error") from None


class ReferenceService:
    def __init__(self, provider: ReferenceProvider):
        self.provider = provider
        self.cache = {}
        self.failures = {}
        self.locks = {series_id: asyncio.Lock() for series_id in SERIES}
        self.rate_limited_until = None

    def snapshot(self, series_id, now, reason=None):
        name, code, _, _, unit, url = SERIES[series_id]
        base = {"id": series_id, "name": name, "series": code, "unit": unit,
                "currency": "USD", "instrument": "spot", "frequency": "daily",
                "source": "eia", "sourceUrl": url, "reason": reason}
        cached = self.cache.get(series_id)
        if cached and now - datetime.fromisoformat(cached["fetchedAt"]) <= MAX_CACHE:
            age = now.date() - date.fromisoformat(cached["observedOn"])
            if age <= MAX_AGE:
                return {**base, **cached, "status": "stale" if reason or age > STALE_AGE else "provider"}
        return {**base, "price": None, "observedOn": None, "fetchedAt": None,
                "status": "unavailable", "reason": reason or "no_observations"}

    async def get(self, series_id, key):
        async with self.locks[series_id]:
            now = _now()
            if not key:
                return self.snapshot(series_id, now, "not_configured")
            cached = self.cache.get(series_id)
            if cached and now - datetime.fromisoformat(cached["fetchedAt"]) < TTL:
                return self.snapshot(series_id, now)
            if self.rate_limited_until and now < self.rate_limited_until:
                return self.snapshot(series_id, now, "rate_limited")
            failure = self.failures.get(series_id)
            if failure and now < failure[0]:
                return self.snapshot(series_id, now, failure[1])
            try:
                self.cache[series_id] = await self.provider.fetch(series_id, key, now)
                self.failures.pop(series_id, None)
                return self.snapshot(series_id, _now())
            except ReferenceFailure as exc:
                reason = str(exc)
                now = _now()
                if reason == "rate_limited":
                    self.rate_limited_until = now + RATE_LIMIT_TTL
                self.failures[series_id] = (now + FAILURE_TTL, reason)
                logger.warning("EIA reference unavailable: %s (%s)", series_id, reason)
                return self.snapshot(series_id, now, reason)


service = ReferenceService(EIAProvider())


@router.get("/reference-prices")
async def get_reference_prices():
    key = os.getenv("EIA_API_KEY", "").strip()
    records = await asyncio.gather(*(service.get(series_id, key) for series_id in SERIES))
    return {"schemaVersion": 1, "records": records}
