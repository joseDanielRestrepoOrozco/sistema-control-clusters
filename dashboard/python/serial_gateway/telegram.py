from __future__ import annotations

import http.client
import json
import os
import socket
import ssl
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

_missing_warned = False


def telegram_configured() -> bool:
    return bool(
        os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
        and os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    )


class _IPv4HTTPSConnection(http.client.HTTPSConnection):
    def connect(self) -> None:
        timeout = self.timeout if self.timeout is not None else 20
        last_error: OSError | None = None
        for family, socktype, proto, _, sockaddr in socket.getaddrinfo(
            self.host,
            self.port,
            socket.AF_INET,
            socket.SOCK_STREAM,
        ):
            sock = socket.socket(family, socktype, proto)
            sock.settimeout(timeout)
            try:
                sock.connect(sockaddr)
                context = self._context or ssl.create_default_context()
                self.sock = context.wrap_socket(sock, server_hostname=self.host)
                return
            except OSError as error:
                last_error = error
                sock.close()
        if last_error is not None:
            raise last_error
        raise OSError("No hay dirección IPv4 para api.telegram.org")


class _IPv4HTTPSHandler(urllib.request.HTTPSHandler):
    def https_open(self, req: urllib.request.Request):
        return self.do_open(_IPv4HTTPSConnection, req)


def _urlopen(request: urllib.request.Request, timeout: int):
    opener = urllib.request.build_opener(_IPv4HTTPSHandler())
    return opener.open(request, timeout=timeout)


def notify_smoke(snapshot: dict[str, Any]) -> None:
    global _missing_warned
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if not token or not chat_id:
        if not _missing_warned:
            print(
                "Telegram: falta TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID; "
                "no se enviará la alarma de humo."
            )
            _missing_warned = True
        return

    mq7 = snapshot.get("mq7")
    raw = snapshot.get("raw", "")
    text = (
        "Alarma de humo/gas en el cluster.\n"
        "LED rojo activado.\n"
        f"MQ7_A0={mq7}\n"
        f"{raw}"
    )
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    body = urllib.parse.urlencode({"chat_id": chat_id, "text": text}).encode("utf-8")
    request = urllib.request.Request(url, data=body, method="POST")
    try:
        with _urlopen(request, timeout=20) as response:
            payload = json.loads(response.read().decode("utf-8"))
        if not payload.get("ok"):
            print(f"Telegram: error {payload}")
            return
        print("Telegram: mensaje de humo enviado")
    except (urllib.error.URLError, TimeoutError, OSError, RuntimeError) as error:
        print(
            "Telegram: no se alcanza api.telegram.org (este Wi‑Fi bloquea Telegram). "
            f"Detalle: {error}. Prueba datos del celular o una VPN y reinicia uvicorn."
        )
