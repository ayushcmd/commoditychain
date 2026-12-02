"""Real loopback WebSocket smoke test for the pinned server/client stack."""
import asyncio
import socket
import unittest

import uvicorn
import websockets
import yfinance
from fastapi import FastAPI, WebSocket


class DependencyCompatibilityTests(unittest.IsolatedAsyncioTestCase):
    async def test_uvicorn_websocket_roundtrip(self):
        self.assertEqual(yfinance.__version__, "1.8.0")
        self.assertEqual(websockets.__version__, "13.1")
        self.assertEqual(uvicorn.__version__, "0.30.1")
        app = FastAPI()

        @app.websocket("/ws")
        async def echo(ws: WebSocket):
            await ws.accept()
            await ws.send_text(await ws.receive_text())
            await ws.close()

        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
            server = uvicorn.Server(uvicorn.Config(
                app, ws="websockets", loop="asyncio", lifespan="off",
                log_level="error", access_log=False,
            ))
            task = asyncio.create_task(server.serve(sockets=[listener]))
            try:
                async with asyncio.timeout(10):
                    while not server.started:
                        if task.done():
                            await task
                            self.fail("Uvicorn exited before startup")
                        await asyncio.sleep(.02)
                    async with websockets.connect(f"ws://127.0.0.1:{port}/ws") as ws:
                        await ws.send("compatibility-check")
                        self.assertEqual(await ws.recv(), "compatibility-check")
            finally:
                server.should_exit = True
                await asyncio.wait_for(task, timeout=10)
