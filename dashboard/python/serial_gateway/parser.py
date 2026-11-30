from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


def empty_state() -> dict[str, Any]:
    return {
        "connected": False,
        "raw": "",
        "updatedAt": None,
        "tempC": None,
        "tempAlarm": False,
        "mq7": None,
        "mq7Alarm": False,
        "pir": False,
        "servoDeg": -10,
        "magnetClosed": True,
        "fanOn": False,
        "buzzerOn": False,
        "rgb": "GREEN",
        "smokeEvent": False,
    }


def _flag(value: str) -> bool:
    return value.strip().upper() in {"YES", "ON", "MOTION", "CLOSED", "RED"}


def parse_status_line(line: str) -> dict[str, Any] | None:
    text = line.strip()
    if not text:
        return None

    now = datetime.now(timezone.utc).isoformat()
    if text.startswith("EVENT SMOKE"):
        mq7 = None
        if "MQ7_A0=" in text:
            try:
                mq7 = int(text.split("MQ7_A0=", 1)[1].split()[0])
            except ValueError:
                mq7 = None
        # Merge only the fields this line knows about: resetting the rest would
        # make PIR, magnet and fan flicker for one status period.
        return {
            "connected": True,
            "raw": text,
            "updatedAt": now,
            "mq7": mq7,
            "mq7Alarm": True,
            "rgb": "RED",
            "smokeEvent": True,
        }

    if "TEMP_C=" not in text or "|" not in text:
        return {
            "connected": True,
            "raw": text,
            "updatedAt": now,
            "logOnly": True,
        }

    fields: dict[str, str] = {}
    for chunk in text.split("|"):
        if "=" not in chunk:
            continue
        key, value = chunk.split("=", 1)
        fields[key.strip()] = value.strip()

    temp_raw = fields.get("TEMP_C", "")
    temp_c = None
    if temp_raw and temp_raw.upper() != "ERROR":
        try:
            temp_c = float(temp_raw)
        except ValueError:
            temp_c = None

    mq7_raw = fields.get("MQ7_A0")
    mq7 = int(mq7_raw) if mq7_raw and mq7_raw.isdigit() else None

    servo_raw = fields.get("SERVO_DEG")
    servo_deg = int(servo_raw) if servo_raw and servo_raw.lstrip("-").isdigit() else -10

    return {
        "connected": True,
        "raw": text,
        "updatedAt": now,
        "tempC": temp_c,
        "tempAlarm": _flag(fields.get("TEMP_ALARM", "NO")),
        "mq7": mq7,
        "mq7Alarm": _flag(fields.get("MQ7_ALARM", "NO")),
        "pir": fields.get("PIR", "").upper() == "MOTION",
        "servoDeg": servo_deg,
        "magnetClosed": fields.get("MAGNET", "").upper() == "CLOSED",
        "fanOn": _flag(fields.get("FAN", "OFF")),
        "buzzerOn": _flag(fields.get("BUZZER", "OFF")),
        "rgb": fields.get("RGB", "GREEN").upper(),
        "smokeEvent": False,
        "logOnly": False,
    }
