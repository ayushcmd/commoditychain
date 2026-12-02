import math
import unittest
from datetime import timedelta
from pathlib import Path
from unittest.mock import AsyncMock, patch
import httpx
from fastapi import FastAPI
from routers import fx, india, simulator
from services.commodity_service import COMMODITIES_CONFIG


class FinancialDataTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        fx._cache = None
        fx._retry_after = None
        self.now = fx._now()
        self.app = FastAPI()
        for module in (fx, india, simulator):
            self.app.include_router(module.router)

    def payload(self):
        return {"result": "success", "base_code": "USD",
                "time_last_update_unix": self.now.timestamp(),
                "rates": {k: 1 if k == "USD" else 2 for k in fx.KEYS}}

    async def test_fx_validates_source_and_preserves_cached_data(self):
        payload = self.payload()
        with patch.object(fx.httpx.AsyncClient, "get", new=AsyncMock(return_value=httpx.Response(200, json=payload, request=httpx.Request("GET", "https://open.er-api.com")))):
            first = await fx.get_rates()
        self.assertEqual(first["status"], "provider")
        self.assertEqual(first["rates"]["INR"], 2)
        fx._cache["fetchedAt"] = (self.now - timedelta(hours=2)).isoformat()
        with patch.object(fx.httpx.AsyncClient, "get", new=AsyncMock(side_effect=httpx.ReadTimeout("test"))):
            stale = await fx.get_rates()
        self.assertEqual(stale["status"], "stale")
        self.assertEqual(stale["observedAt"], first["observedAt"])
        self.assertFalse(stale["isFallback"])

    async def test_cold_fx_failure(self):
        with patch.object(fx.httpx.AsyncClient, "get", new=AsyncMock(side_effect=httpx.ReadTimeout("test"))):
            result = await fx.get_rates()
        self.assertEqual(result["status"], "unavailable")
        self.assertEqual(result["rates"], {})

    def test_invalid_fx_payloads(self):
        for change in ({"base_code": "EUR"}, {"result": "error"}, {"rates": {}},
                       {"time_last_update_unix": 0}):
            with self.assertRaises((ValueError, KeyError)):
                fx._parse({**self.payload(), **change}, self.now)
        for value in (0, -1, float("nan"), True):
            data = self.payload()
            data["rates"]["INR"] = value
            with self.assertRaises(ValueError):
                fx._parse(data, self.now)

    async def test_simulator_rejects_invalid_inputs(self):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app), base_url="http://test") as client:
            for commodity, base, shock in (("silver", 50, 60), ("gold", 0, 1), ("gold", -1, 1),
                                            ("gold", 100, 181), ("gold", 100, 49), ("gold", 1e8, 1e8)):
                response = await client.post("/api/simulate", json={"commodity_id": commodity, "base_price": base, "shock_price": shock})
                self.assertEqual(response.status_code, 422)
            for commodity in simulator.COEFFICIENTS:
                response = await client.post("/api/simulate", json={"commodity_id": commodity, "base_price": 100, "shock_price": 110})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["model_version"], "illustrative-v1")
                self.assertTrue(all(math.isfinite(m["shocked"]) for m in response.json()["metrics"]))

    async def test_macro_does_not_modify_published_values_on_provider_failure(self):
        with patch.object(india, "SNAPSHOT_PATH", Path(__file__).parent / "fixtures" / "india_snapshot_2026_12_02.json"), patch.object(india, "_today", return_value=india.date(2026, 12, 2)), patch.object(india, "get_price_by_id", new=AsyncMock(return_value=None)) as provider:
            result = await india.india_macro()
            provider.assert_not_awaited()
            fuel = await india.india_prices()
        self.assertEqual(result["macro"]["gdp_growth_pct"], 7.9)
        self.assertFalse(result["metric_metadata"]["gdp_growth_pct"]["modelled"])
        self.assertNotIn("as_of", result)
        self.assertIsNone(fuel["crude_current"])
        self.assertIsNone(fuel["adjustment_inr"])
        self.assertEqual(fuel["fuelStatus"], "review_due")
        self.assertEqual(len(fuel["cities"]), 4)
        self.assertTrue(all(not c["modelled"] for c in fuel["cities"]))
        self.assertEqual(next(c["petrol"] for c in fuel["cities"] if c["city"] == "Delhi"), 102.12)
        self.assertTrue(all("last_updated" not in c for c in fuel["cities"]))

    def test_aluminium_unit(self):
        self.assertEqual(next(c["unit"] for c in COMMODITIES_CONFIG if c["id"] == "aluminium"), "per metric tonne")
