"""Pearson correlation of matching daily close-to-close returns."""
import math
from datetime import date
from fastapi import APIRouter
from services.commodity_service import get_all_prices

router = APIRouter(prefix="/api", tags=["correlation"])
MIN_SAMPLES = 5


def _returns(history):
    closes = {}
    for point in history:
        try:
            day = date.fromisoformat(point.timestamp[:10])
        except (ValueError, TypeError):
            continue
        closes[day] = point.price
    dates = sorted(closes)
    result = {}
    for start, end in zip(dates, dates[1:]):
        a, b = closes[start], closes[end]
        if math.isfinite(a) and math.isfinite(b) and a > 0 and b > 0:
            value = b / a - 1
            if math.isfinite(value):
                result[(start, end)] = value
    return result


def _pearson(xs, ys):
    n = len(xs)
    if n != len(ys) or n < MIN_SAMPLES:
        return None
    mx, my = sum(xs) / n, sum(ys) / n
    vx = sum((x - mx) ** 2 for x in xs)
    vy = sum((y - my) ** 2 for y in ys)
    # A constant return series has no defined correlation.
    if vx <= 1e-24 or vy <= 1e-24:
        return None
    numerator = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    return round(max(-1.0, min(1.0, numerator / math.sqrt(vx * vy))), 4)


@router.get("/correlation")
async def correlation_matrix():
    commodities = await get_all_prices()
    series, labels = {}, {}
    for c in commodities:
        if c.isSimulated or c.source != "yahoo_finance" or c.dataStatus == "unavailable":
            continue
        returns = _returns(c.history)
        if returns:
            series[c.id], labels[c.id] = returns, c.name
    ids = list(series)
    matrix = []
    for a in ids:
        for b in ids:
            # Require both endpoints of each return interval to match; do
            # not align different holiday/session gaps by array position.
            shared = sorted(series[a].keys() & series[b].keys())
            corr = _pearson([series[a][key] for key in shared],
                            [series[b][key] for key in shared])
            matrix.append({"a": a, "b": b, "name_a": labels[a], "name_b": labels[b],
                           "corr": corr, "samples": len(shared)})
    return {"ids": ids, "labels": labels, "matrix": matrix,
            "method": "aligned_daily_simple_returns", "minSamples": MIN_SAMPLES,
            "provenance": {c.id: c.model_dump(include={"source", "sourceTimestamp", "fetchedAt",
                            "dataStatus", "isStale", "isSimulated"}) for c in commodities},
            "note": "Pearson correlation of matched daily close-to-close returns. At least five matching intervals and nonconstant returns are required. Stale histories may be older; unavailable markets are excluded."}
