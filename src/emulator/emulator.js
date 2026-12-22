// Dibujo de la luz a partir de los mismos 17 bytes que recibe la real.
// Las posiciones salen del dibujo del manual; las velocidades de motor y varios efectos son aproximados.
import { CH, colorOf, yEffectOf, stripEffectOf } from '../fixture/piratesix.js';

const TAU = Math.PI * 2;
const frac = (v) => v - Math.floor(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (n) => frac(Math.sin(n * 127.1) * 43758.5453);
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;
const WHITE = [255, 255, 255], AMBER = [255, 176, 40], OFF = [0, 0, 0];
const PALETTE_CYCLE = [[255, 30, 30], [30, 255, 60], [40, 80, 255], [255, 210, 30], [255, 30, 220], [30, 220, 255]];

// 2 columnas × 3 cabezas; el orden recorre el contorno (sirve para el gusano de las tiras)
const HEADS = [[-1, -1], [-1, 0], [-1, 1], [1, 1], [1, 0], [1, -1]].map(([x, z], i) => ({ i, side: x, row: z, x: x * 0.95, z: z * 0.95 }));
const LEDS = 8, RING = LEDS * 6;

/** Ángulo (grados desde la vertical) que hace cada cabeza según el efecto del canal 4. */
function headAngle(head, effect, base, t) {
  if (!effect) return base;
  const k = effect.replace('-lento', ''), slow = effect.endsWith('-lento') ? 0.45 : 1;
  const w = t * TAU * 0.45 * slow, i = head.i, row = head.row + 1;
  switch (k) {
    case 'libre': return 65 * Math.sin(w * (0.7 + 0.6 * hash(i)) + TAU * hash(i + 9));
    case 'juntas': return 60 * Math.sin(w);
    case 'domino': return 60 * Math.sin(w - row * 0.9);
    case 'opuestas': return 60 * Math.sin(w) * head.side;
    case 'beso': return -head.side * 50 * Math.max(0, Math.sin(w - row * 1.1));
    case 'cadena': return 65 * Math.sin(w - i * (TAU / 6));
    case 'recorrido': return 88 * Math.sin(w * 0.8);
    default: return base;
  }
}

/** Brillo (0..1) y color propio opcional de cada LED de las tiras. */
function stripLed(fx, pos, t, rate) {
  const strip = Math.floor(pos / LEDS), inStrip = pos % LEDS;
  const run = t * rate * 14;
  const tail = (head, len = 10) => Math.max(0, 1 - ((head - pos + RING * 4) % RING) / len);
  const bounce = (x) => { const u = frac(x / (2 * RING)) * 2; return (u < 1 ? u : 2 - u) * (RING - 1); };
  const near = (p, len = 8) => Math.max(0, 1 - Math.abs(p - pos) / len);
  switch (fx) {
    case 'gusano': return [tail(run % RING)];
    case 'vaiven': return [near(bounce(run))];
    case 'vaiven2': return [Math.max(near(bounce(run)), near(RING - 1 - bounce(run)))];
    case 'persigue': return [Math.max(tail(run % RING), tail((run + RING / 2) % RING))];
    case 'una': return [strip === Math.floor(run / LEDS) % 6 ? 1 : 0];
    case 'pares': return [strip % 3 === Math.floor(run / LEDS) % 3 ? 1 : 0];
    case 'fifo': { const s = Math.floor(run / LEDS) % 12; return [s < 6 ? (strip <= s ? 1 : 0) : (strip > s - 6 ? 1 : 0)]; }
    case 'carga': return [pos <= run % (RING + 8) ? 1 : 0];
    case 'anillo': return [Math.abs(inStrip - 3.5) <= (run / 3) % 5 ? 1 : 0];
    case 'respira': return [(inStrip + 0.5) / LEDS <= 0.5 - 0.5 * Math.cos(t * rate * 2.5) ? 1 : 0];
    case 'hard': return [(strip + Math.floor(t * rate * 6)) % 2 ? 1 : 0.05];
    case 'hipno': return [(0.5 + 0.5 * Math.sin(pos * 0.55 - t * rate * 7)) ** 3];
    case 'propios': return [1, [[30, 255, 60], [255, 210, 30], [255, 30, 30]][Math.floor((pos + run) / LEDS) % 3]];
    case 'base': return [1, PALETTE_CYCLE[Math.floor(t * rate * 1.5) % PALETTE_CYCLE.length]];
    case 'pulsos': return [(0.5 + 0.5 * Math.cos(t * rate * 6)) ** 2, Math.floor(t * rate * 6 / TAU + 0.5) % 2 ? [30, 220, 255] : [255, 30, 30]];
    case 'resp-color': return [0.5 - 0.5 * Math.cos(t * rate * 2), PALETTE_CYCLE[Math.floor(t * rate / Math.PI) % PALETTE_CYCLE.length]];
    case 'azar': { const k = Math.floor(t * rate * 5); return [hash(pos + k * 31) > 0.55 ? 1 : 0, PALETTE_CYCLE[Math.floor(hash(strip + k * 7) * 6)]]; }
    default: return [0];
  }
}

export class Emulator {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.pan = 0;                       // grados reales (el motor tarda en llegar)
    this.tilts = [0, 0, 0, 0, 0, 0];
    this.t = 0;
    this.phase = 0;
    this.flashes = true;                // dibujar el estrobo en pantalla
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
    if (w && h && (this.canvas.width !== w || this.canvas.height !== h)) { this.canvas.width = w; this.canvas.height = h; }
  }

  step(ch, dt) {
    this.t += dt;
    const slow = 1 - 0.9 * (ch[CH.speed] / 255);
    const approach = (cur, goal, speed) => cur + clamp(goal - cur, -speed * dt, speed * dt);
    this.pan = approach(this.pan, (ch[CH.pan] / 255) * 540 - 270, 220 * slow);
    const base = (ch[CH.tilt] / 255) * 180 - 90;
    const effect = yEffectOf(ch[CH.yfx])?.[2];
    for (const h of HEADS) this.tilts[h.i] = approach(this.tilts[h.i], headAngle(h, effect, base, this.t), 240 * slow);
    this.phase = ch[CH.strobe] >= 5 ? this.phase + dt * (1.5 + 14 * ((ch[CH.strobe] - 5) / 250)) : 0;
  }

  draw(ch, dt) {
    this.resize();
    this.step(ch, dt);
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    const S = Math.min(W / 7.4, H / 5.6);
    const yaw = (this.pan * Math.PI) / 180 + 0.35, elev = 0.42;
    // proyección: giro alrededor del eje vertical y cámara un poco desde arriba
    const P = (x, y, z) => {
      const xr = x * Math.cos(yaw) + z * Math.sin(yaw), zr = -x * Math.sin(yaw) + z * Math.cos(yaw);
      const yc = y * Math.cos(elev) - zr * Math.sin(elev), depth = y * Math.sin(elev) + zr * Math.cos(elev);
      const k = 9 / (9 - depth);
      return { x: W / 2 + xr * S * k, y: H * 0.76 - yc * S * k, k, depth };
    };
    const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fillStyle = fill; g.fill(); };
    const glow = (p, r, color, a) => {
      if (a <= 0.005) return;
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
    };

    const gate = ch[CH.strobe] >= 5 && this.flashes ? (frac(this.phase) < 0.35 ? 1 : 0) : 1;
    const dim = (ch[CH.dim] / 255) * gate;
    const beam = colorOf(ch[CH.beam]), strip = colorOf(ch[CH.strip]), ball = colorOf(ch[CH.ball]), bg = colorOf(ch[CH.stripBg]);
    const rgb = beam?.[4] ?? OFF;

    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    if (beam && dim) glow({ x: W / 2, y: H * 0.8 }, W * 0.55, rgb, 0.14 * dim);
    g.globalCompositeOperation = 'source-over';

    // base fija y plato que gira
    const ring = (y, r, n = 24) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU - yaw; return P(r * Math.cos(a), y, r * Math.sin(a)); });
    poly(ring(-0.85, 1.15), '#15171d'); poly(ring(-0.6, 1.05), '#1d2028');
    poly([P(-1.45, -0.25, -1.5), P(1.45, -0.25, -1.5), P(1.45, -0.25, 1.5), P(-1.45, -0.25, 1.5)], '#181a21');

    const dirs = HEADS.map((h) => { const a = (this.tilts[h.i] * Math.PI) / 180; return { x: 0, y: Math.cos(a), z: Math.sin(a) }; });
    const heads = HEADS.map((h) => ({ h, d: dirs[h.i], p: P(h.x, 0.1, h.z) })).sort((a, b) => a.p.depth - b.p.depth);

    for (const { h, d } of heads) {
      // cabeza: hexágono orientado según la inclinación
      const u = { x: 1, y: 0, z: 0 }, v = { x: 0, y: -d.z, z: d.y };
      const face = (r, lift) => Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * TAU;
        return P(h.x + d.x * lift + r * (Math.cos(a) * u.x + Math.sin(a) * v.x), 0.1 + d.y * lift + r * (Math.cos(a) * u.y + Math.sin(a) * v.y), h.z + d.z * lift + r * (Math.cos(a) * u.z + Math.sin(a) * v.z));
      });
      poly(face(0.44, 0), '#101217'); poly(face(0.42, 0.2), '#2a2e38');
      const lens = P(h.x + d.x * 0.22, 0.1 + d.y * 0.22, h.z + d.z * 0.22);
      poly(face(0.24, 0.22), beam && dim ? rgba(rgb, 0.35 + 0.65 * dim) : '#0b0c10');

      if (beam && dim > 0.01) {
        g.globalCompositeOperation = 'lighter';
        const len = 3.6;
        const end = P(h.x + d.x * len, 0.1 + d.y * len, h.z + d.z * len);
        const dx = end.x - lens.x, dy = end.y - lens.y, m = Math.hypot(dx, dy) || 1;
        const nx = -dy / m, ny = dx / m, w0 = 0.13 * S * lens.k, w1 = 0.5 * S * end.k;
        const gr = g.createLinearGradient(lens.x, lens.y, end.x, end.y);
        gr.addColorStop(0, rgba(rgb, 0.55 * dim)); gr.addColorStop(1, rgba(rgb, 0));
        poly([{ x: lens.x + nx * w0, y: lens.y + ny * w0 }, { x: end.x + nx * w1, y: end.y + ny * w1 }, { x: end.x - nx * w1, y: end.y - ny * w1 }, { x: lens.x - nx * w0, y: lens.y - ny * w0 }], gr);
        glow(lens, 0.5 * S * lens.k, rgb, 0.8 * dim);
        glow(lens, 0.16 * S * lens.k, WHITE, 0.6 * dim);
        g.globalCompositeOperation = 'source-over';
      }
      this.drawStrip(ch, h, P, S, gate, strip, bg);
    }

    this.drawCenter(ch, P, S, glow, poly, gate, ball);
    g.globalCompositeOperation = 'source-over';
  }

  drawStrip(ch, head, P, S, gate, color, bg) {
    const g = this.g, fx = stripEffectOf(ch[CH.stripFx])?.[1];
    const rate = 0.35 + (ch[CH.stripSpeed] / 255) * 1.4;
    const dim = ch[CH.dim] / 255;
    for (let j = 0; j < LEDS; j++) {
      const along = (j + 0.5) / LEDS - 0.5;
      // el recorrido avanza por un lado y vuelve por el otro
      const z = head.z - head.side * along * 0.78;
      const p = P(head.side * 1.45, -0.18, z);
      const [level, own] = color || fx ? (fx ? stripLed(fx, head.i * LEDS + j, this.t, rate) : [1]) : [0];
      const a = level * gate * (dim ? 0.3 + 0.7 * dim : 0);
      const c = own ?? color?.[4] ?? OFF;
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#23262e';
      g.beginPath(); g.arc(p.x, p.y, 0.055 * S * p.k, 0, TAU); g.fill();
      g.globalCompositeOperation = 'lighter';
      if (bg && a < 0.1 && dim) {
        g.fillStyle = rgba([255 - bg[4][0], 255 - bg[4][1], 255 - bg[4][2]], 0.25 * dim * gate);
        g.beginPath(); g.arc(p.x, p.y, 0.05 * S * p.k, 0, TAU); g.fill();
      }
      if (a > 0.01 && (color || own)) {
        g.fillStyle = rgba(c, a);
        g.beginPath(); g.arc(p.x, p.y, 0.075 * S * p.k, 0, TAU); g.fill();
        g.fillStyle = rgba(c, 0.18 * a);
        g.beginPath(); g.arc(p.x, p.y, 0.16 * S * p.k, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
  }

  drawCenter(ch, P, S, glow, poly, gate, ball) {
    const g = this.g;
    poly([P(-0.3, 0.02, -1.45), P(0.3, 0.02, -1.45), P(0.3, 0.02, 1.45), P(-0.3, 0.02, 1.45)], '#20232c');
    // barras doradas en las dos puntas
    const gold = (ch[CH.gold] / 255) * gate;
    for (const z of [-1.18, 1.18]) {
      poly([P(-0.14, 0.04, z - 0.26), P(0.14, 0.04, z - 0.26), P(0.14, 0.04, z + 0.26), P(-0.14, 0.04, z + 0.26)], gold ? rgba(AMBER, 0.3 + 0.7 * gold) : '#3a2f18');
      if (gold) { g.globalCompositeOperation = 'lighter'; glow(P(0, 0.2, z), 1.1 * S, AMBER, 0.75 * gold); g.globalCompositeOperation = 'source-over'; }
    }
    // bola mágica
    const c = P(0, 0.45, 0), r = 0.27 * S * c.k;
    g.fillStyle = '#14161c'; g.beginPath(); g.arc(c.x, c.y, r, 0, TAU); g.fill();
    const level = (ch[CH.dim] / 255) * gate;
    if (ball && level) {
      g.globalCompositeOperation = 'lighter';
      glow(c, r * 2.6, ball[4], 0.45 * level);
      for (let i = 0; i < 26; i++) {
        const a = hash(i) * TAU + this.t * 1.6, q = Math.sqrt(hash(i + 3)) * r * 0.92;
        const col = ball[2] === 'full' ? PALETTE_CYCLE[i % 4] : ball[4];
        g.fillStyle = rgba(col, level);
        g.beginPath(); g.arc(c.x + Math.cos(a) * q, c.y + Math.sin(a) * q * 0.9, r * 0.085, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    // láseres
    g.globalCompositeOperation = 'lighter';
    for (const [value, color, z, seed] of [[ch[CH.laserR], [255, 20, 20], -0.52, 1], [ch[CH.laserG], [20, 255, 60], 0.52, 41]]) {
      if (!value) continue;
      const from = P(0, 0.12, z);
      for (let i = 0; i < 8; i++) {
        const a = (hash(seed + i) - 0.5) * 2.2 + 0.12 * Math.sin(this.t * 1.3 + i);
        const b = (hash(seed + i + 17) - 0.5) * 1.8;
        const to = P(Math.sin(a) * 4, Math.cos(a) * Math.cos(b) * 4, z + Math.sin(b) * 4);
        g.strokeStyle = rgba(color, 0.3 * (value / 255)); g.lineWidth = Math.max(1, S * 0.012);
        g.beginPath(); g.moveTo(from.x, from.y); g.lineTo(to.x, to.y); g.stroke();
      }
      glow(from, 0.3 * S, color, value / 255);
    }
    g.globalCompositeOperation = 'source-over';
  }
}
