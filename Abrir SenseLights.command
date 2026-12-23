#!/bin/bash
# Doble clic: abre la app en Chrome desde este computador, con el puente Bluetooth a la luz.
cd "$(dirname "$0")"
(sleep 1; open -a "Google Chrome" "http://127.0.0.1:8770/#luces") &
# el puente necesita Python con bleak (el de dmx-lights lo tiene)
PY="$HOME/dmx-lights/venv/bin/python3"
[ -x "$PY" ] || PY=python3
exec "$PY" -B tools/servidor.py 8770
