// Dibujo de la luz a partir de los mismos bytes que recibe la real. Forma, velocidades, estrobo,
// efectos de movimiento y patrones de los aros salen de filmar el equipo; se ve como desde el frente.
import { stripIndex } from '../fixture/piratesix.js';
import { RING_PATTERNS, PATTERN_FPS, SECTORS } from '../fixture/patrones-aros.js';
import { HEADS, PATTERNS, headAngle, hash } from '../fixture/movimientos.js';

const TAU = Math.PI * 2;
const frac = (v) => v - Math.floor(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;
const WHITE = [255, 255, 255], AMBER = [255, 176, 40], OFF = [0, 0, 0];
const PALETTE_CYCLE = [[255, 30, 30], [30, 255, 60], [40, 80, 255], [255, 210, 30], [255, 30, 220], [30, 220, 255]];
const PAN_FRONT = (128 / 255) * 540; // con este giro las dos columnas quedan de frente

// estrobo: [valor del canal, destellos por segundo]. Sobre 200 es una estimación: la cámara (30 cuadros) no alcanza.
const STROBE = [[5, 0.6], [30, 0.8], [60, 1.2], [100, 2.2], [130, 4], [170, 7.2], [200, 11], [230, 15], [255, 18]];
// velocidad de los motores según el canal 2: [valor, grados por segundo] al girar
const MOTOR = [[0, 300], [64, 260], [128, 130], [192, 50], [255, 7]];
export function motorSpeed(v) {
  const j = MOTOR.findIndex((p) => p[0] >= v);
  if (j <= 0) return MOTOR[0][1];
  const [a, sa] = MOTOR[j - 1], [b, sb] = MOTOR[j];
  return sa + ((sb - sa) * (v - a)) / (b - a);
}
export function strobeHz(v) {
  if (v < 5) return 0;
  const j = STROBE.findIndex((p) => p[0] >= v);
  if (j <= 0) return STROBE[0][1];
  const [a, fa] = STROBE[j - 1], [b, fb] = STROBE[j];
  return fa + ((fb - fa) * (v - a)) / (b - a);
}
/** Velocidad de los aros respecto de la grabada (canal 11 = 170). */
export const ringRate = (v) => Math.exp((v - 170) / 72);

const decoded = [];
const bytes = (k) => (decoded[k] ??= Uint8Array.from(atob(RING_PATTERNS[k].data), (c) => c.charCodeAt(0)));

/** Color de cada sector de los 6 aros: [rgb, brillo 0..1] o null si está apagado. */
export function ringColors(stripFx, time, color, bg) {
  const k = stripIndex(stripFx);
  if (k === null) return Array.from({ length: 6 * SECTORS }, () => (color ? [color, 1] : null));
  const p = RING_PATTERNS[k], data = bytes(k), at = (Math.floor(time * PATTERN_FPS) % p.n) * 6 * SECTORS;
  return Array.from({ length: 6 * SECTORS }, (_, i) => {
    if (p.own) {
      const c = [data[(at + i) * 3], data[(at + i) * 3 + 1], data[(at + i) * 3 + 2]], m = Math.max(...c);
      return m > 25 ? [c.map((x) => Math.round((x * 255) / m)), m / 255] : null;
    }
    const level = data[at + i] / 255;
    if (color && level > 0.12) return [color, level];
    return bg ? [bg, 0.8] : null;
  });
}

export class Emulator {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.pan = 0;                       // grados desde el frente (el motor tarda en llegar)
    this.tilts = [0, 0, 0, 0, 0, 0];
    this.t = 0;
    this.ringTime = 0;
    this.phase = 0;
    this.flashes = true;                // dibujar el estrobo en pantalla
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
    if (w && h && (this.canvas.width !== w || this.canvas.height !== h)) { this.canvas.width = w; this.canvas.height = h; }
  }

  step(s, dt) {
    this.t += dt;
    this.ringTime += dt * ringRate(s.stripSpeed);
    const rate = motorSpeed(s.speed);
    const approach = (cur, goal, speed) => cur + clamp(goal - cur, -speed * dt, speed * dt);
    this.pan = approach(this.pan, (s.pan / 255) * 540 - PAN_FRONT, rate);
    const pattern = PATTERNS[s.effect];
    for (const h of HEADS) {
      const goal = s.heads ? s.heads[h.i] : headAngle(h, s.effect, s.base, pattern ? this.t / pattern.period : 0);
      // los efectos de la luz van a su propio ritmo: el canal de velocidad no los frena
      this.tilts[h.i] = approach(this.tilts[h.i], goal, pattern ? 300 : rate * 0.93);
    }
    this.phase = s.strobe >= 5 ? this.phase + dt * strobeHz(s.strobe) : 0;
  }

  /** `s` es el estado que entrega mode.decode(canales). */
  draw(s, dt) {
    this.resize();
    this.step(s, dt);
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    const S = Math.min(W / 5.4, H / 4.7);
    const yaw = (this.pan * Math.PI) / 180, elev = 0.55;
    // proyección: giro alrededor del eje vertical y cámara al frente, un poco desde arriba (+z es hacia ti)
    const P = (x, y, z) => {
      const xr = x * Math.cos(yaw) + z * Math.sin(yaw), zr = -x * Math.sin(yaw) + z * Math.cos(yaw);
      const yc = y * Math.cos(elev) - zr * Math.sin(elev), depth = y * Math.sin(elev) + zr * Math.cos(elev);
      const k = 9 / (9 - depth);
      return { x: W / 2 + xr * S * k, y: H * 0.72 - yc * S * k, k, depth };
    };
    const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fillStyle = fill; g.fill(); };
    const glow = (p, r, color, a) => {
      if (a <= 0.005) return;
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
    };

    const gate = s.strobe >= 5 && this.flashes ? (frac(this.phase) < Math.min(0.65, strobeHz(s.strobe) * 0.035) ? 1 : 0) : 1;
    // el dimmer manda sobre todo: sin él no encienden ni los aros ni la bola ni la dorada
    const dim = (s.dim / 255) * gate;
    const beam = s.beam, rgb = s.beam ?? OFF;
    const rings = ringColors(s.stripFx, this.ringTime, s.strip, s.stripBg);

    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    if (beam && dim) glow({ x: W / 2, y: H * 0.8 }, W * 0.55, rgb, 0.14 * dim);
    g.globalCompositeOperation = 'source-over';

    // base fija (con la pantalla al frente) y plato que gira
    const ring = (y, r, n = 24) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU - yaw; return P(r * Math.cos(a), y, r * Math.sin(a)); });
    poly(ring(-0.85, 1.25), '#15171d'); poly(ring(-0.6, 1.15), '#1d2028');
    poly([P(-1.35, -0.25, -1.4), P(1.35, -0.25, -1.4), P(1.35, -0.25, 1.4), P(-1.35, -0.25, 1.4)], '#181a21');

    const heads = HEADS.map((h) => ({ h, p: P(h.x, 0.1, h.z) })).sort((a, b) => a.p.depth - b.p.depth);
    const eye = { y: Math.sin(elev), z: Math.cos(elev) };

    const geo = heads.map(({ h }) => {
      const a = (this.tilts[h.i] * Math.PI) / 180;
      const d = { x: 0, y: Math.cos(a), z: -Math.sin(a) };
      const vy = Math.sin(a), vz = Math.cos(a);
      // punto de la cara del foco: ángulo, radio y altura sobre la cara
      const at = (ang, r, lift) => P(h.x + d.x * lift + r * Math.cos(ang), 0.1 + d.y * lift + r * Math.sin(ang) * vy, h.z + d.z * lift + r * Math.sin(ang) * vz);
      // ¿la cara mira hacia quien mira? (con la luz girada el giro también cuenta)
      return { h, at, facing: d.y * eye.y + d.z * Math.cos(yaw) * eye.z, lens: at(0, 0, 0.22) };
    });

    // primero los haces (en el humo) y encima las cabezas, para que no tapen los aros
    if (beam && dim > 0.01) {
      g.globalCompositeOperation = 'lighter';
      for (const { at, facing, lens } of geo) {
        const end = at(0, 0, 3.2);
        const dx = end.x - lens.x, dy = end.y - lens.y, m = Math.hypot(dx, dy) || 1;
        const nx = -dy / m, ny = dx / m, w0 = 0.13 * S * lens.k, w1 = 0.45 * S * end.k;
        const gr = g.createLinearGradient(lens.x, lens.y, end.x, end.y);
        gr.addColorStop(0, rgba(rgb, 0.4 * dim)); gr.addColorStop(1, rgba(rgb, 0));
        poly([{ x: lens.x + nx * w0, y: lens.y + ny * w0 }, { x: end.x + nx * w1, y: end.y + ny * w1 }, { x: end.x - nx * w1, y: end.y - ny * w1 }, { x: lens.x - nx * w0, y: lens.y - ny * w0 }], gr);
        glow(lens, 0.45 * S * lens.k, rgb, (0.2 + 0.4 * clamp(facing, 0, 1)) * dim);
      }
      g.globalCompositeOperation = 'source-over';
    }

    for (const { h, at, facing, lens } of geo) {
      const face = (r, lift) => Array.from({ length: 6 }, (_, i) => at((i / 6) * TAU, r, lift));
      poly(face(0.44, 0), '#101217'); poly(face(0.44, 0.2), '#262a33');
      if (facing > 0) {
        poly(face(0.24, 0.22), beam && dim ? rgba(rgb, 0.35 + 0.65 * dim) : '#0b0c10');
        if (beam && dim) { g.globalCompositeOperation = 'lighter'; glow(lens, 0.16 * S * lens.k, WHITE, 0.7 * facing * dim); g.globalCompositeOperation = 'source-over'; }
      }
      this.drawRing(rings, h.i, at, S * lens.k, facing > -0.05, dim);
    }

    this.drawCenter(s, P, S, glow, poly, dim);
    g.globalCompositeOperation = 'source-over';
  }

  /** El aro de LEDs alrededor del foco. */
  drawRing(rings, head, at, scale, visible, dim) {
    const g = this.g;
    g.lineCap = 'round';
    for (let b = 0; b < SECTORS; b++) {
      const from = (b / SECTORS) * TAU, to = ((b + 1) / SECTORS) * TAU;
      const p = at(from, 0.36, 0.23), q = at(to, 0.36, 0.23);
      const line = (color, width) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); };
      if (visible) line('#3a3e49', 0.07 * scale);
      const led = rings[head * SECTORS + b];
      const a = led && visible ? led[1] * dim : 0;
      if (a <= 0.01) continue;
      g.globalCompositeOperation = 'lighter';
      line(rgba(led[0], a), 0.085 * scale);
      line(rgba(led[0], 0.18 * a), 0.2 * scale);
      g.globalCompositeOperation = 'source-over';
    }
  }

  drawCenter(s, P, S, glow, poly, dim) {
    const g = this.g;
    poly([P(-0.32, 0.12, -1.5), P(0.32, 0.12, -1.5), P(0.32, 0.12, 1.5), P(-0.32, 0.12, 1.5)], '#2b2f3a');
    // columna central, de atrás hacia el frente: lámpara dorada, bola mágica, láseres, lámpara dorada
    const gold = (s.gold / 255) * dim, ball = s.ball;
    for (const z of [-1.35, 0.85]) {
      poly([P(-0.13, 0.14, z - 0.22), P(0.13, 0.14, z - 0.22), P(0.13, 0.14, z + 0.22), P(-0.13, 0.14, z + 0.22)], gold ? rgba(AMBER, 0.3 + 0.7 * gold) : '#4a3a1c');
      if (gold) { g.globalCompositeOperation = 'lighter'; glow(P(0, 0.25, z), 1.0 * S, AMBER, 0.75 * gold); g.globalCompositeOperation = 'source-over'; }
    }
    const c = P(0, 0.25, -0.15), r = 0.27 * S * c.k;
    g.fillStyle = '#14161c'; g.beginPath(); g.arc(c.x, c.y, r, 0, TAU); g.fill();
    if (ball && dim) {
      g.globalCompositeOperation = 'lighter';
      glow(c, r * 2.6, ball, 0.45 * dim);
      for (let i = 0; i < 26; i++) {
        const a = hash(i) * TAU + this.t * 1.6, q = Math.sqrt(hash(i + 3)) * r * 0.92;
        const col = s.ballMix ? PALETTE_CYCLE[i % 4] : ball;
        g.fillStyle = rgba(col, dim);
        g.beginPath(); g.arc(c.x + Math.cos(a) * q, c.y + Math.sin(a) * q * 0.9, r * 0.085, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    // láseres: el rojo sale atrás y el verde al medio; encienden solo con el dimmer sobre 0. El abanico es ilustrativo.
    g.globalCompositeOperation = 'lighter';
    for (const [value, color, z, seed] of [[dim ? s.laserR : 0, [255, 20, 20], -0.75, 1], [dim ? s.laserG : 0, [20, 255, 60], 0.3, 41]]) {
      if (!value) continue;
      const from = P(0, 0.2, z);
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
