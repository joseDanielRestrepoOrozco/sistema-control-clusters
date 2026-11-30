from __future__ import annotations

import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from serial_gateway.events import Event, EventDetector, EventStore
from serial_gateway.parser import parse_status_line


def status_line(**overrides):
    payload = {
        "tempAlarm": False,
        "mq7Alarm": False,
        "pir": False,
        "magnetClosed": True,
        "tempC": 24.0,
        "mq7": 80,
        "logOnly": False,
        "smokeEvent": False,
    }
    payload.update(overrides)
    return payload


def types(events):
    return [event.type for event in events]


class EventDetectorTest(unittest.TestCase):
    def test_baseline_is_quiet(self):
        detector = EventDetector()
        self.assertEqual(detector.observe(status_line(pir=True)), [])
        self.assertEqual(detector.observe(status_line(pir=True)), [])

    def test_room_entry_only_on_rising_edge(self):
        detector = EventDetector()
        detector.observe(status_line())

        events = detector.observe(status_line(pir=True))
        self.assertEqual(types(events), ["room_entry"])
        self.assertEqual(detector.observe(status_line(pir=True)), [])

        self.assertEqual(types(detector.observe(status_line(pir=False))), [])
        self.assertEqual(types(detector.observe(status_line(pir=True))), ["room_entry"])

    def test_cabinet_open_and_close(self):
        detector = EventDetector()
        detector.observe(status_line())

        opened = detector.observe(status_line(magnetClosed=False))
        self.assertEqual(types(opened), ["cabinet_open"])
        self.assertEqual(opened[0].severity, "warning")

        closed = detector.observe(status_line(magnetClosed=True))
        self.assertEqual(types(closed), ["cabinet_closed"])

    def test_temperature_alarm_and_clear(self):
        detector = EventDetector()
        detector.observe(status_line())

        alarm = detector.observe(status_line(tempAlarm=True, tempC=31.5))
        self.assertEqual(types(alarm), ["temp_alarm"])
        self.assertEqual(alarm[0].details["tempC"], 31.5)

        clear = detector.observe(status_line(tempAlarm=False, tempC=26.0))
        self.assertEqual(types(clear), ["temp_clear"])

    def test_smoke_event_is_deduplicated_and_clears(self):
        detector = EventDetector()
        detector.observe(status_line())

        alarm = detector.observe({"smokeEvent": True, "mq7": 240})
        self.assertEqual(types(alarm), ["smoke_alarm"])
        self.assertEqual(alarm[0].severity, "critical")

        self.assertEqual(detector.observe({"smokeEvent": True, "mq7": 240}), [])

        clear = detector.observe(status_line(mq7Alarm=False))
        self.assertEqual(types(clear), ["smoke_clear"])
        self.assertEqual(detector.observe(status_line(mq7Alarm=False)), [])

    def test_smoke_flag_without_event_line_still_logs(self):
        detector = EventDetector()
        detector.observe(status_line())

        self.assertEqual(types(detector.observe(status_line(mq7Alarm=True))), ["smoke_alarm"])
        self.assertEqual(detector.observe(status_line(mq7Alarm=True)), [])

    def test_smoke_event_does_not_reset_previous_state(self):
        detector = EventDetector()
        detector.observe(status_line())
        self.assertEqual(types(detector.observe(status_line(pir=True))), ["room_entry"])

        detector.observe({"smokeEvent": True, "mq7": 240})

        after = detector.observe(status_line(pir=True))
        self.assertNotIn("room_entry", types(after))
        self.assertEqual(types(detector.observe(status_line(magnetClosed=False))), ["cabinet_open"])


class EventStoreTest(unittest.TestCase):
    def test_record_list_and_filter(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = EventStore(Path(tmp) / "events.db")
            when = datetime(2026, 11, 28, 12, 0, tzinfo=timezone.utc)

            store.record(Event("room", "room_entry", "info", "Ingreso", {"tempC": 24.1}), when)
            store.record(Event("cabinet", "cabinet_open", "warning", "Gabinete abierto"), when)
            store.record(Event("smoke", "smoke_alarm", "critical", "Humo", {"mq7": 240}), when)

            items, total = store.list()
            self.assertEqual(total, 3)
            self.assertEqual([item["type"] for item in items], ["smoke_alarm", "cabinet_open", "room_entry"])
            self.assertEqual(items[0]["details"], {"mq7": 240})
            self.assertEqual(items[0]["createdAt"], "2026-11-28T12:00:00+00:00")

            room_items, room_total = store.list(category="room")
            self.assertEqual(room_total, 1)
            self.assertEqual(room_items[0]["type"], "room_entry")

            page, page_total = store.list(limit=1, offset=1)
            self.assertEqual(page_total, 3)
            self.assertEqual(len(page), 1)
            self.assertEqual(page[0]["type"], "cabinet_open")


class ParserTest(unittest.TestCase):
    def test_smoke_event_does_not_reset_unrelated_fields(self):
        parsed = parse_status_line("EVENT SMOKE MQ7_A0=240")
        self.assertTrue(parsed["smokeEvent"])
        self.assertTrue(parsed["mq7Alarm"])
        self.assertNotIn("pir", parsed)
        self.assertNotIn("magnetClosed", parsed)


if __name__ == "__main__":
    unittest.main()
