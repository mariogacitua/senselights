// Tu luz: Six-headed Pirate Ship en modo de 17 canales, dirección A001.
// Los rangos "calibrados" son los que confirmaste con el equipo real (dmx-lights); ahí mandan sobre el manual.
export const CHANNELS = [
  'Giro horizontal', 'Velocidad XY', 'Inclinación', 'Efecto de movimiento', 'Dimmer general', 'Estrobo',
  'Color de los focos', 'Color de las tiras', 'Efecto de tiras', 'Color de fondo tiras', 'Velocidad de tiras',
  'Color bola mágica', 'Láser rojo', 'Láser verde', 'Luz dorada', 'Macro (auto / micrófono)', 'Reset',
];
export const CH = {
  pan: 0, speed: 1, tilt: 2, yfx: 3, dim: 4, strobe: 5, beam: 6, strip: 7, stripFx: 8, stripBg: 9,
  stripSpeed: 10, ball: 11, laserR: 12, laserG: 13, gold: 14, macro: 15, reset: 16,
};

// [desde, hasta, clave, nombre, [r,g,b], valor a enviar]
export const COLORS = [
  [5, 19, 'rojo', 'Rojo', [255, 30, 30], 10],
  [20, 34, 'verde', 'Verde', [30, 255, 60], 25],
  [35, 49, 'azul', 'Azul', [40, 80, 255], 40],
  [50, 64, 'amarillo', 'Amarillo', [255, 210, 30], 55],
  [65, 79, 'magenta', 'Magenta', [255, 30, 220], 70],
  [80, 94, 'celeste', 'Celeste', [30, 220, 255], 85],
  [95, 109, 'blanco', 'Blanco', [255, 255, 255], 100],
  [110, 124, 'rosa', 'Rosa', [255, 110, 170], 115],
  [125, 139, 'aqua', 'Verde agua', [40, 255, 185], 130],
  [140, 164, 'morado', 'Morado', [140, 40, 255], 145],
  [165, 255, 'full', 'Blanco fijo', [255, 255, 255], 200],
];
export const colorOf = (v) => COLORS.find((c) => v >= c[0] && v <= c[1]) ?? null;
export const colorValue = (key) => COLORS.find((c) => c[2] === key)?.[5] ?? 0;

// Canal 4: [desde, hasta, patrón, descripción]. Valores calibrados contra la luz.
export const Y_EFFECTS = [
  [15, 40, 'libre', 'Cada cabeza por su lado'],
  [41, 55, 'juntas', 'Todas sincronizadas'],
  [56, 75, 'domino', 'Dominó'],
  [76, 95, 'opuestas', 'Filas en sentidos opuestos'],
  [96, 125, 'beso', 'Beso (hacia el centro)'],
  [126, 145, 'cadena', 'Cadena, una tras otra'],
  [146, 160, 'recorrido', 'Recorrido completo juntas'],
  [161, 175, 'opuestas-lento', 'Filas opuestas, lento'],
  [176, 255, 'beso-lento', 'Beso, lento'],
];
// Canal 9: valores calibrados. `aprox` = lo que dibuja el emulador es una interpretación de tu descripción.
export const STRIP_EFFECTS = [
  [10, 'gusano', 'Gusano en círculo'], [20, 'vaiven', 'Gusano que va y vuelve'], [30, 'vaiven2', 'Dos gusanos que van y vuelven'],
  [40, 'persigue', 'Dos gusanos que se persiguen'], [50, 'una', 'Una tira a la vez'], [55, 'pares', 'Por pares'],
  [65, 'fifo', 'Se prenden y apagan en orden'], [70, 'carga', 'Carga progresiva'], [80, 'anillo', 'Anillo que se expande'],
  [95, 'respira', 'Respiración'], [105, 'hard', 'El de Hard Techno'], [135, 'hipno', 'Hipnótico (tu favorito)'],
  [145, 'propios', 'Colores propios'], [175, 'base', 'Va cambiando de color'], [185, 'pulsos', 'Pulsos rojos y celestes'],
  [230, 'resp-color', 'Respiración de color'], [255, 'azar', 'Aleatorio'],
];
export const yEffectOf = (v) => Y_EFFECTS.find((e) => v >= e[0] && v <= e[1]) ?? null;
export const stripEffectOf = (v) => (v < 5 ? null : STRIP_EFFECTS.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a)));

const pctOf = (v) => `${Math.round((v / 255) * 100)} %`;
/** Qué significa el valor `v` en el canal `i` (0 = canal 1). */
export function describe(i, v) {
  switch (i) {
    case CH.pan: return `${Math.round((v / 255) * 540)}°`;
    case CH.speed: return v === 0 ? 'rápida' : `más lenta ${pctOf(v)}`;
    case CH.tilt: return `${Math.round((v / 255) * 180)}°`;
    case CH.yfx: return yEffectOf(v)?.[3] ?? 'sin efecto';
    case CH.strobe: return v < 5 ? 'apagado' : `velocidad ${pctOf(v)}`;
    case CH.beam: case CH.strip: case CH.ball: case CH.stripBg: return colorOf(v)?.[3] ?? 'apagado';
    case CH.stripFx: { const e = stripEffectOf(v); return e ? `${e[2]}${e[0] === v ? '' : ' (aprox.)'}` : 'sin efecto'; }
    case CH.macro: return v < 52 ? 'no usado' : v < 205 ? 'auto del equipo' : 'micrófono del equipo';
    case CH.reset: return v > 200 ? 'RESET' : 'no usado';
    default: return v ? pctOf(v) : 'apagado';
  }
}
