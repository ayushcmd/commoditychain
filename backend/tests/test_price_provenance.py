import csv
import io
import json
import unittest
from datetime import datetime, timezone, timedelta
from unittest.mock import patch

from services import commodity_service as svc
from routers import analyst, export, prices, correlation


def quote(minutes=0):
    return dict(price=101.25, previousClose=100.0, high24h=103.0, low24h=99.0,
                history=[], sourceTimestamp=(datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat())


async def body(response):
    return b"".join([chunk async for chunk in response.body_iterator])


class PriceProvenanceTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        svc._cache.clear()
        svc._last_real.clear()
        svc._cache_ts = None

    async def test_cold_failure_is_unavailable(self):
        with patch.object(svc, "_fetch_yfinance", return_value=None):
            result = await svc.get_all_prices()
        self.assertEqual(len(result), len(svc.COMMODITIES_CONFIG))
        for c in result:
            self.assertEqual(c.dataStatus, "unavailable")
            self.assertIsNone(c.price)
            self.assertIsNone(c.sourceTimestamp)
            self.assertIsNone(c.volume)
            self.assertEqual(c.marketStatus, "unknown")
            self.assertFalse(c.isSimulated)
            self.assertEqual(c.history, [])

    async def test_partial_failure_and_recovery(self):
        first = quote()
        with patch.object(svc, "_fetch_yfinance", side_effect=lambda symbol: first if symbol == "CL=F" else None):
            initial = await svc.get_all_prices()
        self.assertEqual(initial[0].dataStatus, "provider")
        self.assertEqual(initial[1].dataStatus, "unavailable")
        self.assertIsNone(initial[0].volume)
        self.assertEqual(initial[0].lastUpdated, first["sourceTimestamp"])
        svc._cache_ts = None
        with patch.object(svc, "_fetch_yfinance", return_value=None):
            failed = await svc.get_all_prices()
        self.assertEqual(failed[0].dataStatus, "stale")
        self.assertTrue(failed[0].isStale)
        self.assertEqual(failed[0].price, initial[0].price)
        self.assertEqual(failed[0].fetchedAt, initial[0].fetchedAt)
        self.assertEqual(failed[0].sourceTimestamp, initial[0].sourceTimestamp)
        svc._cache_ts = None
        with patch.object(svc, "_fetch_yfinance", return_value=quote()):
            recovered = await svc.get_all_prices()
        self.assertTrue(all(c.dataStatus == "provider" for c in recovered))

    async def test_old_provider_bar_and_ai_context(self):
        with patch.object(svc, "_fetch_yfinance", return_value=quote(120)):
            result = await svc.get_all_prices()
        self.assertTrue(all(c.isStale for c in result))
        context = analyst._build_price_context(result)
        self.assertIn("status=stale", context)
        self.assertIn("source=yahoo_finance", context)
        matrix = await correlation.correlation_matrix()
        self.assertEqual(matrix["ids"], [])
        self.assertEqual(matrix["provenance"][result[0].id]["dataStatus"], "stale")

    async def test_missing_previous_close_remains_null(self):
        data = quote()
        data["previousClose"] = None
        with patch.object(svc, "_fetch_yfinance", return_value=data):
            result = await svc.get_all_prices()
        self.assertIsNone(result[0].change)
        self.assertIsNone(result[0].changePercent)
        self.assertEqual(result[0].price, 101.25)

    async def test_ticker_and_exports_preserve_provenance(self):
        with patch.object(svc, "_fetch_yfinance", return_value=None):
            await svc.get_all_prices()
        ticker = await prices.ticker()
        self.assertIsNone(ticker[0]["price"])
        self.assertEqual(ticker[0]["dataStatus"], "unavailable")
        payload = json.loads(await body(await export.export_all(format="json")))
        self.assertEqual(payload["commodities"][0]["dataStatus"], "unavailable")
        self.assertIsNone(payload["commodities"][0]["price"])
        individual = json.loads(await body(await export.export_prices("gold", format="json")))
        self.assertEqual(individual["dataStatus"], "unavailable")
        self.assertIsNone(individual["current_price"])
        rows = list(csv.DictReader(io.StringIO((await body(await export.export_prices("gold", format="csv"))).decode())))
        self.assertEqual(rows[0]["dataStatus"], "unavailable")
        self.assertEqual(rows[0]["price"], "")


if __name__ == "__main__":
    unittest.main()
