#!/usr/bin/env python3
"""Sirve la app en este computador, recibe los videos de calibración en referencia/ y hace de puente a la luz."""
import http.server
import os
import re
import sys
import json

from puente import Bridge

BRIDGE = Bridge()

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
ORIGINS = {f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"}
LIMIT = 600 * 1024 * 1024


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass

    def reply(self, status, body=b""):
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/luz/estado":
            return self.reply(200, json.dumps({"disponible": BRIDGE.available, "conectada": BRIDGE.available and BRIDGE.connected}).encode())
        super().do_GET()

    def light(self):
        """Órdenes a la luz. Solo las acepta de la propia app."""
        size = int(self.headers.get("Content-Length") or 0)
        if self.headers.get("Origin") not in ORIGINS or size > 512 or not BRIDGE.available:
            return self.reply(403)
        body = self.rfile.read(size)
        try:
            if self.path == "/luz/conectar" and size == 512:
                BRIDGE.connect(body)
            elif self.path == "/luz/trama" and size == 512:
                BRIDGE.send(body)
            elif self.path == "/luz/desconectar":
                BRIDGE.close()
            else:
                return self.reply(404)
        except Exception as error:
            return self.reply(503, str(error).encode())
        self.reply(204)

    def do_POST(self):
        if self.path.startswith("/luz/"):
            return self.light()
        # solo la propia app puede escribir archivos
        match = re.fullmatch(r"/captura/([a-z0-9][a-z0-9._-]{0,80}\.(webm|mp4|json))", self.path)
        size = int(self.headers.get("Content-Length") or 0)
        if not match or self.headers.get("Origin") not in ORIGINS or not 0 < size <= LIMIT:
            self.send_error(403)
            return
        os.makedirs(os.path.join(ROOT, "referencia"), exist_ok=True)
        with open(os.path.join(ROOT, "referencia", match[1]), "wb") as out:
            while size:
                chunk = self.rfile.read(min(size, 1 << 20))
                if not chunk:
                    break
                out.write(chunk)
                size -= len(chunk)
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    print(f"SenseLights en http://127.0.0.1:{PORT}  (cierra esta ventana para apagarlo)")
    print("Puente a la luz:", "listo" if BRIDGE.available else "no disponible (falta bleak)")
    try:
        http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        BRIDGE.close()
