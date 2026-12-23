// Tu luz: Six-headed Pirate Ship, dirección A001. Tiene dos modos DMX (menú de la luz: Chnd → 17CH / 31CH).
// 17CH: valores calibrados contra el equipo real (dmx-lights). 31CH: según el manual, falta calibrar.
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

// mezcla para el modo de 31 canales (rojo, verde, azul, blanco)
export const RGBW = {
  rojo: [255, 0, 0, 0], verde: [0, 255, 0, 0], azul: [0, 0, 255, 0], amarillo: [255, 170, 0, 0], magenta: [255, 0, 255, 0],
  celeste: [0, 255, 255, 0], blanco: [0, 0, 0, 255], rosa: [255, 30, 90, 60], aqua: [0, 255, 140, 0], morado: [130, 0, 255, 0], full: [255, 255, 255, 255],
};

const pctOf = (v) => `${Math.round((v / 255) * 100)} %`;
const onOff = (v) => (v ? pctOf(v) : 'apagado');
const strobeText = (v) => (v < 5 ? 'apagado' : `velocidad ${pctOf(v)}`);
const stripText = (v) => { const e = stripEffectOf(v); return e ? `${e[2]}${e[0] === v ? '' : ' (aprox.)'}` : 'sin efecto'; };
const macroText = (v) => (v < 52 ? 'no usado' : v < 205 ? 'auto del equipo' : 'micrófono del equipo');
const degByte = (deg) => Math.max(0, Math.min(255, Math.round(((deg + 90) / 180) * 255)));
const byteDeg = (v) => (v / 255) * 180 - 90;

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
    'Color de los focos', 'Color de las tiras', 'Efecto de tiras', 'Color de fondo tiras', 'Velocidad de tiras',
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
    'Giro horizontal', 'Velocidad XY', 'Inclinación general', 'Cabeza Y1', 'Cabeza Y2', 'Cabeza Y3', 'Cabeza Y4', 'Cabeza Y5', 'Cabeza Y6',
    'Efecto de movimiento', 'Dimmer general', 'Estrobo', 'Focos rojo', 'Focos verde', 'Focos azul', 'Focos blanco',
    'Tiras rojo', 'Tiras verde', 'Tiras azul', 'Efecto de tiras', 'Color de fondo tiras', 'Velocidad de tiras',
    'Bola rojo', 'Bola verde', 'Bola azul', 'Bola blanco', 'Láser rojo', 'Láser verde', 'Luz dorada', 'Macro (auto / micrófono)', 'Reset',
  ],
  encode(i, o = new Uint8Array(31)) {
    o.fill(0);
    for (const k of ['pan', 'speed', 'tilt', 'dim', 'strobe', 'stripFx', 'stripSpeed', 'laserR', 'laserG', 'gold']) o[CH31[k]] = i[k];
    for (const h of HEADS) o[CH31.head + h.i] = degByte(i.heads[h.i]);
    for (const part of ['beam', 'strip', 'ball']) if (i[part]) this.setColor(o, part, i[part]);
    return o;
  },
  hasColor: (o, part) => !!mix(o, part),
  setColor(o, part, key) {
    const v = RGBW[key] ?? [0, 0, 0, 0];
    // las tiras no tienen blanco: se arma con los tres colores
    for (let j = 0; j < SIZE[part]; j++) o[CH31[part] + j] = SIZE[part] === 3 ? Math.min(255, v[j] + v[3]) : v[j];
  },
  copyColor(o, from, to) {
    if (SIZE[from] === SIZE[to]) o.copyWithin(CH31[to], CH31[from], CH31[from] + SIZE[from]);
    else { const rgb = mix(o, from) ?? [0, 0, 0]; for (let j = 0; j < SIZE[to]; j++) o[CH31[to] + j] = rgb[j] ?? 0; }
  },
  clearColor(o, part) { o.fill(0, CH31[part], CH31[part] + SIZE[part]); },
  decode(o) {
    const s = common(o, CH31);
    return { ...s, heads: s.effect ? null : HEADS.map((h) => byteDeg(o[CH31.head + h.i])), beam: mix(o, 'beam'), strip: mix(o, 'strip'), stripBg: colorOf(o[CH31.stripBg])?.[4] ?? null, ball: mix(o, 'ball'), ballMix: false };
  },
  describe(i, v) {
    if (i === CH31.pan) return `${Math.round((v / 255) * 540)}°`;
    if (i === CH31.speed) return v === 0 ? 'rápida' : `más lenta ${pctOf(v)}`;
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
