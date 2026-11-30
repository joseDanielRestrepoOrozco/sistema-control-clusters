import { useEffect, useRef, useState } from "react";
import { ClusterScene } from "./ClusterScene.jsx";
import { useSerialState } from "./useSerialState.js";
import { usePirDoor } from "./usePirDoor.js";
import { useEventHistory } from "./useEventHistory.js";
import { rgbColor } from "./scene/palette.js";

const RGB_LABEL = { RED: "Rojo", BLUE: "Azul", GREEN: "Verde" };

const HISTORY_FILTERS = [
  { id: "", label: "Todo" },
  { id: "room", label: "Ingreso" },
  { id: "cabinet", label: "Gabinete" },
  { id: "smoke", label: "Humo" },
  { id: "temp", label: "Temperatura" },
];

const EVENT_TIME = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function eventTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = {};
  for (const part of EVENT_TIME.formatToParts(date)) parts[part.type] = part.value;
  return `${parts.day}/${parts.month} ${parts.hour}:${parts.minute}:${parts.second}`;
}

function eventDetail(event) {
  if (event.type.startsWith("temp") && event.details?.tempC != null) {
    return `${event.details.tempC} °C`;
  }
  if (event.type.startsWith("smoke") && event.details?.mq7 != null) {
    return `MQ7 ${event.details.mq7}`;
  }
  return "";
}

function Chip({ tone = "idle", children }) {
  return <span className={`chip chip--${tone}`}>{children}</span>;
}

function Row({ label, hint, children }) {
  return (
    <div className="row">
      <span className="row__label">
        {label}
        {hint ? <em>{hint}</em> : null}
      </span>
      {children}
    </div>
  );
}

function Meter({ value, max, tone }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={`meter meter--${tone}`}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function App() {
  const { state, log, demo } = useSerialState();
  const logRef = useRef(null);
  const pirDoor = usePirDoor(state.pir);
  const doorOpen = pirDoor;
  const tamper = !state.magnetClosed;
  const [historyFilter, setHistoryFilter] = useState("");
  const history = useEventHistory({ limit: 40, category: historyFilter });

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log]);

  const gasPct = state.mq7 == null ? 0 : (state.mq7 / 1023) * 100;
  const alarm = state.tempAlarm || state.mq7Alarm || tamper;

  const warnings = [];
  if (tamper) warnings.push("Gabinete abierto · posible manipulación");
  if (state.tempAlarm) warnings.push("Temperatura fuera de rango");
  if (state.mq7Alarm) warnings.push("Gas sobre el umbral");

  return (
    <div className="app">
      <section className="viewport">
        <ClusterScene state={state} doorOpen={doorOpen} />

        <header className="hud hud--top">
          <div className="hud__brand">
            <span className="hud__pulse" data-alarm={alarm} />
            <div>
              <strong>Sala técnica</strong>
              <span>Piso elevado · nodo 01</span>
            </div>
          </div>
          <div className="hud__tags">
            {demo ? <Chip tone="info">demo</Chip> : null}
            {tamper ? <Chip tone="alert">gabinete abierto</Chip> : null}
            <Chip tone={state.connected ? "ok" : "warn"}>
              {state.connected ? "Serial conectado" : "Sin serial"}
            </Chip>
          </div>
        </header>

        <footer className="hud hud--bottom">
          <span className="hud__hint">Arrastrá para orbitar · rueda para zoom</span>
          <span className="hud__legend">
            <i className="dot dot--air" /> flujo de aire
            <i className="dot dot--fan" /> fan en plenum
          </span>
        </footer>
      </section>

      <aside className="panel">
        <div className="panel__head">
          <span className="panel__eyebrow">Cluster en vivo</span>
          <h1>{state.connected ? "Telemetría" : "Esperando gateway"}</h1>
          <p className="panel__sub">
            {state.connected
              ? "Lecturas del nodo en tiempo real."
              : "Abrí el gateway serial para ver datos."}
          </p>
        </div>

        {warnings.map((message) => (
          <div className="alert-bar" key={message}>
            <span />
            {message}
          </div>
        ))}

        <div className="cards">
          <article className={`card ${state.tempAlarm ? "card--alert" : ""}`}>
            <span className="card__label">Temperatura</span>
            <strong className="card__value">
              {state.tempC == null ? "—" : state.tempC}
              <small>°C</small>
            </strong>
            <Meter value={state.tempC ?? 0} max={45} tone={state.tempAlarm ? "alert" : "cool"} />
            <span className="card__foot">umbral 30 °C</span>
          </article>

          <article className={`card ${state.mq7Alarm ? "card--alert" : ""}`}>
            <span className="card__label">MQ-7 · CO</span>
            <strong className="card__value">
              {state.mq7 ?? "—"}
              <small>ADC</small>
            </strong>
            <Meter value={state.mq7 ?? 0} max={1023} tone={state.mq7Alarm ? "alert" : "warm"} />
            <span className="card__foot">{Math.round(gasPct)}% de escala</span>
          </article>
        </div>

        <h2 className="section-title">Actuadores</h2>
        <div className="rows">
          <Row label="Fan del plenum" hint="suelo técnico">
            <Chip tone={state.fanOn ? "on" : "idle"}>{state.fanOn ? "ON" : "OFF"}</Chip>
          </Row>
          <Row label="Servo de rejilla">
            <Chip tone="info">{state.servoDeg}°</Chip>
          </Row>
          <Row label="Buzzer">
            <Chip tone={state.buzzerOn ? "alert" : "idle"}>{state.buzzerOn ? "ON" : "OFF"}</Chip>
          </Row>
          <Row label="LED de estado">
            <Chip tone={state.rgb === "RED" ? "alert" : "info"}>
              <i className="dot" style={{ background: rgbColor(state.rgb) }} />
              {RGB_LABEL[state.rgb] ?? state.rgb}
            </Chip>
          </Row>
        </div>

        <h2 className="section-title">Sensores</h2>
        <div className="rows">
          <Row label="PIR" hint="abre la puerta 3 s">
            <Chip tone={state.pir ? "warn" : "idle"}>{state.pir ? "MOTION" : "CLEAR"}</Chip>
          </Row>
          <Row label="Imán de gabinete" hint="detecta manipulación">
            <Chip tone={tamper ? "alert" : "ok"}>{tamper ? "TAMPER" : "CERRADO"}</Chip>
          </Row>
        </div>

        <h2 className="section-title">
          Historial de eventos
          <span className="section-title__count">{history.total}</span>
        </h2>

        <div className="history">
          <div className="history__bar">
            {HISTORY_FILTERS.map((filter) => (
              <button
                key={filter.id || "all"}
                type="button"
                className={`history__filter ${historyFilter === filter.id ? "is-active" : ""}`}
                onClick={() => setHistoryFilter(filter.id)}
              >
                {filter.label}
              </button>
            ))}
            <button
              type="button"
              className="history__refresh"
              onClick={history.reload}
              aria-label="Actualizar historial"
              title="Actualizar historial"
            >
              ⟳
            </button>
          </div>

          {history.status === "error" ? (
            <p className="history__empty">Historial no disponible: no hay gateway conectado.</p>
          ) : history.status === "loading" ? (
            <p className="history__empty">Cargando historial…</p>
          ) : history.items.length === 0 ? (
            <p className="history__empty">Sin eventos registrados.</p>
          ) : (
            <ul className="history__list">
              {history.items.map((event) => {
                const detail = eventDetail(event);
                return (
                  <li key={event.id} className={`event event--${event.severity}`}>
                    <i className="event__dot" />
                    <div className="event__body">
                      <span className="event__message">
                        {event.message}
                        {detail ? <em> · {detail}</em> : null}
                      </span>
                      <span className="event__meta">{eventTime(event.createdAt)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <h2 className="section-title">
          Consola serial
          <span className="section-title__count">{log.length}</span>
        </h2>
        <pre ref={logRef} className="log">
          {log.length ? log.join("\n") : "Sin líneas todavía"}
        </pre>
      </aside>
    </div>
  );
}
