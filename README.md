# SenseLights

Luces DMX (y pronto visuales) que reaccionan a la música en vivo, en el navegador. Hecho para sets de techno de D3LAHZ.

## Usar
Abrir en Chrome o Edge, apretar **Escuchar** y elegir la entrada de audio en la pestaña **Audio y DMX**.
Para probar sin conectar nada: **Tema de prueba** o **Abrir un tema…**.

Teclas en la pestaña Luces: `S` estrobo (mantener) · `B` blackout · `C` congelar · `T` tap · `N` tema nuevo · `D` drop · `1`–`5` estilos.

## Estado
- [x] Etapa 1: audio, motor de luces, emulador, controles en vivo.
- [x] Modo de 17 canales medido con la cámara: forma de la luz, motores, 12 efectos de movimiento, 30 efectos de aros, colores, estrobo y dimmer.
- [x] Salida real por RY-AI2 (Bluetooth), modos 17 y 31 canales. **La salida desde la app aún no se prueba con la luz** (las tramas son las mismas que sí funcionan desde Python).
- [ ] Enttec DMX USB Pro / Open DMX por USB.
- [ ] Etapa 3: visuales en la misma página.

## Calibrar la luz
Abriendo la app desde este computador, el video de cada secuencia queda en `referencia/` (desde la web publicada se descarga).

## Límites conocidos
- El modo de 31 canales sigue el manual; falta medirlo con la luz.
- Los efectos de aros del emulador reproducen unos 4 segundos reales de cada uno, en bucle; los más largos no se ven completos.
- Los efectos de movimiento son un ajuste a lo medido (ritmo, orden entre cabezas y recorrido), no cuadro por cuadro. Se midieron con velocidad XY en 0.
- Los láseres no se filmaron (para no dañar la cámara): su dibujo es ilustrativo. Tampoco está confirmado hacia qué lado gira el canal 1.
- No adivina el futuro: un drop se reconoce cuando vuelve el bombo.
- En una mezcla, un tema nuevo solo se detecta por silencio o cambio de tempo; para lo demás está el botón.

## Desarrollo
Sin dependencias ni compilación.

    npm start     # http://127.0.0.1:8770  (o doble clic en "Abrir SenseLights.command")
    npm test      # pruebas del análisis y el motor (Node 20+)

`tools/probar-masters.mjs` mide tempo y secciones sobre archivos de audio (usa ffmpeg).
