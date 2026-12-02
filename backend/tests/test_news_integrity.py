"""Offline tests for NewsAPI provenance, caching and failure states."""
import asyncio
import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import httpx
from fastapi import FastAPI

from routers import news


class NewsIntegrityTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        news._cache.clear()
        news._failures.clear()
        news._rate_limited_until = None
        self.now = datetime(2026, 1, 10, 12, tzinfo=timezone.utc)
        self.calls = []
        self.clock = patch.object(news, "_now", side_effect=lambda: self.now)
        self.clock.start()
        self.addCleanup(self.clock.stop)
        self.env = patch.dict(os.environ, {"NEWS_API_KEY": "test-only-key"})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.client_class = httpx.AsyncClient
        self.handler = lambda request: httpx.Response(200, json={"status": "ok", "articles": []})

        async def handle(request):
            self.calls.append(request)
            return self.handler(request)

        self.transport = patch.object(news.httpx, "AsyncClient", side_effect=lambda **kwargs:
            self.client_class(transport=httpx.MockTransport(handle), **kwargs))
        self.transport.start()
        self.addCleanup(self.transport.stop)

    def article(self, slug="gold-market", **updates):
        return {
            "title": "Gold and silver futures market report",
            "source": {"name": "Test publisher"},
            "url": "https://example.com/news/" + slug,
            "publishedAt": (self.now - timedelta(hours=2)).isoformat(),
            "description": None,
            **updates,
        }

    def success(self, *articles):
        self.handler = lambda request: httpx.Response(
            200, json={"status": "ok", "articles": list(articles)}
        )

    async def feed(self, commodity="gold", limit=12):
        return await news.get_news(commodity=commodity, limit=limit)

    async def test_missing_key_has_no_fake_articles_or_upstream_request(self):
        with patch.dict(os.environ, {"NEWS_API_KEY": ""}):
            result = await self.feed()
        self.assertEqual(result["status"], "unavailable")
        self.assertEqual(result["reason"], "not_configured")
        self.assertIsNone(result["source"])
        self.assertIsNone(result["fetchedAt"])
        self.assertEqual(result["articles"], [])
        self.assertEqual(len(self.calls), 0)

    async def test_success_validates_deduplicates_and_sorts(self):
        newer = self.article("newer")
        older = self.article("older", publishedAt=(self.now - timedelta(days=1)).isoformat())
        self.success(older, newer, newer,
                     self.article(url="https://example.com/"),
                     self.article(url="javascript:alert(1)"),
                     self.article(url="https://user:pass@example.com/news"),
                     self.article(source=None), self.article(title="[Removed]"),
                     self.article(publishedAt="not-a-date"),
                     self.article(publishedAt=(self.now + timedelta(hours=1)).isoformat()),
                     self.article(publishedAt=(self.now - timedelta(days=8)).isoformat()))
        result = await self.feed(limit=30)
        self.assertEqual(result["status"], "provider")
        self.assertEqual(result["source"], "newsapi")
        self.assertIsNone(result["reason"])
        self.assertEqual(result["fetchedAt"], self.now.isoformat())
        self.assertEqual([a["url"] for a in result["articles"]], [newer["url"], older["url"]])
        self.assertEqual(result["articles"][0]["description"], "")
        self.assertEqual(result["articles"][0]["commodity"], "gold")
        self.assertNotIn("sentiment", result["articles"][0])
        self.assertEqual(self.calls[0].headers["x-api-key"], "test-only-key")
        self.assertNotIn("test-only-key", str(self.calls[0].url))
        self.assertEqual(self.calls[0].url.params["pageSize"], "30")

    async def test_cache_reused_across_limits_and_isolated_by_filter(self):
        self.success(self.article("one"), self.article("two"))
        one, two = await asyncio.gather(self.feed(limit=1), self.feed(limit=2))
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(len(one["articles"]), 1)
        self.assertEqual(len(two["articles"]), 2)
        self.now += timedelta(hours=1)
        cached = await self.feed()
        self.assertEqual(cached["fetchedAt"], one["fetchedAt"])
        other = await self.feed("silver")
        self.assertEqual(len(self.calls), 2)
        self.assertEqual(other["articles"][0]["commodity"], "silver")

    async def test_rate_limit_blocks_other_uncached_filters_and_respects_retry_after(self):
        self.handler = lambda request: httpx.Response(429, headers={"Retry-After": "7200"})
        result = await self.feed()
        self.assertEqual(result["reason"], "rate_limited")
        self.assertEqual(result["status"], "unavailable")
        self.now += timedelta(minutes=90)
        self.assertEqual((await self.feed("silver"))["reason"], "rate_limited")
        self.assertEqual(len(self.calls), 1)
        self.now += timedelta(minutes=31)
        self.success(self.article())
        self.assertEqual((await self.feed("silver"))["status"], "provider")
        self.assertEqual(len(self.calls), 2)

    async def test_timeout_keeps_last_known_feed_and_then_expires(self):
        self.success(self.article())
        initial = await self.feed()
        self.now += news.CACHE_TTL + timedelta(seconds=1)

        def timeout(request):
            raise httpx.ReadTimeout("test timeout", request=request)

        self.handler = timeout
        stale = await self.feed()
        self.assertEqual(stale["status"], "stale")
        self.assertEqual(stale["reason"], "timeout")
        self.assertEqual(stale["articles"], initial["articles"])
        self.assertEqual(stale["fetchedAt"], initial["fetchedAt"])
        self.assertEqual((await self.feed())["status"], "stale")
        self.assertEqual(len(self.calls), 2)
        self.now += news.MAX_STALE
        expired = await self.feed()
        self.assertEqual(expired["status"], "unavailable")
        self.assertEqual(expired["articles"], [])
        self.assertIsNone(expired["fetchedAt"])

    async def test_timeout_with_no_cache_and_recovery(self):
        def timeout(request):
            raise httpx.ReadTimeout("test timeout", request=request)
        self.handler = timeout
        failed = await self.feed()
        self.assertEqual(failed["reason"], "timeout")
        self.assertEqual(failed["status"], "unavailable")
        self.now += news.FAILURE_TTL + timedelta(seconds=1)
        self.success(self.article())
        recovered = await self.feed()
        self.assertEqual(recovered["status"], "provider")
        self.assertIsNone(recovered["reason"])

    async def test_empty_success_is_not_a_provider_failure(self):
        result = await self.feed()
        self.assertEqual(result["status"], "provider")
        self.assertIsNone(result["reason"])
        self.assertEqual(result["articles"], [])
        self.assertEqual((await self.feed())["status"], "provider")
        self.assertEqual(len(self.calls), 1)

    async def test_malformed_payload_and_access_denied(self):
        self.handler = lambda request: httpx.Response(200, json={"status": "ok", "articles": None})
        self.assertEqual((await self.feed())["reason"], "invalid_response")
        self.handler = lambda request: httpx.Response(401, json={"message": "test-only-key"})
        denied = await self.feed("silver")
        self.assertEqual(denied["reason"], "provider_access_denied")
        self.assertNotIn("test-only-key", str(denied))

    async def test_all_invalid_articles_not_presented_as_success(self):
        self.success(self.article(url="https://example.com"))
        result = await self.feed()
        self.assertEqual(result["reason"], "no_valid_articles")
        self.assertEqual(result["articles"], [])

    async def test_relevance_filter_omits_off_topic_articles(self):
        self.success(self.article("irrelevant", title="Army opens AI data centers"),
                     self.article("wrong-metal", title="Copper prices rise"),
                     self.article("relevant", title="Gold futures fall as demand weakens"))
        result = await self.feed("gold")
        self.assertEqual([a["url"].split("/")[-1] for a in result["articles"]], ["relevant"])
        self.success(self.article("off-topic", title="Company launches software"))
        empty = await self.feed("silver")
        self.assertEqual(empty["status"], "provider")
        self.assertEqual(empty["articles"], [])

    async def test_http_filter_and_limit_validation(self):
        app = FastAPI()
        app.include_router(news.router)
        async with self.client_class(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            for query in ("commodity=unknown", "limit=0", "limit=31"):
                response = await client.get("/api/news?" + query)
                self.assertEqual(response.status_code, 422)
            response = await client.get("/api/news?commodity=gold&limit=2")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["status"], "provider")


if __name__ == "__main__":
    unittest.main()
