from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, HttpUrl

from .envfile import load_gateway_env
from .events import EventStore
from .hub import SerialHub, start_reader
from .telegram import telegram_configured

hub = SerialHub()


@asynccontextmanager
async def lifespan(app: FastAPI):
    load_gateway_env()
    hub.attach_store(EventStore())
    hub.attach_loop(asyncio.get_running_loop())
    start_reader(hub)
    yield


app = FastAPI(title="Cluster serial gateway", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class WebhookBody(BaseModel):
    url: HttpUrl | None = None


@app.get("/api/health")
def health() -> dict[str, str | bool]:
    return {"status": "ok", "telegramConfigured": telegram_configured()}


@app.get("/api/state")
def get_state() -> dict[str, Any]:
    return hub.latest()


@app.get("/api/log")
def get_log() -> dict[str, list[str]]:
    return {"lines": hub.log()}


@app.get("/api/events")
def get_events(
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    category: str | None = None,
    type: str | None = None,
) -> dict[str, Any]:
    store = hub.store
    if store is None:
        return {"items": [], "total": 0, "limit": limit, "offset": offset}
    items, total = store.list(limit=limit, offset=offset, category=category, type=type)
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@app.post("/api/webhook")
def set_webhook(body: WebhookBody) -> dict[str, str]:
    hub.set_webhook_url("" if body.url is None else str(body.url))
    return {"webhookUrl": hub.webhook_url}


@app.websocket("/ws")
async def websocket_state(socket: WebSocket) -> None:
    await socket.accept()
    queue = hub.subscribe()
    try:
        while True:
            snapshot = await queue.get()
            await socket.send_json(snapshot)
    except WebSocketDisconnect:
        hub.unsubscribe(queue)
    except Exception:
        hub.unsubscribe(queue)
        await socket.close()
