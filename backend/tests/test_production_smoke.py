import copy
import unittest
import httpx
from scripts import production_smoke as smoke

STAMP = "2026-12-02T04:30:00+00:00"


def quotes():
    return [{"id": cid, "unit": unit, "currency": "USD", "dataStatus": "provider",
             "source": "yahoo_finance", "sourceTimestamp": STAMP, "fetchedAt": STAMP,
             "isStale": False, "isSimulated": False, "price": 100,
             "history": [{"timestamp": "2026-12-01", "price": 99}]}
            for cid, unit in smoke.UNITS.items()]


class SmokeValidatorTests(unittest.TestCase):
    def test_valid_quotes_and_explicit_missing(self):
        data = quotes()
        data[0].update(dataStatus="unavailable", source=None, price=None, history=[])
        data[1].update(dataStatus="stale", isStale=True)
        self.assertEqual(smoke.quote_counts(data), {"provider": 6, "stale": 1, "unavailable": 1})

    def test_quotes_reject_bad_units_provenance_and_all_missing(self):
        for change in ({"unit": "per lb"}, {"isSimulated": True},
                       {"sourceTimestamp": "not a date"}, {"price": float("nan")}, {"id": "gold"}):
            data = quotes()
            data[-2].update(change)
            with self.assertRaises(smoke.CheckError):
                smoke.quote_counts(data)
        data = quotes()
        for q in data:
            q.update(dataStatus="unavailable", source=None, price=None, history=[])
        with self.assertRaises(smoke.CheckError):
            smoke.quote_counts(data)

    def test_readiness_counts_and_http_status(self):
        d = {"status": "degraded", "provider": {"name": "yahoo_finance"},
             "marketData": {"configured": 8, "provider": 4, "stale": 2,
                            "unavailable": 2, "usableQuotes": 6}}
        self.assertEqual(smoke.readiness(d, 200)[0], 6)
        with self.assertRaises(smoke.CheckError):
            smoke.readiness(d, 503)
        d["marketData"]["usableQuotes"] = 7
        with self.assertRaises(smoke.CheckError):
            smoke.readiness(d, 200)

    def test_fx_rejects_fallback_and_missing_rates(self):
        keys = ("USD", "INR", "EUR", "GBP", "JPY", "AUD", "CAD", "CNY", "SGD", "AED")
        d = {"status": "provider", "isFallback": False, "source": "exchangerate-api",
             "observedAt": STAMP, "fetchedAt": STAMP, "rates": dict.fromkeys(keys, 1)}
        self.assertEqual(smoke.fx_summary(d)["status"], "provider")
        for change in ({"isFallback": True}, {"rates": {"USD": 1}}, {"status": "unavailable"}):
            with self.assertRaises(smoke.CheckError):
                smoke.fx_summary({**d, **change})

    def test_exports_reject_error_payload_even_with_200(self):
        headers = {"content-type": "application/json", "content-disposition": "attachment; filename=x.json"}
        with self.assertRaises(smoke.CheckError):
            smoke.export_summary(httpx.Response(200, headers=headers, json={"error": "bad"}), "json")
        d = {"commodity": "Crude Oil WTI", "unit": "per barrel", "currency": "USD",
             "isSimulated": False, "dataStatus": "provider", "exported_at": STAMP, "history": []}
        self.assertEqual(smoke.export_summary(httpx.Response(200, headers=headers, json=d), "json")["status"], "provider")
        headers["content-type"] = "text/csv"
        r = httpx.Response(200, headers=headers,
                           text="date,price,currency,commodity,unit,source,dataStatus,isSimulated\n2026-12-01,99,USD,Crude Oil WTI,per barrel,yahoo_finance,provider,False")
        self.assertEqual(smoke.export_summary(r, "csv")["rows"], 1)


class SmokeRunnerTests(unittest.IsolatedAsyncioTestCase):
    async def test_failed_health_stops_other_requests_and_hides_body(self):
        seen = []
        def handle(request):
            seen.append(request.url.path)
            return httpx.Response(503, json={"secret": "should not be recorded"})
        async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
            report = await smoke.run(client=client)
        self.assertEqual(seen, ["/api/health"])
        self.assertFalse(report["passed"])
        self.assertEqual(report["checks"][0]["reason"], "Unexpected HTTP status 503")
        self.assertNotIn("should not be recorded", str(report))
