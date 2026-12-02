import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from routers import india


class IndiaSnapshotTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        fixture = Path(__file__).parent / "fixtures" / "india_snapshot_2026_12_02.json"
        p = patch.object(india, "SNAPSHOT_PATH", fixture)
        p.start()
        self.addCleanup(p.stop)

    async def test_fuel_snapshot_independent_of_quote(self):
        q = SimpleNamespace(price=100, isSimulated=False, source="yahoo_finance", dataStatus="provider", sourceTimestamp="2026-12-02T00:00:00Z")
        with patch.object(india, "_today", return_value=date(2026,12,2)), patch.object(india, "get_price_by_id", new=AsyncMock(return_value=q)):
            a = await india.india_prices()
            q.price = 70
            b = await india.india_prices()
        self.assertEqual(a["cities"], b["cities"])
        self.assertGreater(a["adjustment_inr"], 0)
        self.assertLess(b["adjustment_inr"], 0)
        self.assertEqual(a["fuelStatus"], "review_due")
        self.assertTrue(a["scenario"]["modelled"])

    async def test_invalid_snapshot_fails_closed(self):
        with patch.object(india, "_load", side_effect=ValueError("bad")), patch.object(india, "get_price_by_id", new=AsyncMock(return_value=None)):
            fuel = await india.india_prices()
            macro = await india.india_macro()
        self.assertEqual(fuel["cities"], [])
        self.assertEqual(fuel["fuelStatus"], "unavailable")
        self.assertEqual(macro["macro"], {})
        self.assertEqual(macro["status"], "unavailable")

    def test_review_boundary_and_source_validation(self):
        data = india._load(date(2026,12,2))
        self.assertEqual(india._metadata(data["fuel"], date(2026,11,16))["status"], "published")
        self.assertEqual(india._metadata(data["fuel"], date(2026,11,17))["status"], "review_due")
        with self.assertRaises(ValueError):
            india._metadata({**data["fuel"], "url": "https://example.com"}, date(2026,12,2))
        with self.assertRaises(ValueError):
            india._metadata(data["fuel"], date(2026,11,9))

    def test_trade_and_reserves_units(self):
        data = india._load(date(2026,12,2))
        self.assertAlmostEqual(data["macro"]["trade_deficit_usd_bn"]["value"], 89.35-49.47)
        self.assertAlmostEqual(data["macro"]["forex_reserves_usd_bn"]["value"], 700898/1000)
