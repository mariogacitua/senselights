// Tu luz: Six-headed Pirate Ship, dirección A001. Tiene dos modos DMX (menú de la luz: Chnd → 17CH / 31CH).
// Los dos modos están medidos contra el equipo real, con la cámara.
import { HEADS } from './movimientos.js';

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

// Canal 4: [desde, hasta, patrón, descripción]. Los 12 efectos, medidos con la cámara.
export const Y_EFFECTS = [
  [15, 24, 'vuelta', 'Ola que recorre las 6 cabezas'],
  [25, 44, 'ola', 'Ola de atrás hacia adelante'],
  [45, 54, 'juntas', 'Todas sincronizadas'],
  [55, 74, 'domino', 'Dominó rápido'],
  [75, 84, 'opuestas', 'Columnas en sentidos opuestos'],
  [85, 104, 'abanico-cruzado', 'Abanico, columnas opuestas'],
  [105, 114, 'beso', 'Beso (fila del medio al revés)'],
  [115, 134, 'abanico', 'Abanico que abre y cierra'],
  [135, 144, 'cadena', 'Cadena, una tras otra'],
  [145, 164, 'recorrido', 'Recorrido lento, todas juntas'],
  [165, 174, 'opuestas-lento', 'Columnas opuestas, lento'],
  [175, 255, 'beso-lento', 'Beso, lento'],
];
// Canal 9: 30 efectos (el patrón de cada uno está en patrones-aros.js). Aquí van tus nombres.
export const STRIP_EFFECTS = [
  [10, 'gusano', 'Gusano en círculo'], [20, 'vaiven', 'Gusano que va y vuelve'], [30, 'vaiven2', 'Dos gusanos que van y vuelven'],
  [40, 'persigue', 'Dos gusanos que se persiguen'], [50, 'una', 'Un aro a la vez'], [55, 'pares', 'Por pares'],
  [65, 'fifo', 'Se prenden y apagan en orden'], [70, 'carga', 'Carga progresiva'], [80, 'anillo', 'Anillo que se expande'],
  [95, 'respira', 'Respiración'], [105, 'hard', 'El de Hard Techno'], [135, 'hipno', 'Hipnótico (tu favorito)'],
  [145, 'propios', 'Colores propios'], [175, 'base', 'Va cambiando de color'], [185, 'pulsos', 'Pulsos rojos y celestes'],
  [230, 'resp-color', 'Respiración de color'], [255, 'azar', 'Aleatorio'],
];
export const yEffectOf = (v) => Y_EFFECTS.find((e) => v >= e[0] && v <= e[1]) ?? null;
/** Número de efecto de aros, de 0 a 29. */
export const stripIndex = (v) => (v < 5 ? null : Math.min(29, Math.floor(((v - 5) * 30) / 251)));
export const stripEffectOf = (v) => (v < 5 ? null : STRIP_EFFECTS.find((e) => stripIndex(e[0]) === stripIndex(v)) ?? null);

// mezcla para el modo de 31 canales (rojo, verde, azul, blanco)
export const RGBW = {
  rojo: [255, 0, 0, 0], verde: [0, 255, 0, 0], azul: [0, 0, 255, 0], amarillo: [255, 170, 0, 0], magenta: [255, 0, 255, 0],
  celeste: [0, 255, 255, 0], blanco: [0, 0, 0, 255], rosa: [255, 30, 90, 60], aqua: [0, 255, 140, 0], morado: [130, 0, 255, 0], full: [255, 255, 255, 255],
};

const pctOf = (v) => `${Math.round((v / 255) * 100)} %`;
const onOff = (v) => (v ? pctOf(v) : 'apagado');
const strobeText = (v) => (v < 5 ? 'apagado' : `velocidad ${pctOf(v)}`);
const stripText = (v) => (v < 5 ? 'sin efecto' : stripEffectOf(v)?.[2] ?? `efecto ${stripIndex(v) + 1} de 30`);
const macroText = (v) => (v < 52 ? 'no usado' : v < 205 ? 'auto del equipo' : 'micrófono del equipo');
const degByte = (deg) => Math.max(0, Math.min(255, Math.round(((deg + 90) / 180) * 255)));
const byteDeg = (v) => (v / 255) * 180 - 90;

// Canal (Y1…Y6, contando desde 0) de cada cabeza, en el orden de HEADS: izquierda de atrás al frente y derecha igual.
// Medido: Y1-Y3 = derecha de atrás al frente; Y4-Y6 = izquierda del frente hacia atrás.
export const HEAD_CHANNEL = [5, 4, 3, 0, 1, 2];

/** Lo que las dos versiones comparten al leer: posición, intensidades y efectos. */
function common(o, c) {
  return {
    pan: o[c.pan], speed: o[c.speed], dim: o[c.dim], strobe: o[c.strobe], stripFx: o[c.stripFx], stripSpeed: o[c.stripSpeed],
    laserR: o[c.laserR], laserG: o[c.laserG], gold: o[c.gold], base: byteDeg(o[c.tilt]), effect: yEffectOf(o[c.yfx])?.[2] ?? null,
  };
}

const CH17 = { pan: 0, speed: 1, tilt: 2, yfx: 3, dim: 4, strobe: 5, beam: 6, strip: 7, stripFx: 8, stripBg: 9, stripSpeed: 10, ball: 11, laserR: 12, laserG: 13, gold: 14, macro: 15, reset: 16 };

const MODE17 = {
  id: 17,
  ch: CH17,
  names: [
    'Giro horizontal', 'Velocidad XY', 'Inclinación', 'Efecto de movimiento', 'Dimmer general', 'Estrobo',
    'Color de los focos', 'Color de los aros', 'Efecto de aros', 'Color de fondo aros', 'Velocidad de aros',
    'Color bola mágica', 'Láser rojo', 'Láser verde', 'Luz dorada', 'Macro (auto / micrófono)', 'Reset',
  ],
  encode(i, o = new Uint8Array(17)) {
    o.fill(0);
    for (const k of ['pan', 'speed', 'tilt', 'yfx', 'dim', 'strobe', 'stripFx', 'stripSpeed', 'laserR', 'laserG', 'gold']) o[CH17[k]] = i[k];
    for (const part of ['beam', 'strip', 'ball']) if (i[part]) o[CH17[part]] = colorValue(i[part]);
    return o;
  },
  hasColor: (o, part) => !!o[CH17[part]],
  setColor(o, part, key) { o[CH17[part]] = colorValue(key); },
  copyColor(o, from, to) { o[CH17[to]] = o[CH17[from]]; },
  clearColor(o, part) { o[CH17[part]] = 0; },
  decode(o) {
    const c = (v) => colorOf(v)?.[4] ?? null;
    return { ...common(o, CH17), heads: null, beam: c(o[CH17.beam]), strip: c(o[CH17.strip]), stripBg: c(o[CH17.stripBg]), ball: c(o[CH17.ball]), ballMix: colorOf(o[CH17.ball])?.[2] === 'full' };
  },
  describe(i, v) {
    switch (i) {
      case CH17.pan: return `${Math.round((v / 255) * 540)}°`;
      case CH17.speed: return v === 0 ? 'rápida' : `más lenta ${pctOf(v)}`;
      case CH17.tilt: return `${Math.round((v / 255) * 180)}°`;
      case CH17.yfx: return yEffectOf(v)?.[3] ?? 'sin efecto';
      case CH17.strobe: return strobeText(v);
      case CH17.beam: case CH17.strip: case CH17.ball: case CH17.stripBg: return colorOf(v)?.[3] ?? 'apagado';
      case CH17.stripFx: return stripText(v);
      case CH17.macro: return macroText(v);
      case CH17.reset: return v > 200 ? 'RESET' : 'no usado';
      default: return onOff(v);
    }
  },
};

// head, beam, strip y ball son el primer canal de un grupo
const CH31 = { pan: 0, speed: 1, tilt: 2, head: 3, yfx: 9, dim: 10, strobe: 11, beam: 12, strip: 16, stripFx: 19, stripBg: 20, stripSpeed: 21, ball: 22, laserR: 26, laserG: 27, gold: 28, macro: 29, reset: 30 };
const SIZE = { beam: 4, strip: 3, ball: 4 };
/** Los canales RGB(W) de una parte, como color de pantalla. */
const mix = (o, part) => {
  const at = CH31[part], w = SIZE[part] === 4 ? o[at + 3] : 0;
  const rgb = [0, 1, 2].map((j) => Math.min(255, o[at + j] + w));
  return rgb.some(Boolean) ? rgb : null;
};

const MODE31 = {
  id: 31,
  ch: CH31,
  names: [
    'Giro horizontal', 'Velocidad XY', 'Todas juntas (0 = cada una)', 'Y1 · derecha atrás', 'Y2 · derecha medio', 'Y3 · derecha frente', 'Y4 · izquierda frente', 'Y5 · izquierda medio', 'Y6 · izquierda atrás',
    'Efecto de movimiento', 'Dimmer general', 'Estrobo', 'Focos rojo', 'Focos verde', 'Focos azul', 'Focos blanco',
    'Aros rojo', 'Aros verde', 'Aros azul', 'Efecto de aros', 'Color de fondo aros', 'Velocidad de aros',
    'Bola rojo', 'Bola verde', 'Bola azul', 'Bola blanco', 'Láser rojo', 'Láser verde', 'Luz dorada', 'Macro (auto / micrófono)', 'Reset',
  ],
  encode(i, o = new Uint8Array(31)) {
    o.fill(0);
    for (const k of ['pan', 'speed', 'dim', 'strobe', 'stripFx', 'stripSpeed', 'laserR', 'laserG', 'gold']) o[CH31[k]] = i[k];
    // el canal 3 queda en 0: con cualquier otro valor la luz ignora Y1…Y6. La inclinación general se suma a cada cabeza.
    const lean = byteDeg(i.tilt) - byteDeg(128);
    for (const h of HEADS) o[CH31.head + HEAD_CHANNEL[h.i]] = degByte(i.heads[h.i] + lean);
    for (const part of ['beam', 'strip', 'ball']) if (i[part]) this.setColor(o, part, i[part]);
    return o;
  },
  hasColor: (o, part) => !!mix(o, part),
  setColor(o, part, key) {
    const v = RGBW[key] ?? [0, 0, 0, 0];
    // los aros no tienen blanco: se arma con los tres colores
    for (let j = 0; j < SIZE[part]; j++) o[CH31[part] + j] = SIZE[part] === 3 ? Math.min(255, v[j] + v[3]) : v[j];
  },
  copyColor(o, from, to) {
    if (SIZE[from] === SIZE[to]) o.copyWithin(CH31[to], CH31[from], CH31[from] + SIZE[from]);
    else { const rgb = mix(o, from) ?? [0, 0, 0]; for (let j = 0; j < SIZE[to]; j++) o[CH31[to] + j] = rgb[j] ?? 0; }
  },
  clearColor(o, part) { o.fill(0, CH31[part], CH31[part] + SIZE[part]); },
  decode(o) {
    const s = common(o, CH31);
    const own = !s.effect && !o[CH31.tilt];
    return { ...s, heads: own ? HEADS.map((h) => byteDeg(o[CH31.head + HEAD_CHANNEL[h.i]])) : null, beam: mix(o, 'beam'), strip: mix(o, 'strip'), stripBg: colorOf(o[CH31.stripBg])?.[4] ?? null, ball: mix(o, 'ball'), ballMix: false };
  },
  describe(i, v) {
    if (i === CH31.pan) return `${Math.round((v / 255) * 540)}°`;
    if (i === CH31.speed) return v === 0 ? 'rápida' : `más lenta ${pctOf(v)}`;
    if (i === CH31.tilt && !v) return 'cada cabeza aparte';
    if (i === CH31.tilt || (i >= CH31.head && i < CH31.head + 6)) return `${Math.round((v / 255) * 180)}°`;
    if (i === CH31.yfx) return yEffectOf(v)?.[3] ?? 'sin efecto';
    if (i === CH31.strobe) return strobeText(v);
    if (i === CH31.stripFx) return stripText(v);
    if (i === CH31.stripBg) return colorOf(v)?.[3] ?? 'apagado';
    if (i === CH31.macro) return macroText(v);
    if (i === CH31.reset) return v > 200 ? 'RESET' : 'no usado';
    return onOff(v);
  },
};

export const MODES = { 17: MODE17, 31: MODE31 };
export const CH = CH17;
