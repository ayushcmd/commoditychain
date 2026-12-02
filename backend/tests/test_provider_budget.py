import asyncio
import threading
import unittest
from datetime import timedelta
from unittest.mock import patch, MagicMock

from yfinance.exceptions import YFRateLimitError
from services import commodity_service as svc


class ProviderBudgetTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await svc.stop_price_refresh()
        svc._cache.clear()
        svc._last_real.clear()
        svc._history_cache.clear()
        svc._cache_ts = None
        svc._block_until = 0
        svc._rate_failures = 0

    async def asyncTearDown(self):
        await svc.stop_price_refresh()
        svc._cache.clear()
        svc._last_real.clear()
        svc._history_cache.clear()
        svc._cache_ts = None
        svc._block_until = 0
        svc._rate_failures = 0

    async def test_rate_limit_stops_provider_wide_work(self):
        ticker = MagicMock()
        ticker.history.side_effect = YFRateLimitError()
        with patch.object(svc.yf, "Ticker", return_value=ticker):
            result = await svc.get_all_prices()
            self.assertTrue(all(c.price is None for c in result))
            self.assertGreaterEqual(ticker.history.call_count, 1)
            self.assertLessEqual(ticker.history.call_count, svc.MAX_WORKERS)
            calls = ticker.history.call_count
            svc._cache_ts = None
            await svc.get_all_prices()
            self.assertEqual(ticker.history.call_count, calls)
            self.assertGreater(svc.provider_metrics()["cooldownSeconds"], 0)

    async def test_cooldown_recovery(self):
        svc._rate_limit()
        svc._block_until = 0
        data = dict(price=100, previousClose=99, high24h=101, low24h=98,
                    history=[], sourceTimestamp=svc._now().isoformat())
        with patch.object(svc, "_fetch_yfinance", return_value=data):
            result = await svc.get_all_prices()
        self.assertTrue(all(c.dataStatus == "provider" for c in result))
        self.assertEqual(svc._rate_failures, 0)

    async def test_parallel_work_is_bounded(self):
        lock = threading.Lock()
        active = peak = 0
        def fetch(symbol):
            nonlocal active, peak
            with lock:
                active += 1
                peak = max(peak, active)
            try:
                threading.Event().wait(.03)
                return None
            finally:
                with lock:
                    active -= 1
        with patch.object(svc, "_fetch_yfinance", side_effect=fetch) as mocked:
            await svc.get_all_prices()
            self.assertEqual(mocked.call_count, len(svc.COMMODITIES_CONFIG))
        self.assertGreater(peak, 1)
        self.assertLessEqual(peak, svc.MAX_WORKERS)

    async def test_timeout_does_not_queue_extra_threads(self):
        release = threading.Event()
        def fetch(symbol):
            release.wait(2)
            return None
        try:
            with patch.object(svc, "_fetch_yfinance", side_effect=fetch) as mocked, patch.object(svc, "TICKER_TIMEOUT", .02):
                await svc.get_all_prices()
                self.assertLessEqual(mocked.call_count, svc.MAX_WORKERS)
                svc._cache_ts = None
                await svc.get_all_prices()
                self.assertLessEqual(mocked.call_count, svc.MAX_WORKERS)
        finally:
            release.set()
            for future in list(svc._pending.values()):
                await asyncio.wrap_future(future)

    async def test_daily_history_reused(self):
        import pandas as pd
        stamp = pd.Timestamp.now(tz="UTC").floor("5min")
        bars = pd.DataFrame({"Close": [100.0], "High": [101.0], "Low": [99.0]}, index=[stamp])
        daily = pd.DataFrame({"Close": [98.0]}, index=[stamp - pd.Timedelta(days=1)])
        ticker = MagicMock()
        ticker.history.side_effect = lambda **kw: daily if kw["interval"] == "1d" else bars
        with patch.object(svc.yf, "Ticker", return_value=ticker):
            first = svc._fetch_yfinance("GC=F")
            second = svc._fetch_yfinance("GC=F")
            self.assertEqual(ticker.history.call_count, 3)
            self.assertEqual(first["previousClose"], 98)
            self.assertEqual(second["previousClose"], 98)
            svc._history_cache["GC=F"] = (svc._now() - timedelta(minutes=16), first["history"])
            svc._fetch_yfinance("GC=F")
            self.assertEqual(ticker.history.call_count, 5)
