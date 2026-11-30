#!/usr/bin/env python3
"""Live hardware check for the cluster mockup.

Reads the running gateway (the process that owns /dev/ttyACM0) and validates
the serial readings of every component: temperature, MQ-7, PIR, servo, reed
switch, fan, buzzer and RGB status LED.

The gateway must be running. This script never opens the serial port itself.

Usage:
    python tools/hardware_check.py                     # passive, 8 s
    python tools/hardware_check.py --duration 20
    python tools/hardware_check.py --interactive       # guided reed + PIR
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Callable

BASE_URL = os.environ.get("GATEWAY_URL", "http://127.0.0.1:8766").rstrip("/")

TEMP_ON_C = 25.0
TEMP_TOLERANCE = 0.05  # serial prints one decimal
MQ7_THRESHOLD = 200
SERVO_IDLE = -10
SERVO_TRIGGER = 90
SERVO_ACTIVE_S = 3.0


@dataclass
class Result:
    component: str
    check: str
    status: str  # PASS | FAIL | SKIP
    detail: str


@dataclass
class Run:
    samples: list[tuple[float, dict[str, Any]]] = field(default_factory=list)


def get_json(path: str, timeout: float = 3.0) -> Any:
    with urllib.request.urlopen(f"{BASE_URL}{path}", timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def state() -> dict[str, Any]:
    return get_json("/api/state")


def log_lines() -> list[str]:
    return get_json("/api/log").get("lines", [])


def check_gateway() -> dict[str, Any] | None:
    try:
        snapshot = state()
    except (urllib.error.URLError, OSError, json.JSONDecodeError) as error:
        print(f"Cannot read {BASE_URL}/api/state: {error}")
        print("Start the gateway first (see COMMANDS.md).")
        return None
    if not snapshot.get("connected"):
        print("Gateway reachable but serial is not connected.")
        return None
    return snapshot


def collect(duration: float, interval: float = 0.2) -> list[tuple[float, dict[str, Any]]]:
    samples: list[tuple[float, dict[str, Any]]] = []
    end = time.monotonic() + duration
    while time.monotonic() < end:
        try:
            samples.append((time.monotonic(), state()))
        except (urllib.error.URLError, OSError, json.JSONDecodeError):
            pass
        time.sleep(interval)
    return samples


def fmt_temp(value: float | None) -> str:
    return "invalid" if value is None else f"{value:.1f} °C"


# --------------------------------------------------------------------------- #
# Passive checks
# --------------------------------------------------------------------------- #


def check_temperature(run: Run) -> list[Result]:
    results: list[Result] = []
    bad_range = 0
    bad_flag = 0
    for _, sample in run.samples:
        temp = sample.get("tempC")
        alarm = sample.get("tempAlarm")
        if temp is not None and not (-55.0 <= temp <= 125.0):
            bad_range += 1
        if temp is None:
            if not alarm:
                bad_flag += 1
        elif temp > TEMP_ON_C + TEMP_TOLERANCE and not alarm:
            bad_flag += 1
        elif temp <= TEMP_ON_C and alarm:
            bad_flag += 1

    last = run.samples[-1][1]
    reading = fmt_temp(last.get("tempC"))
    if last.get("tempAlarm"):
        reading += " (alarm)"

    results.append(
        Result(
            "Temperature",
            "reading in -55..125 °C",
            "FAIL" if bad_range else "PASS",
            f"{bad_range} out-of-range samples" if bad_range else "DS18B20 value plausible",
        )
    )
    results.append(
        Result(
            "Temperature",
            "alarm flag matches > 25 °C",
            "FAIL" if bad_flag else "PASS",
            f"{bad_flag} inconsistent samples" if bad_flag else f"last: {reading}",
        )
    )
    return results


def check_mq7(run: Run) -> list[Result]:
    results: list[Result] = []
    bad_range = 0
    bad_flag = 0
    for _, sample in run.samples:
        mq7 = sample.get("mq7")
        if not isinstance(mq7, int) or not 0 <= mq7 <= 1023:
            bad_range += 1
            continue
        if bool(sample.get("mq7Alarm")) != (mq7 >= MQ7_THRESHOLD):
            bad_flag += 1

    last = run.samples[-1][1]
    reading = f"{last.get('mq7')} raw"
    if last.get("mq7Alarm"):
        reading += " (alarm)"

    results.append(
        Result(
            "MQ-7",
            "ADC in 0..1023",
            "FAIL" if bad_range else "PASS",
            f"{bad_range} invalid samples" if bad_range else reading,
        )
    )
    results.append(
        Result(
            "MQ-7",
            "alarm flag matches >= 200",
            "FAIL" if bad_flag else "PASS",
            f"{bad_flag} inconsistent samples" if bad_flag else f"threshold {MQ7_THRESHOLD}",
        )
    )
    return results


def check_servo(run: Run) -> list[Result]:
    allowed = {SERVO_IDLE, SERVO_TRIGGER}
    bad = sum(1 for _, sample in run.samples if sample.get("servoDeg") not in allowed)
    last = run.samples[-1][1].get("servoDeg")
    return [
        Result(
            "Servo",
            "-10° idle / 90° triggered",
            "FAIL" if bad else "PASS",
            f"{bad} out-of-domain samples" if bad else f"last: {last}°",
        )
    ]


def check_reed(run: Run) -> list[Result]:
    values = [bool(sample.get("magnetClosed")) for _, sample in run.samples]
    bad = sum(1 for _, sample in run.samples if not isinstance(sample.get("magnetClosed"), bool))
    transitions = sum(1 for a, b in zip(values, values[1:]) if a != b)
    last = run.samples[-1][1]
    return [
        Result(
            "Reed switch",
            "boolean, CLOSED/OPEN",
            "FAIL" if bad else "PASS",
            f"{bad} invalid samples"
            if bad
            else f"last: {'CLOSED' if last.get('magnetClosed') else 'OPEN'}"
            f" · {transitions} transition(s)",
        )
    ]


def check_pir(run: Run) -> list[Result]:
    bad = sum(1 for _, sample in run.samples if not isinstance(sample.get("pir"), bool))
    values = [bool(sample.get("pir")) for _, sample in run.samples]
    edges = sum(1 for a, b in zip(values, values[1:]) if not a and b)
    last = run.samples[-1][1]
    return [
        Result(
            "PIR",
            "boolean, MOTION/CLEAR",
            "FAIL" if bad else "PASS",
            f"{bad} invalid samples"
            if bad
            else f"last: {'MOTION' if last.get('pir') else 'CLEAR'}"
            f" · {edges} rising edge(s)",
        )
    ]


def check_alarm_outputs(run: Run) -> list[Result]:
    bad_fan = 0
    bad_buzzer = 0
    for _, sample in run.samples:
        expected = bool(sample.get("tempAlarm") or sample.get("mq7Alarm"))
        if bool(sample.get("fanOn")) != expected:
            bad_fan += 1
        if bool(sample.get("buzzerOn")) != expected:
            bad_buzzer += 1
    last = run.samples[-1][1]
    expected = bool(last.get("tempAlarm") or last.get("mq7Alarm"))
    return [
        Result(
            "Fan",
            "follows alarm state",
            "FAIL" if bad_fan else "PASS",
            f"{bad_fan} mismatches" if bad_fan else f"expected {'ON' if expected else 'OFF'}",
        ),
        Result(
            "Buzzer",
            "follows alarm state",
            "FAIL" if bad_buzzer else "PASS",
            f"{bad_buzzer} mismatches" if bad_buzzer else f"expected {'ON' if expected else 'OFF'}",
        ),
    ]


def check_rgb(run: Run) -> list[Result]:
    bad = 0
    for _, sample in run.samples:
        fan_on = bool(sample.get("fanOn"))
        expected = (
            "RED"
            if (not sample.get("magnetClosed") or fan_on)
            else "BLUE"
            if sample.get("pir")
            else "GREEN"
        )
        if sample.get("rgb") != expected:
            bad += 1
    last = run.samples[-1][1]
    return [
        Result(
            "RGB status",
            "matches firmware priority",
            "FAIL" if bad else "PASS",
            f"{bad} mismatches" if bad else f"last: {last.get('rgb')}",
        )
    ]


def check_servo_on_pir(run: Run) -> list[Result]:
    """If the PIR rose inside the window, the servo must follow the 3 s pulse."""
    failures: list[str] = []
    edges: list[float] = []
    values = [bool(sample.get("pir")) for _, sample in run.samples]
    for index in range(1, len(values)):
        if values[index] and not values[index - 1]:
            edges.append(run.samples[index][0])

    if not edges:
        return [Result("Servo", "3 s pulse on PIR motion", "SKIP", "no PIR edge during the window")]

    window_end = run.samples[-1][0]
    for edge_at in edges:
        early = [
            sample.get("servoDeg")
            for at, sample in run.samples
            if edge_at <= at <= edge_at + 2.0
        ]
        if SERVO_TRIGGER not in early:
            failures.append("servo did not reach 90° within 2 s of the PIR edge")

    # A long pulse is only measurable when no new motion restarts it.
    for index, edge_at in enumerate(edges):
        next_edge = edges[index + 1] if index + 1 < len(edges) else window_end
        quiet_until = min(edge_at + 5.0, next_edge)
        if quiet_until - edge_at < 5.0:
            continue
        after = [
            sample.get("servoDeg")
            for at, sample in run.samples
            if edge_at + 3.0 <= at <= quiet_until
        ]
        if after and SERVO_IDLE not in after:
            failures.append("servo did not return to idle after the 3 s pulse")

    for at, sample in run.samples:
        if sample.get("servoDeg") != SERVO_TRIGGER:
            continue
        last_edge = max((edge for edge in edges if edge <= at), default=None)
        if last_edge is None or at - last_edge > 4.5:
            failures.append("servo stayed at 90° more than 4.5 s after the last PIR edge")
            break

    return [
        Result(
            "Servo",
            "3 s pulse on PIR motion",
            "FAIL" if failures else "PASS",
            failures[0] if failures else f"{len(edges)} edge(s) followed by 90° → -10°",
        )
    ]


def check_smoke_event(run: Run) -> list[Result]:
    try:
        lines = log_lines()
    except (urllib.error.URLError, OSError, json.JSONDecodeError):
        return [Result("Smoke event", "EVENT SMOKE line", "SKIP", "cannot read /api/log")]

    smoke_lines = [line for line in lines if line.startswith("EVENT SMOKE")]
    alarms = [bool(sample.get("mq7Alarm")) for _, sample in run.samples]
    rising = sum(1 for a, b in zip(alarms, alarms[1:]) if not a and b)
    if rising:
        status = "PASS" if smoke_lines else "FAIL"
        detail = (
            f"{len(smoke_lines)} line(s) in the log"
            if smoke_lines
            else "gas alarm rose but no EVENT SMOKE line"
        )
    else:
        status = "SKIP"
        detail = f"{len(smoke_lines)} line(s) so far, no gas alarm in the window"
    return [Result("Smoke event", "EVENT SMOKE once per alarm", status, detail)]


def print_report(results: list[Result]) -> int:
    if not results:
        print("No checks executed.")
        return 0

    width_component = max(len(result.component) for result in results) + 2
    width_check = max(len(result.check) for result in results) + 2
    print(f"{'COMPONENT':<{width_component}}{'CHECK':<{width_check}}{'RESULT':<8}DETAIL")
    for result in results:
        print(
            f"{result.component:<{width_component}}{result.check:<{width_check}}"
            f"{result.status:<6}{result.detail}"
        )
    failures = [result for result in results if result.status == "FAIL"]
    skips = [result for result in results if result.status == "SKIP"]
    print()
    print(
        f"{len(results) - len(failures) - len(skips)} passed · "
        f"{len(failures)} failed · {len(skips)} skipped"
    )
    return 1 if failures else 0


# --------------------------------------------------------------------------- #
# Interactive checks
# --------------------------------------------------------------------------- #


def wait_for(predicate: Callable[[dict[str, Any]], bool], timeout: float) -> dict[str, Any] | None:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        try:
            snapshot = state()
        except (urllib.error.URLError, OSError, json.JSONDecodeError):
            time.sleep(0.2)
            continue
        if predicate(snapshot):
            return snapshot
        time.sleep(0.15)
    return None


def newest_event(category: str) -> dict[str, Any] | None:
    try:
        items = get_json(f"/api/events?category={category}&limit=1").get("items", [])
    except (urllib.error.URLError, OSError, json.JSONDecodeError):
        return None
    return items[0] if items else None


def latest_event_id(category: str) -> int:
    event = newest_event(category)
    return int(event.get("id", 0)) if event else 0


def prompt(text: str) -> None:
    input(f"\n  {text}\n  Press Enter when ready... ")


def interactive(results: list[Result]) -> None:
    current = state()
    if not current.get("magnetClosed"):
        prompt("REED SWITCH: the cabinet is already open. Close it first.")
        wait_for(lambda s: bool(s.get("magnetClosed")), timeout=25)

    baseline = latest_event_id("cabinet")
    prompt("REED SWITCH: open the cluster cabinet (move the magnet away from the reed).")
    opened = wait_for(lambda s: not s.get("magnetClosed"), timeout=25)
    if opened is None:
        results.append(Result("Reed switch", "OPEN on manipulation", "FAIL", "no OPEN within 25 s"))
    else:
        results.append(Result("Reed switch", "OPEN on manipulation", "PASS", "transition detected"))
        results.append(
            Result(
                "RGB status",
                "RED while the cabinet is open",
                "PASS" if opened.get("rgb") == "RED" else "FAIL",
                f"rgb={opened.get('rgb')}",
            )
        )
        event = newest_event("cabinet")
        ok = bool(
            event
            and event.get("type") == "cabinet_open"
            and int(event.get("id", 0)) > baseline
        )
        results.append(
            Result(
                "History",
                "new cabinet_open recorded",
                "PASS" if ok else "FAIL",
                event.get("type", "no event") if event else "no event",
            )
        )

    baseline = latest_event_id("cabinet")
    prompt("REED SWITCH: put the magnet back (close the cabinet).")
    closed = wait_for(lambda s: bool(s.get("magnetClosed")), timeout=25)
    if closed is None:
        results.append(Result("Reed switch", "CLOSED again", "FAIL", "no CLOSED within 25 s"))
    else:
        event = newest_event("cabinet")
        ok = bool(
            event
            and event.get("type") == "cabinet_closed"
            and int(event.get("id", 0)) > baseline
        )
        results.append(Result("Reed switch", "CLOSED again", "PASS", "transition detected"))
        results.append(
            Result(
                "History",
                "new cabinet_closed recorded",
                "PASS" if ok else "FAIL",
                event.get("type", "no event") if event else "no event",
            )
        )

    baseline = latest_event_id("room")
    prompt("PIR: wave your hand in front of the HC-SR501.")
    motion = wait_for(lambda s: bool(s.get("pir")), timeout=25)
    if motion is None:
        results.append(Result("PIR", "MOTION on movement", "FAIL", "no MOTION within 25 s"))
        return

    results.append(Result("PIR", "MOTION on movement", "PASS", "transition detected"))
    edge_at = time.monotonic()
    window: list[tuple[float, dict[str, Any]]] = []
    while time.monotonic() - edge_at < SERVO_ACTIVE_S + 2.5:
        try:
            window.append((time.monotonic(), state()))
        except (urllib.error.URLError, OSError, json.JSONDecodeError):
            pass
        time.sleep(0.2)

    reached = any(sample.get("servoDeg") == SERVO_TRIGGER for _, sample in window)
    returned = (
        any(sample.get("servoDeg") == SERVO_IDLE for at, sample in window if at - edge_at >= SERVO_ACTIVE_S)
        if reached
        else False
    )
    results.append(
        Result(
            "Servo",
            "90° when PIR triggers",
            "PASS" if reached else "FAIL",
            "reached 90°" if reached else "never reached 90°",
        )
    )
    results.append(
        Result(
            "Servo",
            "returns to -10° after 3 s",
            "PASS" if returned else "FAIL",
            "idle again" if returned else "still at 90° after 5.5 s",
        )
    )

    event = newest_event("room")
    ok = bool(
        event
        and event.get("type") == "room_entry"
        and int(event.get("id", 0)) > baseline
    )
    results.append(
        Result(
            "History",
            "new room_entry recorded",
            "PASS" if ok else "FAIL",
            event.get("type", "no event") if event else "no event",
        )
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Live cluster hardware check")
    parser.add_argument("--duration", type=float, default=8.0, help="passive sampling window (s)")
    parser.add_argument("--interactive", action="store_true", help="guided reed + PIR checks")
    parser.add_argument("--no-passive", action="store_true", help="skip the sampling window")
    args = parser.parse_args()

    snapshot = check_gateway()
    if snapshot is None:
        return 2

    print(f"Gateway {BASE_URL} · serial connected")
    print(
        f"Snapshot: temp={fmt_temp(snapshot.get('tempC'))} "
        f"mq7={snapshot.get('mq7')} pir={snapshot.get('pir')} "
        f"magnet={'CLOSED' if snapshot.get('magnetClosed') else 'OPEN'} "
        f"servo={snapshot.get('servoDeg')}° fan={snapshot.get('fanOn')} "
        f"buzzer={snapshot.get('buzzerOn')} rgb={snapshot.get('rgb')}"
    )

    results: list[Result] = []
    if not args.no_passive:
        print(f"\nSampling {args.duration:g} s...")
        run = Run(samples=collect(args.duration))
        if not run.samples:
            print("No samples received.")
            return 2
        results.extend(check_temperature(run))
        results.extend(check_mq7(run))
        results.extend(check_pir(run))
        results.extend(check_servo(run))
        results.extend(check_reed(run))
        results.extend(check_alarm_outputs(run))
        results.extend(check_rgb(run))
        results.extend(check_servo_on_pir(run))
        results.extend(check_smoke_event(run))

    print()
    exit_code = print_report(results)

    if args.interactive:
        print("\nInteractive checks")
        guided: list[Result] = []
        interactive(guided)
        print()
        exit_code = max(exit_code, print_report(guided))

    return exit_code


if __name__ == "__main__":
    sys.exit(main())
