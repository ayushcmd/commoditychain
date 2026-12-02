"""
India price layer — city-wise petrol/diesel prices + macro data.
Published statistics and explicitly labeled illustrative legacy assumptions.
"""
import os
import logging
from datetime import datetime, timezone
from fastapi import APIRouter
from services.commodity_service import get_price_by_id

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/india", tags=["india"])

# Base retail prices (approximate, updated periodically)
# Formula: base + (crude_deviation * pass_through_rate)
# Indian government adjusts these based on crude + taxes

CITIES = [
    {"city": "Mumbai",    "state": "Maharashtra", "petrol_base": 106.31, "diesel_base": 94.27},
    {"city": "Delhi",     "state": "Delhi",        "petrol_base": 94.72,  "diesel_base": 87.62},
    {"city": "Bengaluru", "state": "Karnataka",    "petrol_base": 102.86, "diesel_base": 88.94},
    {"city": "Chennai",   "state": "Tamil Nadu",   "petrol_base": 100.75, "diesel_base": 92.34},
    {"city": "Kolkata",   "state": "West Bengal",  "petrol_base": 103.94, "diesel_base": 90.76},
    {"city": "Hyderabad", "state": "Telangana",    "petrol_base": 107.41, "diesel_base": 95.65},
    {"city": "Patna",     "state": "Bihar",        "petrol_base": 107.24, "diesel_base": 94.04},
    {"city": "Jaipur",    "state": "Rajasthan",    "petrol_base": 104.88, "diesel_base": 90.36},
    {"city": "Lucknow",   "state": "Uttar Pradesh","petrol_base": 94.65,  "diesel_base": 87.76},
    {"city": "Ahmedabad", "state": "Gujarat",      "petrol_base": 96.63,  "diesel_base": 92.38},
    {"city": "Pune",      "state": "Maharashtra",  "petrol_base": 104.91, "diesel_base": 91.47},
    {"city": "Bhopal",    "state": "Madhya Pradesh","petrol_base": 108.65, "diesel_base": 93.90},
]

# India macro baseline (2024 estimates)
INDIA_MACRO = {
    "gdp_growth_pct":        6.8,
    "cpi_inflation_pct":     5.1,
    "wpi_inflation_pct":     2.3,
    "trade_deficit_usd_bn":  22.5,
    "forex_reserves_usd_bn": 619.0,
    "inr_usd":               83.9,
    "crude_import_bn_usd":   157.0,
    "crude_import_share_pct": 85.0,
}

# Tax breakdown for Delhi petrol (approx)
PRICE_BREAKDOWN = {
    "base_price":       55.32,
    "freight":           0.23,
    "excise_duty":       19.90,
    "dealer_commission":  3.77,
    "vat":               15.39,
    "total":             94.72,
}

# Dated official releases, manually maintained; never shifted by commodity quotes.
PUBLISHED_MACRO = {
    "gdp_growth_pct": {"value": 7.9, "dataPeriod": "Jul-Sep 2026", "releaseDate": "2026-11-30", "source": "MoSPI", "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2343758&lang=1&reg=3"},
    "cpi_inflation_pct": {"value": 6.09, "dataPeriod": "Oct 2026 (provisional)", "releaseDate": "2026-11-12", "source": "MoSPI", "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2335416&lang=1&reg=3"},
    "wpi_inflation_pct": {"value": 12.29, "dataPeriod": "Oct 2026", "releaseDate": "2026-11-16", "source": "Ministry of Commerce and Industry", "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336762&lang=1&reg=3"},
}

CRUDE_REFERENCE_PRICE = 82.5  # USD/barrel reference for base prices
PASS_THROUGH_RATE     = 0.35  # INR change per $1 crude change (partial pass-through due to taxes)


@router.get("/prices")
async def india_prices():
    """City-wise petrol and diesel prices adjusted for current crude oil price."""
    crude = await get_price_by_id("crude-wti")
    crude_price = crude.price if crude and crude.price is not None else CRUDE_REFERENCE_PRICE
    crude_source = crude.source if crude and crude.price is not None else "reference_assumption"
    crude_status = crude.dataStatus if crude and crude.price is not None else "unavailable"

    deviation   = crude_price - CRUDE_REFERENCE_PRICE
    adjustment  = deviation * PASS_THROUGH_RATE

    cities = []
    for c in CITIES:
        cities.append({
            **c,
            "petrol": round(c["petrol_base"] + adjustment, 2),
            "diesel": round(c["diesel_base"] + adjustment * 0.85, 2),
            "modelled": True,
            "source": "Legacy illustrative baseline (unverified)",
            "dataPeriod": "Unknown; legacy assumptions",
            "calculatedAt": datetime.now(timezone.utc).isoformat(),
        })

    return {
        "crude_source": crude_source,
        "crude_data_status": crude_status,
        "crude_source_timestamp": crude.sourceTimestamp if crude else None,
        "crude_reference": CRUDE_REFERENCE_PRICE,
        "crude_current":   round(crude_price, 2),
        "crude_deviation": round(deviation, 2),
        "adjustment_inr":  round(adjustment, 2),
        "cities":          cities,
        "note": "Illustrative pump-price scenarios using unverified legacy city baselines and an uncalibrated pass-through coefficient. Not current retail prices.",
    }


@router.get("/macro")
async def india_macro():
    """India macro indicators + crude oil dependency metrics."""
    crude = await get_price_by_id("crude-wti")
    crude_price = crude.price if crude and crude.price is not None else CRUDE_REFERENCE_PRICE
    crude_source = crude.source if crude and crude.price is not None else "reference_assumption"
    crude_status = crude.dataStatus if crude and crude.price is not None else "unavailable"
    deviation   = crude_price - CRUDE_REFERENCE_PRICE

    # Keep observed statistics separate from scenario inputs. Do not turn
    # a new crude quote into a newly observed CPI, FX or trade statistic.
    adjusted = {key: item["value"] for key, item in PUBLISHED_MACRO.items()}
    metadata = {key: {**item, "modelled": False, "fetchedAt": None}
                for key, item in PUBLISHED_MACRO.items()}

    return {
        "crude_source": crude_source,
        "crude_data_status": crude_status,
        "crude_source_timestamp": crude.sourceTimestamp if crude else None,
        "macro": adjusted,
        "metric_metadata": metadata,
        "price_breakdown": PRICE_BREAKDOWN,
        "price_breakdown_note": "Illustrative historical tax breakdown, source/date unverified; not current taxes.",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }
