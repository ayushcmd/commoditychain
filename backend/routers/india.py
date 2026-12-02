"""Dated official India snapshots; scenario outputs never overwrite observations."""
import json
import math
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo
from fastapi import APIRouter
from services.commodity_service import get_price_by_id

router = APIRouter(prefix="/api/india", tags=["india"])
SNAPSHOT_PATH = Path(__file__).resolve().parents[1] / "data" / "india_snapshot.json"
CRUDE_REFERENCE_PRICE = 82.5  # hypothetical comparison reference, not a pump-price observation
PASS_THROUGH_RATE = 0.35  # illustrative uncalibrated INR/litre per USD/barrel


def _today():
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()


def _number(value, positive=False):
    return (not isinstance(value, bool) and isinstance(value, (int, float))
            and math.isfinite(value) and (not positive or value > 0))


def _metadata(item, today):
    observed = date.fromisoformat(item["observedAt"])
    release = date.fromisoformat(item["releaseDate"])
    review = date.fromisoformat(item["reviewAfter"])
    parsed = urlparse(item["url"])
    if not observed <= release <= today or review < release:
        raise ValueError("Invalid snapshot dates")
    if parsed.scheme != "https" or parsed.hostname not in {"ppac.gov.in", "www.ppac.gov.in", "pib.gov.in", "www.pib.gov.in", "rbi.org.in", "www.rbi.org.in"} or parsed.username or parsed.password:
        raise ValueError("Invalid official source URL")
    if not isinstance(item["source"], str) or not item["source"].strip():
        raise ValueError("Missing source")
    return {k: item[k] for k in ("source", "url", "observedAt", "releaseDate", "reviewAfter")} | {
        "modelled": False, "fetchedAt": None,
        "status": "review_due" if today >= review else "published",
    }


def _load(today):
    data = json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))
    fuel = data["fuel"]
    _metadata(fuel, today)
    seen = set()
    for row in fuel["cities"]:
        if not isinstance(row["city"], str) or not row["city"] or row["city"] in seen or not isinstance(row["state"], str) or not all(_number(row[k], True) for k in ("petrol", "diesel")):
            raise ValueError("Invalid fuel observation")
        seen.add(row["city"])
    if not seen:
        raise ValueError("Empty fuel observations")
    for item in data["macro"].values():
        _metadata(item, today)
        if not _number(item["value"]) or not item["dataPeriod"]:
            raise ValueError("Invalid macro observation")
    return data


def _snapshot():
    today = _today()
    try:
        return _load(today), today
    except (OSError, ValueError, TypeError, KeyError, OverflowError):
        return None, today


@router.get("/prices")
async def india_prices():
    data, today = _snapshot()
    fuel = data["fuel"] if data else None
    meta = _metadata(fuel, today) if fuel else None
    cities = [{**c, **meta, "dataPeriod": meta["observedAt"]} for c in fuel["cities"]] if fuel else []
    crude = await get_price_by_id("crude-wti")
    usable = (crude is not None and not crude.isSimulated and crude.source == "yahoo_finance"
              and crude.dataStatus in ("provider", "stale") and _number(crude.price))
    price = crude.price if usable else None
    deviation = price - CRUDE_REFERENCE_PRICE if price is not None else None
    return {
        "schemaVersion": 2,
        "cities": cities,
        "fuelStatus": meta["status"] if meta else "unavailable",
        "fuelMetadata": meta,
        "coverage": "Four PPAC metro cities only; other city observations unavailable.",
        "crude_source": crude.source if usable else None,
        "crude_data_status": crude.dataStatus if usable else "unavailable",
        "crude_source_timestamp": crude.sourceTimestamp if usable else None,
        "crude_reference": CRUDE_REFERENCE_PRICE,
        "crude_current": price,
        "crude_deviation": round(deviation, 2) if deviation is not None else None,
        "adjustment_inr": round(deviation * PASS_THROUGH_RATE, 2) if deviation is not None else None,
        "scenario": {"modelled": True, "coefficient": PASS_THROUGH_RATE,
                     "note": "Hypothetical uncalibrated sensitivity versus USD 82.50/barrel, not a prediction of actual pump prices."},
        "note": "Published dated retail observations are never adjusted by crude prices. Review-due snapshots are historical, not current.",
    }


@router.get("/macro")
async def india_macro():
    # No Yahoo or other external request is required to serve published statistics.
    data, today = _snapshot()
    items = data["macro"] if data else {}
    return {
        "schemaVersion": 2,
        "macro": {key: item["value"] for key, item in items.items()},
        "metric_metadata": {key: {**item, **_metadata(item, today)} for key, item in items.items()},
        "status": "published" if items else "unavailable",
        "price_breakdown": {},
        "price_breakdown_note": "No verified dated tax breakdown available.",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }
