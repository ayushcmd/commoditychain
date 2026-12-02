import unittest
from datetime import date, timedelta
from unittest.mock import AsyncMock, patch
from models.commodity import PricePoint
from routers import correlation as corr
from services import commodity_service as svc


def points(values, offset=0):
    return [PricePoint(timestamp=(date(2026, 11, 1) + timedelta(days=i+offset)).isoformat(), price=v)
            for i,v in enumerate(values)]


class CorrelationAccuracyTests(unittest.IsolatedAsyncioTestCase):
    def test_returns_not_price_levels(self):
        r = list(corr._returns(points([100, 110, 99, 108.9])).values())
        for actual, expected in zip(r, [.1, -.1, .1]):
            self.assertAlmostEqual(actual, expected)

    def test_pearson_direction_and_missing(self):
        x = [1, 2, 4, 1, 3]
        self.assertEqual(corr._pearson(x, x), 1)
        self.assertEqual(corr._pearson(x, [-i for i in x]), -1)
        self.assertIsNone(corr._pearson(x, [2]*5))
        self.assertIsNone(corr._pearson(x[:4], x[:4]))

    def test_return_intervals_do_not_bridge_invalid_closes(self):
        r = corr._returns(points([100, 0, 120, 130]))
        self.assertEqual(len(r), 1)
        self.assertEqual(next(iter(r))[0], date(2026, 11, 3))

    async def test_pair_alignment_and_sample_count(self):
        configs = svc.COMMODITIES_CONFIG[:2]
        def record(cfg, history):
            return svc._observed(cfg, dict(price=100, previousClose=99, high24h=101, low24h=98,
                history=history, sourceTimestamp=svc._now().isoformat()))
        first = points([100,101,103,102,105,108,107,109])
        second = points([200,202,206,204,210,216,214,218])
        with patch.object(corr, "get_all_prices", new=AsyncMock(return_value=[record(configs[0], first),record(configs[1], second)])):
            result = await corr.correlation_matrix()
        cell = result["matrix"][1]
        self.assertEqual(cell["corr"], 1)
        self.assertEqual(cell["samples"], 7)
        self.assertEqual(result["method"], "aligned_daily_simple_returns")
        # Same length but different dates: cannot imply correlation.
        with patch.object(corr, "get_all_prices", new=AsyncMock(return_value=[record(configs[0], first),record(configs[1], points([200,202,206,204,210,216,214,218], 10))])):
            result = await corr.correlation_matrix()
        self.assertEqual(result["matrix"][1]["samples"], 0)
        self.assertIsNone(result["matrix"][1]["corr"])

    def test_missing_session_does_not_match_different_interval(self):
        a = corr._returns(points([100,110,100,105]))
        b = corr._returns([p for i,p in enumerate(points([100,110,100,105])) if i != 1])
        self.assertEqual(len(a.keys() & b.keys()), 1)
