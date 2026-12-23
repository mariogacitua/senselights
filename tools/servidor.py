#!/usr/bin/env python3
"""Sirve la app en este computador y recibe los videos de calibración en referencia/."""
import http.server
import os
import re
import sys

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

    def do_POST(self):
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
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
