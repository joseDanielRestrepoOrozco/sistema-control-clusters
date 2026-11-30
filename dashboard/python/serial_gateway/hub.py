from __future__ import annotations

import asyncio
import json
import os
import threading
import time
import urllib.error
import urllib.request
from collections import deque
from typing import Any

from .events import EventDetector, EventStore
from .parser import empty_state, parse_status_line
from .telegram import notify_smoke

try:
    import serial
except ImportError:
    serial = None


class SerialHub:
    def __init__(self) -> None:
        self.state: dict[str, Any] = empty_state()
        self.lines: deque[str] = deque(maxlen=300)
        self.subscribers: set[asyncio.Queue[dict[str, Any]]] = set()
        self.webhook_url = os.environ.get("WEBHOOK_URL", "").strip()
        self.loop: asyncio.AbstractEventLoop | None = None
        self.store: EventStore | None = None
        self.detector = EventDetector()
        self._lock = threading.Lock()

    def attach_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop

    def attach_store(self, store: EventStore) -> None:
        self.store = store

    def latest(self) -> dict[str, Any]:
        with self._lock:
            return dict(self.state)

    def log(self) -> list[str]:
        with self._lock:
            return list(self.lines)

    def set_webhook_url(self, url: str) -> None:
        self.webhook_url = url.strip()

    def publish(self, payload: dict[str, Any]) -> None:
        self._record_events(payload)

        with self._lock:
            if not payload.get("logOnly"):
                merged = dict(self.state)
                merged.update(payload)
                merged.pop("logOnly", None)
                self.state = merged
                snapshot = dict(self.state)
            else:
                snapshot = dict(self.state)
                snapshot["raw"] = payload.get("raw", snapshot.get("raw", ""))
            raw = payload.get("raw")
            if raw:
                self.lines.append(str(raw))

        if self.loop is not None:
            self.loop.call_soon_threadsafe(self._broadcast, snapshot)
        if self.webhook_url and not payload.get("logOnly"):
            threading.Thread(
                target=self._post_webhook,
                args=(snapshot,),
                daemon=True,
            ).start()
        if payload.get("smokeEvent"):
            threading.Thread(
                target=self._post_telegram,
                args=(snapshot,),
                daemon=True,
            ).start()

    def _record_events(self, payload: dict[str, Any]) -> None:
        if self.store is None:
            return
        try:
            events = self.detector.observe(payload)
            for event in events:
                self.store.record(event)
        except Exception as error:  # a broken log must never stop the reader
            with self._lock:
                self.lines.append(f"History error: {error}")

    def _broadcast(self, snapshot: dict[str, Any]) -> None:
        for queue in list(self.subscribers):
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            queue.put_nowait(snapshot)

    def _post_telegram(self, snapshot: dict[str, Any]) -> None:
        port = os.environ.get("SERIAL_PORT", "mock")
        allow_mock = os.environ.get("TELEGRAM_ALLOW_MOCK", "").strip().lower() in {
            "1",
            "true",
            "yes",
        }
        if port == "mock" and not allow_mock:
            return
        notify_smoke(snapshot)

    def _post_webhook(self, snapshot: dict[str, Any]) -> None:
        body = json.dumps(snapshot).encode("utf-8")
        request = urllib.request.Request(
            self.webhook_url,
            data=body,
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        try:
            urllib.request.urlopen(request, timeout=5).read()
        except (urllib.error.URLError, TimeoutError):
            return

    def subscribe(self) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=8)
        self.subscribers.add(queue)
        queue.put_nowait(self.latest())
        return queue

    def unsubscribe(self, queue: asyncio.Queue[dict[str, Any]]) -> None:
        self.subscribers.discard(queue)


def _mock_lines():
    templates = [
        "TEMP_C=23.4 | TEMP_ALARM=NO | MQ7_A0=80 | MQ7_ALARM=NO | PIR=CLEAR | SERVO_DEG=-10 | MAGNET=CLOSED | FAN=OFF | BUZZER=OFF | RGB=GREEN",
        "TEMP_C=26.1 | TEMP_ALARM=YES | MQ7_A0=90 | MQ7_ALARM=NO | PIR=CLEAR | SERVO_DEG=-10 | MAGNET=CLOSED | FAN=ON | BUZZER=ON | RGB=RED",
        "TEMP_C=24.0 | TEMP_ALARM=NO | MQ7_A0=70 | MQ7_ALARM=NO | PIR=MOTION | SERVO_DEG=90 | MAGNET=CLOSED | FAN=OFF | BUZZER=OFF | RGB=BLUE",
        "TEMP_C=24.0 | TEMP_ALARM=NO | MQ7_A0=70 | MQ7_ALARM=NO | PIR=CLEAR | SERVO_DEG=-10 | MAGNET=OPEN | FAN=OFF | BUZZER=OFF | RGB=RED",
        "TEMP_C=24.8 | TEMP_ALARM=NO | MQ7_A0=240 | MQ7_ALARM=YES | PIR=CLEAR | SERVO_DEG=-10 | MAGNET=CLOSED | FAN=ON | BUZZER=ON | RGB=RED",
        "EVENT SMOKE MQ7_A0=240",
    ]
    index = 0
    while True:
        yield templates[index % len(templates)]
        index += 1
        time.sleep(1.5)


def start_reader(hub: SerialHub) -> None:
    port = os.environ.get("SERIAL_PORT", "mock")
    baud = int(os.environ.get("SERIAL_BAUD", "9600"))

    def run() -> None:
        if port == "mock" or serial is None:
            hub.publish({"connected": True, "raw": "Using mock serial", "logOnly": True})
            for line in _mock_lines():
                parsed = parse_status_line(line)
                if parsed:
                    hub.publish(parsed)
            return

        while True:
            try:
                with serial.Serial(port, baud, timeout=1) as mega:
                    hub.publish({"connected": True, "raw": f"Opened {port}", "logOnly": True})
                    while True:
                        raw = mega.readline()
                        if not raw:
                            continue
                        line = raw.decode("utf-8", errors="replace")
                        parsed = parse_status_line(line)
                        if parsed:
                            hub.publish(parsed)
            except Exception as error:
                hub.publish(
                    {
                        "connected": False,
                        "raw": f"Serial error: {error}",
                        "logOnly": True,
                    }
                )
                time.sleep(2)

    thread = threading.Thread(target=run, daemon=True)
    thread.start()
