// El "iluminador": escucha cuadros de análisis y entrega los 17 canales. Tus controles van encima;
// el automático sigue corriendo por debajo.
import { BeatTracker } from './tempo.js';
import { SectionTracker } from './sections.js';
import { PALETTES, STYLES, stylesForBpm } from './looks.js';
import { MODES, yEffectOf } from '../fixture/piratesix.js';
import { HEADS, headAngle } from '../fixture/movimientos.js';
import { stageMove } from './escenario.js';
import { Director, renderScene } from './catalogo.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const byte = (v) => Math.round(clamp(v, 0, 255));
const flat = () => [0, 0, 0, 0, 0, 0];
const frac = (v) => v - Math.floor(v);
const STROBE_MAX = 16; // golpes de estrobo automático antes de descansar

export const DEFAULT_LIVE = {
  style: 'auto', palette: 'auto', master: 1, moveSpeed: 1, strobeSpeed: 200,
  lead: 0.04, panHome: 128, mode: 17, stage: '', stageFlip: false, blackout: false, freeze: false, strobeHold: false,
};

export class Engine {
  constructor(live = {}, { seed = Date.now(), fps = 48000 / 512 } = {}) {
    this.live = { ...DEFAULT_LIVE, ...live };
    this.seed = (seed % 2147483646) + 1;
    this.tracker = new BeatTracker(fps);
    this.sections = new SectionTracker();
    this.intent = this.rest();            // lo que decidió el automático, sin depender del modo DMX
    this.setMode(this.live.mode);
    this.scene = null;                    // escena guardada que se está sosteniendo
    this.manual = {};                     // canales que moviste a mano: { índice: valor }
    this.recent = {};
    this.style = 'algo';
    this.palette = 'hipnotico';
    this.phrases = 0; this.panPhase = 0; this.lastPos = 0; this.t = 0; this.flashUntil = 0; this.level = 0; this.chosen = false;
    this.history = [];                    // [t, sección, energía] para la línea de tiempo
    this.look = null;
    this.catalog = {};                    // momentos y estrellas de cada escena
    this.director = new Director(() => this.rnd());
    this.playing = null;                  // escena del catálogo que está puesta
    this.glide = null; this.pose = null;  // transición suave entre escenas
    this.strobeLeft = STROBE_MAX; this.strobeAt = 0; this.strobeRest = false;
    this.newLook();
  }

  /** Luz en reposo: apagada, centrada. */
  rest() {
    return { pan: this.live?.panHome ?? 128, speed: 0, tilt: 128, heads: flat(), yfx: 0, dim: 0, strobe: 0, beam: null, strip: null, ball: null, stripFx: 0, stripSpeed: 0, laserR: 0, laserG: 0, gold: 0 };
  }

  setMode(n) {
    this.mode = MODES[n] ?? MODES[17];
    this.live.mode = this.mode.id;
    const size = this.mode.names.length;
    this.channels = new Uint8Array(size);
    this.output = new Uint8Array(size);
    this.manual = {};
    this.scene = null;
  }

  rnd() { this.seed = (this.seed * 16807) % 2147483647; return (this.seed - 1) / 2147483646; }

  /** Elige al azar sin repetir lo último que se usó (memoria). */
  pick(list, key) {
    const used = (this.recent[key] ??= []);
    const free = list.filter((x) => !used.includes(x));
    const from = free.length ? free : list;
    const v = from[Math.floor(this.rnd() * from.length)];
    used.push(v);
    while (used.length > Math.max(0, Math.ceil(list.length / 2))) used.shift();
    return v;
  }

  get styleKey() { return this.live.style === 'auto' ? this.style : this.live.style; }
  get paletteKey() { return this.live.palette === 'auto' ? this.palette : this.live.palette; }

  /** Cada tema nuevo recibe su propia personalidad. */
  newTrack() {
    this.style = this.pick(stylesForBpm(this.tracker.bpm || 140), 'style');
    this.recent.pal ??= [];
    this.palette = this.pick(STYLES[this.styleKey].palettes, 'pal');
    this.newLook();
  }

  newLook() {
    const s = STYLES[this.styleKey];
    if (this.live.style === 'auto' && !s.palettes.includes(this.palette)) this.palette = this.pick(s.palettes, 'pal');
    this.look = {
      stripFx: this.pick(s.strip, 'strip'),
      yfx: this.pick(s.y, 'y'),
      move: s.move[Math.floor(this.rnd() * s.move.length)],
      period: s.period[Math.floor(this.rnd() * s.period.length)],
      amp: s.amp[Math.floor(this.rnd() * s.amp.length)],
      lasers: this.rnd() < s.lasers,
      green: this.rnd() < 0.25,
      offset: Math.floor(this.rnd() * 3),
    };
  }

  /** Al cambiar de fuente de audio se olvida todo lo escuchado. */
  resetAudio(fps = this.tracker.fps) {
    // el ritmo de análisis depende de la frecuencia del audio (44.100 o 48.000 Hz)
    if (fps !== this.tracker.fps) this.tracker = new BeatTracker(fps);
    this.tracker.reset(); this.sections.reset(); this.director.reset();
    Object.assign(this, { glide: null, pose: null, strobeLeft: STROBE_MAX, strobeAt: 0, strobeRest: false });
    Object.assign(this, { t: 0, lastPos: 0, flashUntil: 0, anchor: 0, chosen: false, history: [], features: null });
    this.intent = this.rest();
  }

  setStyle(key) { this.live.style = key; if (key !== 'auto') { this.palette = STYLES[key].palettes[0]; } this.newLook(); }

  tap(t = this.t) { return this.tracker.tap(t); }
  force(name) { this.handle(this.sections.force(name)); }
  flash() { this.flashUntil = this.t + 0.18; }

  handle(events) {
    for (const e of events) {
      if (e.type === 'drop' && this.director.manual?.key === 'corte') this.director.trigger(null);
      if (e.type === 'tema') this.newTrack();
      else if (e.type === 'drop' || e.type === 'break') {
        // después de un break largo, el drop estrena paleta
        if (e.type === 'drop' && this.sections.lastBreak >= 16 && this.live.palette === 'auto') this.palette = this.pick(STYLES[this.styleKey].palettes, 'pal');
        this.newLook();
        this.anchor = Math.round(this.tracker.position(this.t));
      }
      this.lastEvent = e;
    }
  }

  /** Un cuadro de análisis (~94 por segundo). Devuelve los canales. */
  feed(f) {
    this.t = f.t;
    const beats = this.tracker.push(f.t, f.fluxAll, f.fluxLow, this.live.lead);
    for (const b of beats) {
      this.sections.beat(b);
      this.beatAt = f.t;
      const n = b.index - (this.anchor ?? 0);
      const s = STYLES[this.styleKey];
      if (n > 0 && n % s.phrase === 0 && (this.sections.name === 'groove' || this.sections.name === 'peak')) {
        // cada 10 frases sin novedades, cambia de personalidad
        if (++this.phrases % 10 === 0) this.newTrack(); else this.newLook();
      }
    }
    this.handle(this.sections.frame(f, this.tracker.bpm));
    // en el primer tema, la personalidad se elige cuando ya se sabe el tempo
    if (!this.chosen && this.tracker.bpm && this.sections.ref) { this.chosen = true; this.newTrack(); }
    this.level += 0.1 * (clamp((f.db + 45) / 40) - this.level);
    this.features = f;
    if (!this.history.length || f.t - this.history.at(-1)[0] > 0.25) {
      this.history.push([f.t, this.sections.name, this.level]);
      if (this.history.length > 720) this.history.shift();
    }
    this.render(f.t);
    return this.channels;
  }

  render(t) {
    const S = this.sections, s = STYLES[this.styleKey], look = this.look;
    const pal = PALETTES[this.paletteKey];
    const bpm = this.tracker.bpm || 140;
    const pos = this.tracker.position(t + this.live.lead);
    const dPos = clamp(pos - this.lastPos, 0, 0.5);
    this.lastPos = pos;
    const phase = frac(pos);
    const inSec = S.beats + phase;
    const rel = Math.floor(pos) - (this.anchor ?? 0);
    const kick = Math.exp(-4.5 * phase);
    const colorAt = (i) => pal.colors[((i % pal.colors.length) + pal.colors.length) % pal.colors.length];
    const step = Math.floor(rel / s.colorEvery) + look.offset;

    let dim = 0, strobe = 0, beam = colorAt(step), strip = beam, ball = colorAt(step + 1), stripFx = look.stripFx, yfx = look.yfx;
    let period = look.period, amp = look.amp, move = look.move, laserR = 0, laserG = 0, gold = 0;

    switch (S.name) {
      case 'silencio':
        beam = strip = ball = null; stripFx = yfx = 0; move = 'quieto';
        break;
      case 'break': {
        // mientras más largo el break, más oscuro
        const depth = clamp(inSec / 24);
        dim = 0.55 - 0.45 * depth + 0.05 * Math.sin((pos * Math.PI) / 4);
        beam = strip = ball = pal.dark;
        stripFx = 95; yfx = 180; move = 'seno'; period = 32; amp = 64;
        break;
      }
      case 'subida': {
        const p = clamp(inSec / 16);
        const div = p < 0.45 ? 1 : p < 0.75 ? 2 : 4;
        const chop = frac(pos * div) < 0.55 ? 1 : 0.25;
        dim = (0.15 + 0.8 * p) * chop;
        if (p > 0.6 && frac(pos) < 0.5) beam = 'blanco';
        ball = beam; strip = beam; stripFx = 185; yfx = 80; move = 'seno'; period = p < 0.5 ? 8 : 4; amp = 85;
        if (p > 0.7 && inSec < 16 && s.lasers > 0) strobe = 135 + 95 * clamp((p - 0.7) / 0.3);
        break;
      }
      case 'drop': {
        const big = S.strength;
        if (inSec < 4) {
          dim = 1;
          strobe = big > 0.6 ? s.strobe : 0;
          beam = strip = ball = inSec < 1 ? 'blanco' : colorAt(look.offset);
          gold = inSec < 2 ? 255 * big : 0;
          stripFx = 255; yfx = 150; move = 'seno'; period = 8; amp = 128;
        } else {
          dim = 1 - s.pulse + s.pulse * kick;
          beam = strip = colorAt(Math.floor(rel / 4));
          ball = colorAt(Math.floor(rel / 4) + 1);
        }
        if (s.lasers > 0) laserR = 255;
        break;
      }
      case 'peak':
        dim = 1 - s.pulse + s.pulse * kick;
        beam = strip = colorAt(Math.floor(rel / 8) + look.offset);
        ball = colorAt(Math.floor(rel / 8) + look.offset + 1);
        if (look.lasers) laserR = 255;
        if (s.strobeAccent && rel > 0 && rel % 16 === 15) strobe = s.strobe;
        break;
      default: { // groove: nivel según los graves de este tema y pulso en cada beat
        const energy = S.ref ? clamp((this.features.bass - S.ref.bass + 9) / 12) : this.level;
        dim = (0.35 + 0.3 * energy) * (1 - s.pulse) + s.pulse * kick * (0.5 + 0.5 * energy) + 0.08;
        if (look.lasers) { laserR = 255; if (look.green) laserG = 255; }
      }
    }

    // movimiento amarrado a la grilla (la fase se acumula: cambiar de velocidad no da saltos)
    const speed = this.live.moveSpeed;
    this.panPhase += (dPos * speed) / period;
    const beatsPerSec = bpm / 60;
    // los motores no pueden más: el giro completo toma varios segundos
    // (medido: ~360°/s; dejando margen, unos 35 pasos de amplitud por segundo de ciclo)
    const maxAmp = 35 * (period / beatsPerSec / speed);
    amp = Math.min(amp, maxAmp);
    let pan = this.live.panHome;
    const ph = frac(this.panPhase);
    if (move === 'seno') pan += amp * Math.sin(ph * 2 * Math.PI);
    else if (move === 'martillo') pan += amp * (ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph);
    else if (move === 'paso') pan += amp * [-1, 0.4, -0.3, 1][Math.floor(frac(this.panPhase / 2) * 4)];

    // efecto 255 de los aros necesita velocidad 190 (calibrado)
    const stripSpeed = stripFx === 255 ? 190 : S.name === 'break' ? 120 : byte(150 + (bpm - 120) * 1.2);

    // cabezas (solo en 31 canales): el mismo patrón, pero un ciclo cada 8 golpes
    const pattern = yEffectOf(yfx)?.[2];
    const heads = HEADS.map((h) => headAngle(h, pattern, 0, pos / 8));

    this.intent = {
      pan: byte(pan), speed: 0, tilt: 128, heads, yfx, dim: byte(dim * 255), strobe: byte(strobe),
      beam, strip, ball, stripFx, stripSpeed, laserR, laserG, gold: byte(gold),
    };
    this.apply();
  }

  /** Con la luz en trípode detrás del DJ: manda el efecto o la escena elegida; los colores salen de la paleta del tema. */
  staged(i) {
    const L = this.live;
    this.playing = null;
    if (this.mode.id !== 31 || (!L.stage && !this.director.manual)) return i;
    const bpm = this.tracker.bpm || 140;
    const listening = this.features && this.t - this.features.t < 0.5;
    const u = listening && this.tracker.bpm ? this.tracker.position(this.t + L.lead) : (this.t * bpm) / 60;
    // a la altura de la cabeza los láseres dan en los ojos: en el escenario van apagados
    const base = { ...i, yfx: 0, speed: 0, tilt: 128, laserR: 0, laserG: 0 };
    const scene = this.director.update({ pos: u, listening, section: this.sections.name, beats: this.sections.beats, catalog: this.catalog, automatic: L.stage === 'catalogo' });
    if (scene) {
      this.playing = scene.key;
      const out = { ...base, ...renderScene(scene.key, scene.u, PALETTES[this.paletteKey], u, L.stageFlip) };
      return { ...out, ...this.transition(scene.key, out, u) };
    }
    const m = L.stage && stageMove(L.stage, u, L.stageFlip);
    if (!m) return L.stage ? base : i;
    const out = { ...base, pan: m.pan, heads: m.heads, ...this.transition(m.key, m, u) };
    if (listening) { out.dim = byte(i.dim * m.luz); return out; }
    // sin audio: vista previa con los colores de la paleta
    const colors = PALETTES[this.paletteKey].colors, at = colors[Math.floor(u / 8) % colors.length];
    return { ...out, dim: byte(255 * m.luz * (0.45 + 0.55 * Math.exp(-4 * frac(u)))), strobe: 0, gold: 0, beam: at, strip: at, ball: colors[(Math.floor(u / 8) + 1) % colors.length], stripFx: 0 };
  }

  /** Al cambiar de escena el cuerpo y las cabezas viajan desde donde estaban, sin saltos. */
  transition(key, to, u) {
    const prev = this.pose;
    if (prev && prev.key !== key) {
      const beats = clamp((Math.abs(to.pan - prev.pan) * 540) / 255 / 120, 1, 3);
      // la explosión del drop abre las cabezas de golpe
      this.glide = { pan: prev.pan, heads: prev.heads, start: u, beats, headBeats: key === 'explosion' ? 0 : 1 };
    }
    let { pan, heads } = to;
    const g = this.glide;
    if (g) {
      const ease = (beats) => (beats ? 0.5 - 0.5 * Math.cos(Math.PI * clamp((u - g.start) / beats)) : 1);
      const k = ease(g.beats), kh = ease(g.headBeats);
      pan = Math.round(g.pan + (pan - g.pan) * k);
      heads = heads.map((h, n) => g.heads[n] + (h - g.heads[n]) * kh);
      if (u - g.start >= g.beats || u < g.start) this.glide = null;
    }
    this.pose = { key, pan, heads };
    return { pan, heads };
  }

  /** El automático no puede dejar el estrobo pegado: 16 golpes seguidos como máximo y después descansa. */
  limitStrobe(i) {
    const beat = 60 / (this.tracker.bpm || 140);
    const dt = clamp(this.t - this.strobeAt, 0, 0.2) / beat;
    this.strobeAt = this.t;
    const on = i.strobe > 0 && !this.strobeRest;
    this.strobeLeft = clamp(this.strobeLeft + (on ? -dt : dt / 4), 0, STROBE_MAX);
    if (this.strobeLeft <= 0) this.strobeRest = true;
    else if (this.strobeLeft >= STROBE_MAX / 2) this.strobeRest = false;
    // el golpe del drop y lo que lanzas a mano siempre pasan
    if (this.strobeRest && i.strobe > 0 && this.sections.name !== 'drop' && !this.director.manual) return { ...i, strobe: 0 };
    return i;
  }

  /** Controles en vivo encima del automático. */
  apply() {
    const L = this.live, M = this.mode, C = M.ch, c = this.channels;
    if (!(L.freeze && !this.scene)) {
      if (this.scene) c.set(this.scene); else M.encode(this.limitStrobe(this.staged(this.intent)), c);
    }
    const o = this.output;
    o.set(c);
    for (const [i, v] of Object.entries(this.manual)) o[i] = v;
    const flash = this.t < this.flashUntil;
    if (L.strobeHold || flash) {
      o[C.dim] = 255;
      o[C.strobe] = L.strobeHold ? L.strobeSpeed : 0;
      if (!(L.strobeHold && M.hasColor(o, 'beam'))) M.setColor(o, 'beam', 'blanco');
      M.copyColor(o, 'beam', 'strip');
      M.copyColor(o, 'beam', 'ball');
      o[C.gold] = 255;
      o[C.stripFx] ||= 255;
    }
    for (const i of [C.dim, C.laserR, C.laserG, C.gold]) o[i] = byte(o[i] * L.master);
    if (L.blackout) {
      for (const i of [C.dim, C.strobe, C.stripFx, C.laserR, C.laserG, C.gold]) o[i] = 0;
      for (const part of ['beam', 'strip', 'ball']) M.clearColor(o, part);
    }
    o[C.macro] = 0; o[C.reset] = 0; // nunca se usan: el micrófono propio del equipo y el reset quedan fuera
  }

  /** Canales finales (con tus controles). Sirve también cuando no llega audio. */
  frame(t = this.t) {
    this.t = t;
    this.apply();
    return this.output;
  }
}
