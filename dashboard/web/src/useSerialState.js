import { useEffect, useMemo, useState } from "react";

const fallback = {
  connected: false,
  raw: "Esperando gateway...",
  tempC: null,
  tempAlarm: false,
  mq7: null,
  mq7Alarm: false,
  pir: false,
  servoDeg: -10,
  magnetClosed: true,
  fanOn: false,
  buzzerOn: false,
  rgb: "GREEN",
};

function wsUrl() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}

function demoFrame(tick) {
  const tempC = Number((22 + Math.sin(tick / 5) * 2.6 + (tick % 26 > 20 ? 4.6 : 0)).toFixed(1));
  const tempAlarm = tempC >= 29.5;
  const mq7 = Math.round(130 + Math.sin(tick / 3.4) * 55 + (tick % 34 > 28 ? 520 : 0));
  const mq7Alarm = mq7 >= 420;
  const pir = tick % 17 < 3;
  const servoDeg = pir ? 90 : -10;
  const magnetClosed = !(tick % 41 > 34);
  const fanOn = tick < 14 || tempC > 26.5 || mq7Alarm;
  const buzzerOn = tempAlarm || mq7Alarm;
  const rgb = mq7Alarm ? "RED" : fanOn ? "BLUE" : "GREEN";

  return {
    tempC,
    tempAlarm,
    mq7,
    mq7Alarm,
    pir,
    servoDeg,
    magnetClosed,
    fanOn,
    buzzerOn,
    rgb,
    raw: `TEMP=${tempC.toFixed(1)}C | MQ7_A0=${mq7} | PIR=${pir ? "YES" : "NO"} | SERVO=${servoDeg} | MAGNET=${
      magnetClosed ? "CLOSED" : "OPEN"
    } | FAN=${fanOn ? "ON" : "OFF"} | BUZZER=${buzzerOn ? "ON" : "OFF"} | RGB=${rgb}`,
  };
}

export function useSerialState() {
  const demo = useMemo(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo"),
    []
  );
  const [state, setState] = useState(() => (demo ? { ...fallback, connected: true } : fallback));
  const [log, setLog] = useState([]);

  useEffect(() => {
    if (!demo) return undefined;

    let tick = 0;
    const id = window.setInterval(() => {
      tick += 1;
      const frame = demoFrame(tick);
      setState((prev) => ({ ...prev, ...frame }));
      setLog((lines) => [...lines.slice(-80), frame.raw]);
    }, 1200);

    return () => window.clearInterval(id);
  }, [demo]);

  useEffect(() => {
    if (demo) return undefined;

    let socket;
    let poll;
    let closed = false;

    const remember = (payload) => {
      setState((prev) => ({ ...prev, ...payload }));
      if (payload.raw) {
        setLog((lines) => [...lines.slice(-80), payload.raw]);
      }
    };

    const connect = () => {
      socket = new WebSocket(wsUrl());
      socket.onmessage = (event) => {
        remember(JSON.parse(event.data));
      };
      socket.onclose = () => {
        if (!closed) {
          poll = window.setTimeout(connect, 1500);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      window.clearTimeout(poll);
      socket?.close();
    };
  }, [demo]);

  return { state, log, demo };
}
