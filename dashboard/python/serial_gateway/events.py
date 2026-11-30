from __future__ import annotations

import json
import os
import sqlite3
import threading
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "events.db"


@dataclass(frozen=True)
class Event:
    category: str
    type: str
    severity: str
    message: str
    details: dict[str, Any] = field(default_factory=dict)


class EventStore:
    """Tiny SQLite event log, safe to call from the serial reader thread."""

    def __init__(self, path: str | Path | None = None) -> None:
        configured = os.environ.get("EVENTS_DB", "").strip()
        self.path = Path(configured or path or DEFAULT_DB_PATH)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.path, timeout=5)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("PRAGMA synchronous=NORMAL")
        return connection

    def _init_schema(self) -> None:
        with self._lock:
            connection = self._connect()
            try:
                connection.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS events (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        created_at TEXT NOT NULL,
                        category TEXT NOT NULL,
                        type TEXT NOT NULL,
                        severity TEXT NOT NULL,
                        message TEXT NOT NULL,
                        details TEXT NOT NULL DEFAULT '{}'
                    );
                    CREATE INDEX IF NOT EXISTS events_created_at_idx
                        ON events (created_at DESC, id DESC);
                    CREATE INDEX IF NOT EXISTS events_category_idx
                        ON events (category, created_at DESC, id DESC);
                    """
                )
                connection.commit()
            finally:
                connection.close()

    def record(self, event: Event, when: datetime | None = None) -> dict[str, Any]:
        created_at = (when or datetime.now(timezone.utc)).astimezone(timezone.utc)
        created_iso = created_at.isoformat(timespec="seconds")
        payload = json.dumps(event.details, ensure_ascii=False)

        with self._lock:
            connection = self._connect()
            try:
                cursor = connection.execute(
                    """
                    INSERT INTO events (created_at, category, type, severity, message, details)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (created_iso, event.category, event.type, event.severity, event.message, payload),
                )
                connection.commit()
                row_id = cursor.lastrowid
            finally:
                connection.close()

        return {
            "id": row_id,
            "createdAt": created_iso,
            "category": event.category,
            "type": event.type,
            "severity": event.severity,
            "message": event.message,
            "details": event.details,
        }

    def list(
        self,
        limit: int = 50,
        offset: int = 0,
        category: str | None = None,
        type: str | None = None,
    ) -> tuple[list[dict[str, Any]], int]:
        clauses: list[str] = []
        params: list[Any] = []
        if category:
            clauses.append("category = ?")
            params.append(category)
        if type:
            clauses.append("type = ?")
            params.append(type)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""

        with self._lock:
            connection = self._connect()
            try:
                total = connection.execute(
                    f"SELECT COUNT(*) FROM events {where}", params
                ).fetchone()[0]
                rows = connection.execute(
                    f"""
                    SELECT id, created_at, category, type, severity, message, details
                    FROM events {where}
                    ORDER BY created_at DESC, id DESC
                    LIMIT ? OFFSET ?
                    """,
                    (*params, limit, offset),
                ).fetchall()
            finally:
                connection.close()

        return [self._row_to_dict(row) for row in rows], int(total)

    @staticmethod
    def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
        try:
            details = json.loads(row["details"] or "{}")
        except json.JSONDecodeError:
            details = {}
        return {
            "id": row["id"],
            "createdAt": row["created_at"],
            "category": row["category"],
            "type": row["type"],
            "severity": row["severity"],
            "message": row["message"],
            "details": details,
        }


class EventDetector:
    """Turns the parsed serial stream into a handful of meaningful events.

    Detects state transitions only: the first status line sets the baseline, so
    a gateway restart does not record an event per existing state.
    """

    def __init__(self) -> None:
        self._prev = {"pir": False, "magnetClosed": True, "tempAlarm": False}
        self._baseline = False
        self._smoke_active = False

    def observe(self, payload: dict[str, Any]) -> list[Event]:
        if payload.get("logOnly"):
            return []

        if payload.get("smokeEvent"):
            return self._smoke_alarm(payload)

        if "tempAlarm" not in payload or "magnetClosed" not in payload:
            return []

        events: list[Event] = []
        mq7_alarm = bool(payload.get("mq7Alarm"))
        if mq7_alarm and not self._smoke_active:
            events.extend(self._smoke_alarm(payload))
        elif not mq7_alarm and self._smoke_active:
            self._smoke_active = False
            events.append(
                Event(
                    "smoke",
                    "smoke_clear",
                    "info",
                    "Señal de humo normalizada",
                    {"mq7": payload.get("mq7")},
                )
            )

        temp_alarm = bool(payload.get("tempAlarm"))
        pir = bool(payload.get("pir"))
        magnet_closed = bool(payload.get("magnetClosed"))

        if not self._baseline:
            self._prev = {"pir": pir, "magnetClosed": magnet_closed, "tempAlarm": temp_alarm}
            self._baseline = True
            return events

        if pir and not self._prev["pir"]:
            events.append(
                Event(
                    "room",
                    "room_entry",
                    "info",
                    "Ingreso a la sala del cluster",
                    {"tempC": payload.get("tempC")},
                )
            )

        if not magnet_closed and self._prev["magnetClosed"]:
            events.append(
                Event(
                    "cabinet",
                    "cabinet_open",
                    "warning",
                    "Gabinete abierto · posible manipulación",
                    {},
                )
            )
        elif magnet_closed and not self._prev["magnetClosed"]:
            events.append(Event("cabinet", "cabinet_closed", "info", "Gabinete cerrado", {}))

        if temp_alarm and not self._prev["tempAlarm"]:
            events.append(
                Event(
                    "temp",
                    "temp_alarm",
                    "warning",
                    "Alarma de temperatura",
                    {"tempC": payload.get("tempC")},
                )
            )
        elif not temp_alarm and self._prev["tempAlarm"]:
            events.append(
                Event(
                    "temp",
                    "temp_clear",
                    "info",
                    "Temperatura normalizada",
                    {"tempC": payload.get("tempC")},
                )
            )

        self._prev = {"pir": pir, "magnetClosed": magnet_closed, "tempAlarm": temp_alarm}
        return events

    def _smoke_alarm(self, payload: dict[str, Any]) -> list[Event]:
        if self._smoke_active:
            return []
        self._smoke_active = True
        return [
            Event(
                "smoke",
                "smoke_alarm",
                "critical",
                "Señal de humo detectada",
                {"mq7": payload.get("mq7")},
            )
        ]
