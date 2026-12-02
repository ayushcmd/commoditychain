import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

from routers import reference_prices as ref

NOW = datetime(2026, 12, 2, 12, tzinfo=timezone.utc)


def payload(code="RWTC", units="$/BBL", price="80.25", day="2026-12-01"):
    return {"response": {"data": [{"series": code, "units": units, "value": price, "period": day}]}}


class ParserTests(unittest.TestCase):
    def test_daily_numeric_and_string_values_preserve_observation_date(self):
        result = ref.parse_eia(payload(), "wti-spot", NOW)
        self.assertEqual(result["price"], 80.25)
        self.assertEqual(result["observedOn"], "2026-12-01")
        self.assertEqual(result["fetchedAt"], NOW.isoformat())
        result = ref.parse_eia(payload("RNGWHHD", "$/MMBTU", -0.5), "henry-hub-spot", NOW)
        self.assertEqual(result["price"], -0.5)

    def test_wrong_series_units_invalid_values_and_dates_fail_closed(self):
        for bad in [payload("RBRTE"), payload(units="$/GAL"), payload(price=True),
                    payload(price="NaN"), payload(price=float("inf")), payload(day="2026-12-03"),
                    payload(day="2026-11-31"), payload(day="2026-09-01"), payload(price=None),
                    {"error": "access denied"}, {"response": {"data": []}}]:
            with self.subTest(bad=bad), self.assertRaises(ref.ReferenceFailure):
                ref.parse_eia(bad, "wti-spot", NOW)

    def test_latest_available_observation_not_response_order(self):
        data = payload(day="2026-11-30", price=72)
        data["response"]["data"].extend(payload(day="2026-12-01", price=80)["response"]["data"])
        data["response"]["data"].extend(payload(day="2026-12-02", price=None)["response"]["data"])
        self.assertEqual(ref.parse_eia(data, "wti-spot", NOW)["price"], 80)
        data["response"]["data"].append(data["response"]["data"][0])
        with self.assertRaises(ref.ReferenceFailure):
            ref.parse_eia(data, "wti-spot", NOW)


class CacheTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.provider = AsyncMock()
        self.provider.fetch.return_value = ref.parse_eia(payload(), "wti-spot", NOW)
        self.service = ref.ReferenceService(self.provider)

    async def test_unconfigured_never_calls_provider(self):
        with patch.object(ref, "_now", return_value=NOW):
            r = await self.service.get("wti-spot", "")
        self.assertEqual(r["status"], "unavailable")
        self.assertEqual(r["reason"], "not_configured")
        self.assertIsNone(r["price"])
        self.assertEqual(r["instrument"], "spot")
        self.provider.fetch.assert_not_awaited()

    async def test_concurrent_reads_share_cache(self):
        with patch.object(ref, "_now", return_value=NOW):
            records = await asyncio.gather(*(self.service.get("wti-spot", "test-key") for _ in range(10)))
        self.provider.fetch.assert_awaited_once()
        self.assertTrue(all(r["price"] == 80.25 and r["status"] == "provider" for r in records))

    async def test_failure_returns_stale_then_expires_without_relabeling(self):
        with patch.object(ref, "_now", return_value=NOW):
            await self.service.get("wti-spot", "test-key")
        self.provider.fetch.side_effect = ref.ReferenceFailure("timeout")
        with patch.object(ref, "_now", return_value=NOW + timedelta(hours=7)):
            r = await self.service.get("wti-spot", "test-key")
            await self.service.get("wti-spot", "test-key")
        self.assertEqual(self.provider.fetch.await_count, 2)
        self.assertEqual(r["status"], "stale")
        self.assertEqual(r["observedOn"], "2026-12-01")
        self.assertEqual(r["fetchedAt"], NOW.isoformat())
        with patch.object(ref, "_now", return_value=NOW + timedelta(days=8)):
            r = await self.service.get("wti-spot", "test-key")
        self.assertEqual(r["status"], "unavailable")
        self.assertIsNone(r["price"])

    async def test_rate_limit_blocks_other_series_during_cooldown(self):
        self.provider.fetch.side_effect = ref.ReferenceFailure("rate_limited")
        with patch.object(ref, "_now", return_value=NOW):
            a = await self.service.get("wti-spot", "test-key")
            b = await self.service.get("brent-spot", "test-key")
        self.provider.fetch.assert_awaited_once()
        self.assertEqual(a["reason"], "rate_limited")
        self.assertEqual(b["reason"], "rate_limited")

    async def test_old_observation_is_stale_even_after_success(self):
        self.provider.fetch.return_value = ref.parse_eia(payload(day="2026-11-20"), "wti-spot", NOW)
        with patch.object(ref, "_now", return_value=NOW):
            r = await self.service.get("wti-spot", "test-key")
        self.assertEqual(r["status"], "stale")
        self.assertEqual(r["observedOn"], "2026-11-20")


if __name__ == "__main__":
    unittest.main()
