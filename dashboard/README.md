# Cluster dashboard

Monorepo with two apps:

- `python/` — FastAPI gateway: live Arduino serial, REST state, WebSocket, optional outbound webhook
- `web/` — React + Three.js mockup that consumes that feed

The Mega has no Wi-Fi. Keep USB connected and run the Python app on the same PC.

## Python

```bash
cd dashboard/python
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export SERIAL_PORT=/dev/ttyACM0   # or mock
export SERIAL_BAUD=9600
uvicorn serial_gateway.app:app --host 127.0.0.1 --port 8766
```

`SERIAL_PORT=mock` generates sample lines without an Arduino.

The gateway keeps a SQLite event log in `dashboard/python/data/events.db` (override with `EVENTS_DB`). It records the meaningful transitions of the serial stream:

- `room` / `room_entry` — PIR detects someone entering the room
- `cabinet` / `cabinet_open`, `cabinet_closed` — reed switch on the cluster cabinet (tamper)
- `smoke` / `smoke_alarm`, `smoke_clear` — MQ-7 gas/smoke signal
- `temp` / `temp_alarm`, `temp_clear` — high temperature signal

Query it with:

```bash
curl "http://127.0.0.1:8766/api/events?limit=50&offset=0"
curl "http://127.0.0.1:8766/api/events?category=smoke"
```

The response is `{ "items": [...], "total": n, "limit": ..., "offset": ... }`, newest first. Every item has `createdAt` (UTC ISO-8601), `category`, `type`, `severity` (`info` / `warning` / `critical`), `message` and `details`.

Run the gateway tests with:

```bash
cd dashboard/python
.venv/bin/python -m unittest discover -s tests -t .
```

### Telegram (alarma de humo)

The Mega prints `EVENT SMOKE` once when the MQ-7 crosses the threshold. The gateway sends that to Telegram so the USB port stays with this process (do not run `telegram_smoke_bot.py` at the same time).

1. In Telegram, talk to [@BotFather](https://t.me/BotFather), create a bot, copy the token.
2. Start a chat with the bot, then get your chat id from [@userinfobot](https://t.me/userinfobot) (or `getUpdates` after sending the bot a message).
3. Copy `python/.env.example` to `python/.env` and fill in the values:

```bash
cd dashboard/python
cp .env.example .env
```

4. Restart uvicorn. `GET /api/health` should show `"telegramConfigured": true`.

Smoke alerts are skipped while `SERIAL_PORT=mock` unless you set `TELEGRAM_ALLOW_MOCK=1`.

## Web

```bash
cd dashboard/web
npm install
npm run dev
```

Open the Vite URL. The dev server proxies `/api` and `/ws` to port 8766.

Add `?demo=1` to the URL to drive the mockup with a synthetic serial feed (fan, door, alarms) when no gateway is running.

The scene is a raised technical floor: the fan sits in the plenum below, air rises through the perforated tiles, and the wall console mirrors the live telemetry.

Behaviour shown in 3D: a PIR activation opens the room door for 3 s, while the reed switch on the cluster cabinet opens its glass door and raises a tamper alert.

Do not open the Arduino Serial Monitor at the same time as the Python gateway: only one process can own the USB port.
