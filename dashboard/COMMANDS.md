# Run against the real Mega + Telegram

Only the hardware path: Arduino Mega over USB, the Python gateway, and the smoke
alarm pushed to Telegram. No mock, no demo.

## 1. Find the board

```bash
ls -l /dev/serial/by-id/
```

The Mega shows up as `/dev/ttyACM0` on this machine
(`usb-Arduino_Srl_Arduino_Mega_... -> ../../ttyACM0`).

If opening the port fails with a permission error:

```bash
sudo usermod -aG dialout "$USER"   # then log out and back in
```

## 2. Telegram credentials (once)

1. Talk to [@BotFather](https://t.me/BotFather), create a bot, copy the token.
2. Start a chat with the bot and get your chat id from
   [@userinfobot](https://t.me/userinfobot).
3. Put both in `dashboard/python/.env`:

```bash
cd dashboard/python
cp .env.example .env    # only if .env does not exist yet
$EDITOR .env
```

```dotenv
SERIAL_PORT=/dev/ttyACM0
SERIAL_BAUD=9600
TELEGRAM_BOT_TOKEN=...
TELEGRAM_CHAT_ID=...
```

Do not commit `.env`: it contains the bot token.

## 3. Free the USB port

Close anything else that may own `/dev/ttyACM0`:

- the Arduino IDE Serial Monitor
- `telegram_smoke_bot.py` (the gateway already sends the Telegram alert)
- any other `uvicorn` / script reading the serial port

## 4. Start the gateway

```bash
cd dashboard/python
source .venv/bin/activate
export SERIAL_PORT=/dev/ttyACM0
export SERIAL_BAUD=9600
uvicorn serial_gateway.app:app --host 127.0.0.1 --port 8766
```

`SERIAL_PORT` is exported explicitly so a leftover `SERIAL_PORT=mock` in the
shell cannot win over `.env`.

## 5. Verify the link

```bash
curl -s http://127.0.0.1:8766/api/health
# {"status":"ok","telegramConfigured":true}

curl -s http://127.0.0.1:8766/api/state
curl -s "http://127.0.0.1:8766/api/events?limit=10"
```

`telegramConfigured` must be `true`. If it is `false`, the token/chat id are
missing or the gateway was started before editing `.env`.

## 6. Telegram connectivity test

Send a message through the same bot, without touching the Mega:

```bash
cd dashboard/python
set -a; . ./.env; set +a

python3 - <<'PY'
import os, urllib.parse, urllib.request

token = os.environ["TELEGRAM_BOT_TOKEN"]
chat = os.environ["TELEGRAM_CHAT_ID"]
data = urllib.parse.urlencode({"chat_id": chat, "text": "Prueba cluster"}).encode()
url = f"https://api.telegram.org/bot{token}/sendMessage"
with urllib.request.urlopen(url, data=data, timeout=20) as response:
    print(response.read().decode())
PY
```

If it times out, the local network is blocking `api.telegram.org`: try mobile
data or a VPN and restart the gateway.

## 7. Start the web dashboard

```bash
cd dashboard/web
npm run dev
```

Open `http://127.0.0.1:5173` (no query string). The Vite proxy forwards `/api`
and `/ws` to the live gateway.

## 8. End-to-end smoke alarm

When the MQ-7 crosses the threshold (200), the Mega prints one line:

```text
EVENT SMOKE MQ7_A0=<value>
```

The gateway forwards it to Telegram once per alarm and logs
`Telegram: mensaje de humo enviado` in the uvicorn console. The same threshold
flips `MQ7_ALARM=YES`, turns the status LED red and raises the buzzer.

## 9. Event history

Events are stored in `dashboard/python/data/events.db` (override with
`EVENTS_DB`) and served newest-first:

```bash
curl -s "http://127.0.0.1:8766/api/events?limit=20"
curl -s "http://127.0.0.1:8766/api/events?category=smoke"
curl -s "http://127.0.0.1:8766/api/events?category=temp"
curl -s "http://127.0.0.1:8766/api/events?category=cabinet"
curl -s "http://127.0.0.1:8766/api/events?category=room"
```

## 10. Component read tests

With the gateway running against the Mega:

```bash
cd dashboard/python
source .venv/bin/activate
python tools/hardware_check.py --duration 10
```

Validates the serial readings of every component:

- DS18B20: value in -55..125 °C and `TEMP_ALARM` consistent with > 25 °C
- MQ-7: ADC in 0..1023 and `MQ7_ALARM` consistent with >= 200
- PIR: boolean reading and rising edges
- Servo: -10° idle / 90° trigger domain, and the 3 s pulse after a PIR edge
- Reed switch: CLOSED/OPEN reading
- Fan and buzzer: both follow the alarm state
- RGB: red on cabinet open or alarm, blue on motion, green otherwise
- `EVENT SMOKE`: one line per gas alarm

Guided physical checks (cabinet + PIR/servo):

```bash
python tools/hardware_check.py --interactive
```

It asks you to open the cabinet, then verifies the RGB goes red and a
`cabinet_open` event is stored, and asks you to wave at the PIR to verify the
90° → -10° servo pulse and the `room_entry` event.
