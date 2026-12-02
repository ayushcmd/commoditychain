import copy
import datetime as dt
import json
import unittest
from pathlib import Path
from scripts import india_review as review

TODAY = dt.date(2026, 12, 2)
FIXTURE = Path(__file__).parent / "fixtures" / "india_snapshot_2026_12_02.json"
URL = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1234567"
# Synthetic markup based on the published WPI headline structure.
WPI = """<h2>Provisional Wholesale Price Index (Base Year 2022-23)</h2>
<p>Posted On: 16 NOV 2026 12:00PM by PIB Delhi</p>
<p>All India Wholesale Price Index (WPI) inflation for October 2026 is
12.29 per cent on year-on-year (YoY) basis, compared to 11.39 per cent in September 2026.</p>"""
RSS = """<rss><channel><item><title>Provisional Wholesale Price Index</title>
<link>https://www.pib.gov.in/PressReleasePage.aspx?PRID=1234567</link></item>
<item><title>Consumer Price Index</title><link>https://example.org/?PRID=2</link></item>
</channel></rss>"""


class IndiaReviewTests(unittest.TestCase):
    def setUp(self):
        self.snapshot = json.loads(FIXTURE.read_text(encoding="utf-8"))
        self.previous = {**self.snapshot["macro"]["wpi_inflation_pct"],
                         "observedAt": "2026-09-30", "releaseDate": "2026-10-14"}

    def test_official_url_and_source_discovery(self):
        self.assertTrue(review.official_url(URL, "pib.gov.in"))
        for url in ("http://pib.gov.in/a", "https://pib.gov.in.evil.test/a", "https://user@pib.gov.in/a", "https://pib.gov.in:444/a"):
            self.assertFalse(review.official_url(url))
        found = review.pib_candidates(RSS)
        self.assertEqual(found["wpi_inflation_pct"], [URL])
        self.assertEqual(found["cpi_inflation_pct"], [])
        with self.assertRaises(ValueError):
            review.pib_candidates("<!DOCTYPE rss><rss/>")
        with self.assertRaises(ValueError):
            review.pib_candidates("<html/>")

    def test_ppac_and_rbi_discovery(self):
        html = '<a href="/uploads/DailyPriceMSHSD_Metro_01.12.2026.pdf">Current</a><a href="https://bad.test/DailyPriceMSHSD_Metro_01.12.2026.pdf">Fake</a>'
        self.assertEqual(len(review.ppac_candidates(html)), 1)
        self.assertEqual(len(review.rbi_candidates('<a href="/scripts/WSSView.aspx?Id=1">Weekly Statistical Supplement</a>')), 1)

    def test_wpi_candidate_dates_values_and_provenance(self):
        item = review.wpi_candidate(WPI, URL, self.previous, TODAY)
        self.assertEqual(item["value"], 12.29)
        self.assertEqual(item["observedAt"], "2026-10-31")
        self.assertEqual(item["releaseDate"], "2026-11-16")
        self.assertEqual(item["reviewAfter"], "2026-12-14")
        self.assertEqual(item["url"], URL)
        self.assertIsNone(review.wpi_candidate(WPI, URL, self.snapshot["macro"]["wpi_inflation_pct"], TODAY))

    def test_wpi_rejects_future_ambiguity_and_changed_base(self):
        for html in (WPI.replace("2022-23", "2024-25"), WPI.replace("16 NOV", "16 DEC"),
                     WPI + WPI.replace("12.29", "12.30"),
                     WPI.replace("on year-on-year", "on month-on-month")):
            with self.assertRaises(ValueError):
                review.wpi_candidate(html, URL, self.previous, TODAY)

    def test_failure_does_not_mutate_snapshot(self):
        before = copy.deepcopy(self.snapshot)
        def offline(url):
            raise OSError("offline")
        result = review.review(self.snapshot, TODAY, offline)
        self.assertEqual(self.snapshot, before)
        self.assertEqual(result["candidateUpdates"], {})
        self.assertEqual(set(result["errors"]), {"PIB", "PPAC", "RBI"})
        self.assertIn("fuel", result["reviewDue"])

    def test_candidate_report_never_mutates_input(self):
        self.snapshot["macro"]["wpi_inflation_pct"] = self.previous
        before = copy.deepcopy(self.snapshot)
        responses = {review.PIB: RSS, review.PPAC: "<html/>", review.RBI: "<html/>", URL: WPI}
        result = review.review(self.snapshot, TODAY, responses.__getitem__)
        self.assertEqual(result["candidateUpdates"]["wpi_inflation_pct"]["value"], 12.29)
        self.assertEqual(self.snapshot, before)
        self.assertEqual(result["publication"], "manual_review_required")
