#!/usr/bin/env python3
"""Pruebas de límites de conexión y timeout HTTP (sin datos reales)."""
import importlib.util
import io
import os
import pathlib
import socket
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory(prefix="novagest-http-hardening-") as data_dir:
    previous = os.environ.get("DATA_DIR")
    os.environ["DATA_DIR"] = data_dir
    try:
        spec = importlib.util.spec_from_file_location("ng_http_hardening", ROOT / "server" / "novagest_server.py")
        server_module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(server_module)
    finally:
        if previous is None:
            os.environ.pop("DATA_DIR", None)
        else:
            os.environ["DATA_DIR"] = previous


class FakeSocket:
    def __init__(self):
        self.timeout = None

    def settimeout(self, value):
        self.timeout = value

    def makefile(self, *_args, **_kwargs):
        return io.BytesIO()


handler = server_module.Api.__new__(server_module.Api)
handler.request = FakeSocket()
handler.setup()
assert handler.request.timeout == server_module.REQUEST_TIMEOUT_SECONDS
print("OK: cada conexión HTTP recibe timeout de inactividad configurado")

httpd = server_module.BoundedThreadingHTTPServer(("127.0.0.1", 0), server_module.Api, max_workers=1)
worker = threading.Thread(target=httpd.serve_forever, daemon=True)
worker.start()
assert httpd._request_slots.acquire(blocking=False)
try:
    try:
        with socket.create_connection(httpd.server_address, timeout=3) as client:
            client.sendall(b"GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
            response = bytearray()
            while True:
                chunk = client.recv(4096)
                if not chunk:
                    break
                response.extend(chunk)
        decoded = bytes(response)
        assert b"503 Service Unavailable" in decoded, decoded[:200]
        assert b"Retry-After: 5" in decoded, decoded[:200]
        print("OK: el límite de concurrencia rechaza exceso con 503 y Retry-After")
    finally:
        httpd._request_slots.release()

    with socket.create_connection(httpd.server_address, timeout=3) as client:
        client.sendall(b"GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
        response = bytearray()
        while True:
            chunk = client.recv(8192)
            if not chunk:
                break
            response.extend(chunk)
    assert b"200 OK" in response, bytes(response[:200])
    assert httpd._request_slots.acquire(timeout=3), "el hilo terminado no liberó su cupo"
    httpd._request_slots.release()
    print("OK: solicitudes atendidas liberan su cupo de concurrencia")
finally:
    httpd.shutdown()
    httpd.server_close()
    worker.join(timeout=3)
    assert not worker.is_alive()

print("OK: endurecimiento HTTP")
