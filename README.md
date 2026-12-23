# SenseLights

Luces DMX (y pronto visuales) que reaccionan a la música en vivo, en el navegador. Hecho para sets de techno de D3LAHZ.

## Usar
Abrir en Chrome o Edge, apretar **Escuchar** y elegir la entrada de audio en la pestaña **Audio y DMX**.
Para probar sin conectar nada: **Tema de prueba** o **Abrir un tema…**.

Teclas en la pestaña Luces: `S` estrobo (mantener) · `B` blackout · `C` congelar · `T` tap · `N` tema nuevo · `D` drop · `1`–`5` estilos.

## Estado
- [x] Etapa 1: audio, motor de luces, emulador (17 canales), controles en vivo.
- [x] Salida real por RY-AI2 (Bluetooth), modos 17 y 31 canales, calibración con cámara. **Sin probar aún con la luz.**
- [ ] Enttec DMX USB Pro / Open DMX por USB.
- [ ] Etapa 3: visuales en la misma página.

## Calibrar la luz
Abriendo la app desde este computador, el video de cada secuencia queda en `referencia/` (desde la web publicada se descarga).

## Límites conocidos
- El modo de 31 canales sigue el manual; falta confirmarlo con la luz.
- El emulador es una aproximación: posiciones según el manual; velocidades de motor y varios efectos sin calibrar.
- No adivina el futuro: un drop se reconoce cuando vuelve el bombo.
- En una mezcla, un tema nuevo solo se detecta por silencio o cambio de tempo; para lo demás está el botón.

## Desarrollo
Sin dependencias ni compilación.

    npm start     # http://127.0.0.1:8770  (o doble clic en "Abrir SenseLights.command")
    npm test      # pruebas del análisis y el motor (Node 20+)

`tools/probar-masters.mjs` mide tempo y secciones sobre archivos de audio (usa ffmpeg).
