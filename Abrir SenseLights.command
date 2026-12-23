#!/bin/bash
# Doble clic: abre la app en Chrome desde este computador (necesario para que los videos queden en referencia/).
cd "$(dirname "$0")"
(sleep 1; open -a "Google Chrome" "http://127.0.0.1:8770/#luces") &
exec python3 tools/servidor.py 8770
