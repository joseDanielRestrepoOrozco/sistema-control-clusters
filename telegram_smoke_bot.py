#!/usr/bin/env python3
"""Standalone Mega serial → Telegram on MQ-7 smoke/gas alarm.

Prefer the dashboard gateway instead: it already owns /dev/ttyACM0 and
sends Telegram when it sees EVENT SMOKE. This script cannot share the USB
port with uvicorn.
"""

import os
import sys
import json
import urllib.error
import urllib.parse
import urllib.request

try:
    import serial
except ImportError:
    sys.exit("Instala pyserial: pip install pyserial")

BAUD = 9600
EVENT_PREFIX = "EVENT SMOKE"


def env(name):
    value = os.environ.get(name, "").strip()
    if not value:
        sys.exit(f"Falta la variable de entorno {name}")
    return value


def send_telegram(token, chat_id, text):
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    body = urllib.parse.urlencode(
        {"chat_id": chat_id, "text": text}
    ).encode("utf-8")
    request = urllib.request.Request(url, data=body, method="POST")
    with urllib.request.urlopen(request, timeout=20) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if not payload.get("ok"):
        raise RuntimeError(payload)


def main():
    token = env("TELEGRAM_BOT_TOKEN")
    chat_id = env("TELEGRAM_CHAT_ID")
    port = os.environ.get("SERIAL_PORT", "/dev/ttyACM0")

    print(f"Leyendo {port} a {BAUD} baudios. Ctrl+C para salir.")
    with serial.Serial(port, BAUD, timeout=1) as mega:
        while True:
            raw = mega.readline()
            if not raw:
                continue
            line = raw.decode("utf-8", errors="replace").strip()
            if not line:
                continue
            print(line)
            if line.startswith(EVENT_PREFIX):
                message = (
                    "Alarma de humo/gas en el cluster.\n"
                    "LED rojo activado.\n"
                    f"{line}"
                )
                try:
                    send_telegram(token, chat_id, message)
                    print("Telegram: mensaje enviado")
                except (urllib.error.URLError, RuntimeError) as error:
                    print(f"Telegram: error {error}")


if __name__ == "__main__":
    main()
