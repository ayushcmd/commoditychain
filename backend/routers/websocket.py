import asyncio
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from services.commodity_service import get_all_prices

logger = logging.getLogger(__name__)
router = APIRouter(tags=["websocket"])

BROADCAST_INTERVAL = 60
HEARTBEAT_INTERVAL = 30
SEND_TIMEOUT = 5
CLOSE_TIMEOUT = 2


class ConnectionManager:
    def __init__(self):
        self._clients: dict[WebSocket, asyncio.Lock] = {}

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self._clients[ws] = asyncio.Lock()
        logger.info("WS client connected — total: %d", self.count)

    def disconnect(self, ws: WebSocket):
        self._clients.pop(ws, None)
        logger.info("WS client disconnected — total: %d", self.count)

    async def _close_failed(self, ws: WebSocket):
        self.disconnect(ws)
        try:
            await asyncio.wait_for(ws.close(code=1011), timeout=CLOSE_TIMEOUT)
        except Exception:
            pass

    async def send(self, ws: WebSocket, payload: str) -> bool:
        lock = self._clients.get(ws)
        if lock is None:
            return False
        # All writes for a client (initial quote, broadcast, heartbeat) are serialized.
        # Bound lock acquisition plus network send, not just the network call.
        async def deliver():
            async with lock:
                if self._clients.get(ws) is not lock:
                    return False
                await ws.send_text(payload)
                return True

        try:
            return await asyncio.wait_for(deliver(), timeout=SEND_TIMEOUT)
        except Exception:
            await self._close_failed(ws)
            return False

    async def broadcast(self, payload: str):
        # Snapshot the mutable registry before awaiting. Slow clients do not
        # prevent healthy clients from receiving their update.
        clients = tuple(self._clients)
        await asyncio.gather(*(self.send(ws, payload) for ws in clients))

    @property
    def count(self) -> int:
        return len(self._clients)


manager = ConnectionManager()


def _serialize(commodities) -> str:
    return json.dumps([c.model_dump() for c in commodities], allow_nan=False)


async def _broadcast_loop():
    while True:
        await asyncio.sleep(BROADCAST_INTERVAL)
        if not manager.count:
            continue
        try:
            await manager.broadcast(_serialize(await get_all_prices()))
            logger.debug("Broadcast sent to %d clients", manager.count)
        except Exception as exc:
            logger.warning("Broadcast failed: %s", type(exc).__name__)


@router.websocket("/ws/prices")
async def ws_prices(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        if not await manager.send(websocket, _serialize(await get_all_prices())):
            return
        while True:
            try:
                # Client pong or other messages never alter the price snapshot.
                await asyncio.wait_for(websocket.receive_text(), timeout=HEARTBEAT_INTERVAL)
            except asyncio.TimeoutError:
                if not await manager.send(websocket, '{"ping":true}'):
                    break
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.warning("WS error: %s", type(exc).__name__)
        await manager._close_failed(websocket)
    finally:
        manager.disconnect(websocket)
