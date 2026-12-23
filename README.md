# SenseLights

Luces DMX (y pronto visuales) que reaccionan a la música en vivo, en el navegador. Hecho para sets de techno de D3LAHZ.

## Usar
Abrir en Chrome o Edge, apretar **Escuchar** y elegir la entrada de audio en la pestaña **Audio y DMX**.
Para probar sin conectar nada: **Tema de prueba** o **Abrir un tema…**.

Teclas en la pestaña Luces: `S` estrobo (mantener) · `B` blackout · `C` congelar · `T` tap · `N` tema nuevo · `D` drop · `1`–`5` estilos.

## Estado
- [x] Etapa 1: audio, motor de luces, emulador, controles en vivo.
- [x] Modos de 17 y 31 canales medidos con la cámara contra el equipo real.
- [x] Salida real por RY-AI2: con el puente local (probado con la luz) o con el Bluetooth del navegador (en la web; aún sin lograr que Chrome vea el dongle en este Mac).
- [ ] Enttec DMX USB Pro / Open DMX por USB.
- [ ] Etapa 3: visuales en la misma página.

## Catálogo de escenas
Cada escena es una combinación fija de movimiento, luz y estrobo, con los momentos en que puede entrar (groove, break, drop…). En **Luces → Escenario → Catálogo (en vivo)** la app elige al azar entre las del momento: las de más estrellas salen más y no repite la anterior. Cada escena dura una frase (32 golpes), cada 64 golpes hay un acento de 4, y al cambiar los motores viajan sin saltos. El estrobo automático nunca pasa de 16 golpes seguidos. Las estrellas y momentos se ajustan en la pestaña **Catálogo**. Pensado para la luz en trípode detrás del DJ, en 31CH y con los láseres apagados; falta probarlo con la luz montada.

## La luz, medida
- **31CH, canal 3:** solo en 0 obedecen las cabezas por separado; desde 1, las seis siguen al canal 3.
- **Cabezas:** Y1-Y3 son la columna derecha de atrás al frente; Y4-Y6 la izquierda del frente hacia atrás. El frente es el lado de la pantalla.
- **Canal de dimmer:** sin él no enciende nada, ni láseres ni dorada. No atenúa los láseres: su brillo lo da su propio canal.
- **Estrobo:** afecta a todo, incluidos dorada y láseres.
- **Velocidad XY:** frena el giro y la inclinación, no los efectos de movimiento. En 255 casi no se mueve.
- **Macro:** 52-204 show automático del equipo; 205-255 con su micrófono. La app no lo usa.
- **Giro:** al subir el valor gira en sentido antihorario visto desde arriba.

## Límites conocidos
- Los efectos de aros del emulador reproducen unos 4 segundos reales de cada uno, en bucle; los más largos no se ven completos.
- Los efectos de movimiento son un ajuste a lo medido (ritmo, orden entre cabezas y recorrido), no cuadro por cuadro.
- El estrobo sobre 200 es una estimación: la cámara no alcanza a contar los destellos.
- No adivina el futuro: un drop se reconoce cuando vuelve el bombo.
- En una mezcla, un tema nuevo solo se detecta por silencio o cambio de tempo; para lo demás está el botón.

## Desarrollo
Sin dependencias ni compilación.

    npm start     # http://127.0.0.1:8770  (o doble clic en "Abrir SenseLights.command")
    npm test      # pruebas del análisis y el motor (Node 20+)

`tools/probar-masters.mjs` mide tempo y secciones sobre archivos de audio (usa ffmpeg).
