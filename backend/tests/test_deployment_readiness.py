"""Deployment readiness checks; no external provider or hosting credentials needed."""
import asyncio
import importlib
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import httpx

import main
from services import commodity_service as svc


def provider_quote():
    return {
        "price": 101.25, "previousClose": 100.0, "high24h": 103.0, "low24h": 99.0,
        "history": [], "sourceTimestamp": datetime.now(timezone.utc).isoformat(),
    }


class DeploymentReadinessTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        await svc.stop_price_refresh()
        svc._cache.clear()
        svc._last_real.clear()
        svc._cache_ts = None

    async def asyncTearDown(self):
        await svc.stop_price_refresh()
        svc._cache.clear()
        svc._last_real.clear()
        svc._cache_ts = None

    async def test_startup_and_health_do_not_wait_for_provider(self):
        started = asyncio.Event()
        async def blocked():
            started.set()
            await asyncio.Event().wait()

        async def exercise():
            async with main.lifespan(main.app):
                await started.wait()
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=main.app), base_url="http://test"
                ) as client:
                    response = await client.get("/api/health")
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json(), {"status": "ok"})
        with patch.object(svc, "get_all_prices", side_effect=blocked):
            await asyncio.wait_for(exercise(), timeout=2)

    async def test_readiness_is_cache_only_and_reports_provider_failure(self):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app), base_url="http://test"
        ) as client:
            with patch.object(svc, "_fetch_yfinance", return_value=None) as fetch:
                cold = await client.get("/api/ready")
                self.assertEqual(cold.status_code, 503)
                self.assertEqual(cold.json()["status"], "warming")
                self.assertEqual(cold.json()["marketData"]["usableQuotes"], 0)
                fetch.assert_not_called()
                await svc.get_all_prices()
                failed = await client.get("/api/ready")
                self.assertEqual(failed.status_code, 503)
                self.assertEqual(failed.json()["status"], "unavailable")
                self.assertEqual(fetch.call_count, len(svc.COMMODITIES_CONFIG))
                self.assertEqual(failed.json()["marketData"]["unavailable"], len(svc.COMMODITIES_CONFIG))
            svc._cache_ts = None
            with patch.object(svc, "_fetch_yfinance", return_value=provider_quote()):
                await svc.get_all_prices()
            ready = await client.get("/api/ready")
            self.assertEqual(ready.status_code, 200)
            self.assertEqual(ready.json()["status"], "ready")
            self.assertEqual(ready.json()["marketData"]["usableQuotes"], len(svc.COMMODITIES_CONFIG))

    async def test_cold_requests_share_refresh_and_return_bounded_unavailable_snapshot(self):
        release = asyncio.Event()
        async def slow_refresh():
            await release.wait()
            return [svc._observed(cfg, provider_quote()) for cfg in svc.COMMODITIES_CONFIG]

        with patch.object(svc, "_fetch_all", new=AsyncMock(side_effect=slow_refresh)) as fetch, patch.object(svc, "REQUEST_WAIT_SECONDS", .02):
            snapshots = await asyncio.gather(*(svc.get_all_prices() for _ in range(6)))
            self.assertEqual(fetch.await_count, 1)
            for snapshot in snapshots:
                self.assertEqual(len(snapshot), len(svc.COMMODITIES_CONFIG))
                self.assertTrue(all(c.dataStatus == "unavailable" and c.price is None for c in snapshot))
            self.assertTrue(svc.cache_readiness()["marketData"]["refreshInProgress"])
            release.set()
            await asyncio.wait_for(svc._refresh_task, timeout=1)
            recovered = await svc.get_all_prices()
            self.assertTrue(all(c.dataStatus == "provider" for c in recovered))
            self.assertEqual(fetch.await_count, 1)

    async def test_expired_cache_remains_stale_while_shared_refresh_runs(self):
        with patch.object(svc, "_fetch_yfinance", return_value=provider_quote()):
            original = await svc.get_all_prices()
        svc._cache_ts = None
        release = asyncio.Event()
        async def slow_refresh():
            await release.wait()
            return original
        with patch.object(svc, "_fetch_all", side_effect=slow_refresh), patch.object(svc, "REQUEST_WAIT_SECONDS", .02):
            fallback = await svc.get_all_prices()
            self.assertEqual(fallback[0].dataStatus, "stale")
            self.assertEqual(fallback[0].sourceTimestamp, original[0].sourceTimestamp)
            self.assertEqual(fallback[0].fetchedAt, original[0].fetchedAt)
            self.assertEqual(svc.cache_readiness()["status"], "degraded")
            release.set()
            await asyncio.wait_for(svc._refresh_task, timeout=1)

    async def test_cancelled_caller_does_not_cancel_shared_refresh(self):
        started, release = asyncio.Event(), asyncio.Event()
        async def slow_refresh():
            started.set()
            await release.wait()
            return [svc._observed(cfg, provider_quote()) for cfg in svc.COMMODITIES_CONFIG]
        with patch.object(svc, "_fetch_all", side_effect=slow_refresh):
            caller = asyncio.create_task(svc.get_all_prices())
            await started.wait()
            caller.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await caller
            self.assertFalse(svc._refresh_task.done())
            release.set()
            await asyncio.wait_for(svc._refresh_task, timeout=1)
            self.assertEqual(svc.cache_readiness()["status"], "ready")

    async def test_explicit_cors_allowlist(self):
        try:
            with patch.dict(os.environ, {"ALLOWED_ORIGINS": " https://preview.example.com , https://commoditychain.vercel.app "}):
                importlib.reload(main)
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=main.app), base_url="http://test"
                ) as client:
                    allowed = await client.get("/api/health", headers={"Origin": "https://preview.example.com"})
                    denied = await client.get("/api/health", headers={"Origin": "https://other.example.com"})
                    self.assertEqual(allowed.headers.get("access-control-allow-origin"), "https://preview.example.com")
                    self.assertNotIn("access-control-allow-origin", denied.headers)
        finally:
            importlib.reload(main)
