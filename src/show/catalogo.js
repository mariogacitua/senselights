// Catálogo de escenas: cada una es una combinación fija de movimiento, luz y estrobo, con los momentos en que puede entrar.
// En vivo se elige al azar entre las del momento, como en las visuales: más estrellas salen más seguido y no se repite la anterior.
// El color no es de la escena: lo pone la paleta del tema que suena.
import { stageMove } from './escenario.js';
import { HEADS } from '../fixture/movimientos.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const frac = (v) => v - Math.floor(v);
const cerrado = () => ({ pan: 128, heads: HEADS.map(() => 0) });
const efecto = (key) => (u, flip) => stageMove(key, u, flip);
const golpe = (u) => Math.exp(-4.5 * frac(u));
// escena pareja: haces, aros y bola en el color del tema, con pulso suave en el bombo
const color = (base, pulso) => (u, c) => ({ dim: base + pulso * golpe(u), beam: c.a, strip: c.a, ball: c.b });

export const MOMENTS = {
  intro: 'Silencio / intro', groove: 'Groove', frase: 'Cambio de frase', break: 'Break', breakLargo: 'Break largo',
  subida: 'Subida', drop: 'Drop', dropSigue: 'Drop, después', peak: 'Peak',
};
// si un momento queda sin escenas, se usa el más parecido
const RESPALDO = { intro: 'break', frase: 'groove', breakLargo: 'break', subida: 'break', drop: 'peak', dropSigue: 'groove', peak: 'groove', break: 'groove' };
const ROTAN = new Set(['intro', 'groove', 'peak', 'dropSigue']);
const SEGUIDOS = new Set(['dropSigue', 'groove', 'peak']);

export const SCENES = {
  brasa: { name: 'Brasa', desc: 'Sin haces, solo aros tenues', moments: ['intro'], move: cerrado, light: (u, c) => ({ dim: 0.22 + 0.06 * Math.sin((u * Math.PI) / 8), beam: null, strip: c.dark, ball: null }) },
  cortina: { name: 'Cortina', desc: 'Paralelas subiendo y bajando lento', moments: ['groove'], move: efecto('barrido'), light: color(0.55, 0.2) },
  marea: { name: 'Marea', desc: 'Ola fila por fila', moments: ['groove'], move: efecto('ola'), light: color(0.6, 0.3) },
  latido: { name: 'Latido', desc: 'Se abren con cada bombo', moments: ['groove', 'peak'], move: efecto('latido'), light: color(0.3, 0.7) },
  reloj: { name: 'Reloj', desc: 'Una manecilla, un paso por golpe', moments: ['groove'], move: efecto('reloj'), light: color(0.3, 0.7) },
  estrella: { name: 'Estrella', desc: 'Diagonal abierta en blanco, 4 golpes', moments: ['frase'], move: efecto('estrella'), light: (u, c) => ({ dim: 1, beam: 'blanco', strip: c.a, ball: 'blanco' }) },
  corona: { name: 'Corona', desc: 'Halo sobre tu cabeza', moments: ['break'], move: efecto('corona'), light: (u, c) => ({ dim: 0.45, beam: c.dark, strip: c.dark, ball: c.dark, stripFx: 95 }) },
  eclipse: { name: 'Eclipse', desc: 'Se apaga hasta casi negro', moments: ['breakLargo'], move: efecto('corona'), light: (u, c) => ({ dim: 0.04 + 0.3 * (1 - clamp(u / 24)), beam: c.dark, strip: c.dark, ball: null }) },
  amanecer: {
    name: 'Amanecer', desc: 'Suben, estrobo 8 golpes y queda casi a oscuras esperando el drop', moments: ['subida'],
    move: (u, flip) => { const a = (-15 + 53 * clamp(u / 16)) * (flip ? -1 : 1); return { pan: 128, heads: HEADS.map(() => a) }; },
    // pasados los 16 golpes, si el drop no llegó, se apaga: así la explosión tiene contra qué contrastar
    light: (u, c) => (u < 16
      ? { dim: 0.12 + 0.88 * clamp(u / 16), beam: c.a, strip: c.a, ball: c.a, stripFx: 185, strobe: u >= 8 ? 135 + 95 * clamp((u - 8) / 8) : 0 }
      : { dim: 0.06, beam: c.dark, strip: c.dark, ball: null }),
  },
  corte: { name: 'Corte', desc: 'Negro total, para justo antes del drop', manual: true, beats: 8, moments: [], move: cerrado, light: () => ({ dim: 0, beam: null, strip: null, ball: null }) },
  explosion: {
    name: 'Explosión', desc: 'Apertura de golpe, blanco, dorado y estrobo', moments: ['drop'],
    move: (u, flip) => { const a = 52 * clamp(u * 2) * (flip ? -1 : 1); return { pan: 128, heads: HEADS.map((h) => -h.row * a) }; },
    light: (u, c) => ({ dim: 1, beam: u < 1 ? 'blanco' : c.a, strip: u < 1 ? 'blanco' : c.a, ball: 'blanco', stripFx: 255, stripSpeed: 190, strobe: u < 4 ? 230 : 0, gold: u < 2 ? 255 : 0 }),
  },
  rueda: { name: 'Rueda', desc: 'Abiertas girando detrás de ti', moments: ['dropSigue'], move: efecto('giro'), light: color(0.6, 0.4) },
  torbellino: { name: 'Torbellino', desc: 'Giro con ola y golpes de estrobo', moments: ['peak'], move: efecto('torbellino'), light: (u, c) => ({ ...color(0.6, 0.4)(u, c), strobe: u % 16 >= 15 ? 220 : 0 }) },
  tijera: { name: 'Tijera', desc: 'Un lado sube y el otro baja', moments: ['groove', 'peak'], move: efecto('tijera'), light: color(0.55, 0.35) },
  aperturaH: { name: 'Apertura horizontal', desc: 'La misma apertura, hacia los lados', moments: ['groove', 'dropSigue'], move: efecto('aperturaH'), light: color(0.55, 0.35) },
  mareaH: { name: 'Marea horizontal', desc: 'La ola de lado a lado', moments: ['groove'], move: efecto('olaH'), light: color(0.6, 0.3) },
  // de reserva: no entra sola hasta que le asignes un momento
  apertura: { name: 'Apertura', desc: 'Salen del centro y se abren lento', moments: [], move: efecto('apertura'), light: color(0.55, 0.35) },
};

/** Ajustes del DJ sobre una escena: momentos y estrellas (si no ha tocado nada, los de fábrica). */
export const sceneSettings = (catalog, key) => ({ stars: catalog?.[key]?.stars ?? 3, moments: SCENES[key].manual ? [] : catalog?.[key]?.moments ?? SCENES[key].moments });

export function scenesFor(moment, catalog) {
  const seen = new Set();
  for (let m = moment; m && !seen.has(m); m = RESPALDO[m]) {
    seen.add(m);
    const list = Object.keys(SCENES).filter((k) => sceneSettings(catalog, k).moments.includes(m));
    if (list.length) return list;
  }
  return [];
}

function momentOf(section, beats) {
  if (section === 'silencio') return 'intro';
  if (section === 'break') return beats < 16 ? 'break' : 'breakLargo';
  if (section === 'subida') return 'subida';
  if (section === 'drop') return beats < 8 ? 'drop' : 'dropSigue';
  return beats >= 64 && beats % 64 < 4 ? 'frase' : section; // groove o peak, con un acento cada 64 golpes
}

export class Director {
  constructor(rnd = Math.random) { this.rnd = rnd; this.manual = null; this.reset(); }

  reset() { this.auto = null; this.last = null; this.accent = null; }

  /** Escena puesta a mano: entra al tiro. `beats` = cuánto dura (Infinity = hasta soltarla). */
  trigger(key, beats = SCENES[key]?.beats ?? 16) { this.manual = key ? { key, beats, start: null } : null; }

  pick(list, catalog) {
    const from = list.length > 1 ? list.filter((k) => k !== this.last) : list;
    const weights = from.map((k) => sceneSettings(catalog, k).stars ** 2);
    let r = this.rnd() * weights.reduce((a, b) => a + b, 0);
    return from.find((_, i) => (r -= weights[i]) <= 0) ?? from.at(-1);
  }

  /** Qué escena va en este instante: { key, u } con `u` = golpes desde que entró; null si no hay ninguna. */
  update({ pos, listening, section, beats, catalog, automatic }) {
    const m = this.manual;
    if (m) {
      if (m.start === null || pos < m.start) m.start = pos;
      // al probarla sin límite se repite cada 32 golpes, para ver de nuevo su comienzo
      if (pos - m.start < m.beats) return { key: m.key, u: m.beats === Infinity ? (pos - m.start) % 32 : pos - m.start };
      this.manual = null;
      this.auto = null;
    }
    if (!automatic) return null;
    let moment = listening ? momentOf(section, beats) : 'groove';
    // el acento de frase va encima de la escena que está puesta, sin reemplazarla
    const acento = moment === 'frase' && this.auto && scenesFor('frase', catalog);
    if (moment === 'frase') moment = section;
    const a = this.auto;
    if (a && pos < a.start) a.start = pos;
    const age = a ? pos - a.start : 0;
    // entre drop, peak y groove no se corta una escena recién puesta
    const seguir = a && SEGUIDOS.has(a.moment) && SEGUIDOS.has(moment) && age < 32;
    // cada escena dura una frase: 32 golpes, o menos si justo ahí empieza otra frase de la sección
    const vencida = ROTAN.has(moment) && (age >= 32 || (age >= 16 && beats > 0 && beats % 32 === 0));
    const cambia = !a || (a.moment !== moment && !seguir) || vencida || !sceneSettings(catalog, a.key).moments.length;
    if (cambia) {
      const list = scenesFor(moment, catalog);
      if (!list.length) { this.auto = null; return null; }
      const key = this.pick(list, catalog);
      this.last = key;
      this.auto = { key, moment, start: pos };
    }
    if (acento?.length) {
      if (!this.accent || pos - this.accent.start >= 4 || pos < this.accent.start) this.accent = { key: this.pick(acento, catalog), start: pos };
      return { key: this.accent.key, u: pos - this.accent.start };
    }
    return { key: this.auto.key, u: pos - this.auto.start };
  }
}

/** La luz de una escena en el golpe `u`, con los colores de la paleta. */
export function renderScene(key, u, palette, pos, flip = false) {
  const s = SCENES[key], k = Math.floor(pos / 16), n = palette.colors.length;
  const c = { a: palette.colors[((k % n) + n) % n], b: palette.colors[(((k + 1) % n) + n) % n], dark: palette.dark };
  const move = s.move(u, flip), light = s.light(u, c);
  return { pan: move.pan, heads: move.heads, stripFx: 0, stripSpeed: 170, strobe: 0, gold: 0, ...light, dim: Math.round(255 * clamp(light.dim)), strobe: Math.round(light.strobe ?? 0) };
}
