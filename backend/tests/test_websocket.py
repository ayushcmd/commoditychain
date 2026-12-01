import asyncio
import json
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import WebSocketDisconnect
from routers import websocket as ws_router


class FakeSocket:
    def __init__(self, blocked=False, broken=False):
        self.messages = []
        self.accepted = False
        self.closed = False
        self.entered = asyncio.Event()
        self.release = asyncio.Event()
        self.blocked = blocked
        self.broken = broken
        self.sending = False

    async def accept(self):
        self.accepted = True

    async def send_text(self, payload):
        if self.sending:
            raise AssertionError("overlapping sends")
        self.sending = True
        try:
            self.entered.set()
            if self.broken:
                raise RuntimeError("disconnected")
            if self.blocked:
                await self.release.wait()
            self.messages.append(payload)
        finally:
            self.sending = False

    async def close(self, code=1000):
        self.closed = True

    async def receive_text(self):
        raise WebSocketDisconnect(code=1000)


class BroadcastTests(unittest.IsolatedAsyncioTestCase):
    async def test_registry_changes_during_broadcast(self):
        manager = ws_router.ConnectionManager()
        first, joined = FakeSocket(blocked=True), FakeSocket()
        await manager.connect(first)
        task = asyncio.create_task(manager.broadcast("snapshot"))
        await first.entered.wait()
        await manager.connect(joined)
        manager.disconnect(first)
        first.release.set()
        await task
        self.assertEqual(manager.count, 1)
        self.assertEqual(joined.messages, [])
        await manager.broadcast("next")
        self.assertEqual(joined.messages, ["next"])

    async def test_slow_client_does_not_block_healthy_client(self):
        manager = ws_router.ConnectionManager()
        slow, fast = FakeSocket(blocked=True), FakeSocket()
        await manager.connect(slow)
        await manager.connect(fast)
        with patch.object(ws_router, "SEND_TIMEOUT", .1):
            task = asyncio.create_task(manager.broadcast("snapshot"))
            await asyncio.wait_for(fast.entered.wait(), timeout=.05)
            self.assertEqual(fast.messages, ["snapshot"])
            await task
        self.assertTrue(slow.closed)
        self.assertEqual(manager.count, 1)

    async def test_failed_client_removed_and_others_continue(self):
        manager = ws_router.ConnectionManager()
        bad, good = FakeSocket(broken=True), FakeSocket()
        await manager.connect(bad)
        await manager.connect(good)
        await manager.broadcast("one")
        await manager.broadcast("two")
        self.assertEqual(good.messages, ["one", "two"])
        self.assertTrue(bad.closed)
        self.assertEqual(manager.count, 1)

    async def test_initial_heartbeat_and_broadcast_writes_are_serialized(self):
        manager = ws_router.ConnectionManager()
        client = FakeSocket(blocked=True)
        await manager.connect(client)
        first = asyncio.create_task(manager.send(client, "initial"))
        await client.entered.wait()
        second = asyncio.create_task(manager.broadcast("broadcast"))
        await asyncio.sleep(0)
        third = asyncio.create_task(manager.send(client, '{"ping":true}'))
        client.release.set()
        await asyncio.gather(first, second, third)
        self.assertEqual(len(client.messages), 3)
        self.assertEqual(client.messages[0], "initial")
        self.assertIn("broadcast", client.messages)
        self.assertIn('{"ping":true}', client.messages)
        self.assertFalse(client.closed)

    async def test_route_cleans_up_on_disconnect(self):
        manager = ws_router.ConnectionManager()
        client = FakeSocket()
        with patch.object(ws_router, "manager", manager), patch.object(
            ws_router, "get_all_prices", new=AsyncMock(return_value=[])
        ):
            await ws_router.ws_prices(client)
        self.assertTrue(client.accepted)
        self.assertEqual(json.loads(client.messages[0]), [])
        self.assertEqual(manager.count, 0)
