import asyncio
import unittest
from unittest.mock import AsyncMock, patch
import httpx
from fastapi import FastAPI
from routers import analyst, export


class AnalystSecurityTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        analyst._global.clear()
        analyst._daily.clear()
        analyst._clients.clear()
        analyst._in_flight = 0
        analyst._cooldown_until = 0
        self.app = FastAPI()
        self.app.include_router(analyst.router)
        self.app.include_router(export.router)
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app), base_url="http://test")
        self.addAsyncCleanup(self.client.aclose)
        self.key = patch.object(analyst, "GROQ_API_KEY", "private-test-key")
        self.key.start()
        self.addCleanup(self.key.stop)
        self.prices = patch.object(analyst, "get_all_prices", new=AsyncMock(return_value=[]))
        self.prices.start()
        self.addCleanup(self.prices.stop)

    async def ask(self, **updates):
        return await self.client.post("/api/analyst", json={"question": "Explain gold", "persona": "student", **updates})

    def response(self, code=200, data=None, headers=None):
        return httpx.Response(code, json=data if data is not None else {"choices": [{"message": {"content": "Gold is a commodity."}}]},
                              headers=headers, request=httpx.Request("POST", analyst.GROQ_URL))

    async def test_validation_before_provider(self):
        with patch.object(analyst.httpx.AsyncClient, "post", new=AsyncMock()) as upstream:
            # ASGI test client uses request directly to avoid the patched post method.
            for question, persona in ((" " , "normal"), ("x"*1001, "normal"), ("gold", "unknown")):
                response = await self.client.request("POST", "/api/analyst", json={"question": question, "persona": persona})
                self.assertEqual(response.status_code, 422)
            upstream.assert_not_awaited()
        self.assertEqual(len(analyst._global), 0)

    async def test_missing_configuration_is_service_error(self):
        with patch.object(analyst, "GROQ_API_KEY", ""):
            result = await self.ask()
        self.assertEqual(result.status_code, 503)
        self.assertNotIn("answer", result.json())

    async def test_success_and_client_budget(self):
        with patch.object(analyst.httpx.AsyncClient, "post", new=AsyncMock(return_value=self.response())) as upstream:
            for _ in range(analyst.CLIENT_LIMIT):
                result = await self.client.request("POST", "/api/analyst", json={"question": "Gold"})
                self.assertEqual(result.status_code, 200)
                self.assertFalse(result.json()["live_context_used"])
            result = await self.client.request("POST", "/api/analyst", json={"question": "Gold"})
            self.assertEqual(result.status_code, 429)
            self.assertEqual(upstream.await_count, analyst.CLIENT_LIMIT)
        self.assertEqual(analyst._in_flight, 0)

    async def test_provider_rate_limit_and_cooldown(self):
        with patch.object(analyst.httpx.AsyncClient, "post", new=AsyncMock(return_value=self.response(429, {"secret": "private-test-key"}, {"Retry-After": "120"}))) as upstream:
            for _ in range(2):
                result = await self.client.request("POST", "/api/analyst", json={"question": "Gold"})
                self.assertEqual(result.status_code, 429)
                self.assertNotIn("private-test-key", result.text)
                self.assertIn("retry-after", result.headers)
            self.assertEqual(upstream.await_count, 1)

    async def test_malformed_and_timeout_are_sanitized(self):
        for upstream, expected in ((AsyncMock(return_value=self.response(data={"bad": "private-test-key"})), 502),
                                   (AsyncMock(side_effect=httpx.ReadTimeout("private-test-key")), 504),
                                   (AsyncMock(return_value=self.response(500, {"error": "private-test-key"})), 502)):
            with patch.object(analyst.httpx.AsyncClient, "post", new=upstream):
                result = await self.client.request("POST", "/api/analyst", json={"question": "Gold"})
            self.assertEqual(result.status_code, expected)
            self.assertNotIn("private-test-key", result.text)
            self.assertNotIn("answer", result.json())
            self.assertEqual(analyst._in_flight, 0)

    async def test_concurrency_and_global_budget(self):
        analyst._in_flight = analyst.MAX_IN_FLIGHT
        try:
            self.assertEqual((await self.ask()).status_code, 429)
        finally:
            analyst._in_flight = 0
        analyst._global.extend([analyst.time.monotonic()] * analyst.GLOBAL_LIMIT)
        self.assertEqual((await self.ask()).status_code, 429)

    async def test_supported_model_payload_and_reasoning_not_returned(self):
        data = {"choices": [{"finish_reason": "stop", "message": {"content": "Gold is a metal.", "reasoning": "private reasoning"}}]}
        with patch.object(analyst, "MODEL", "openai/gpt-oss-120b"), patch.object(analyst.httpx.AsyncClient, "post", new=AsyncMock(return_value=self.response(data=data))) as upstream:
            result = await self.client.request("POST", "/api/analyst", json={"question": "Gold"})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["model"], "openai/gpt-oss-120b")
        self.assertNotIn("private reasoning", result.text)
        payload = upstream.call_args.kwargs["json"]
        self.assertEqual(payload["max_completion_tokens"], 1024)
        self.assertEqual(payload["reasoning_effort"], "low")
        self.assertFalse(payload["include_reasoning"])
        self.assertNotIn("max_tokens", payload)

    async def test_unsupported_model_rejected_before_provider(self):
        with patch.object(analyst, "MODEL", "llama-3.3-70b-versatile"), patch.object(analyst.httpx.AsyncClient, "post", new=AsyncMock()) as upstream:
            result = await self.client.request("POST", "/api/analyst", json={"question": "Gold"})
        self.assertEqual(result.status_code, 503)
        upstream.assert_not_awaited()

    async def test_provider_access_failure_is_safe(self):
        for status in (400, 401, 403, 404):
            with patch.object(analyst.httpx.AsyncClient, "post", new=AsyncMock(return_value=self.response(status, {"error": "private-test-key"}))):
                result = await self.client.request("POST", "/api/analyst", json={"question": "Gold"})
            self.assertEqual(result.status_code, 503)
            self.assertNotIn("private-test-key", result.text)

    async def test_truncated_completion_is_not_a_success(self):
        data = {"choices": [{"finish_reason": "length", "message": {"content": "Partial answer"}}]}
        with patch.object(analyst.httpx.AsyncClient, "post", new=AsyncMock(return_value=self.response(data=data))):
            result = await self.client.request("POST", "/api/analyst", json={"question": "Gold"})
        self.assertEqual(result.status_code, 502)
        self.assertNotIn("Partial answer", result.text)

    async def test_invalid_export_format(self):
        for path in ("/api/export?format=html", "/api/export/gold?format=exe"):
            self.assertEqual((await self.client.get(path)).status_code, 422)
