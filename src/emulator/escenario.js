// La misma luz vista en un escenario: en un trípode detrás del DJ, a la altura de la cabeza, mirando al público.
// Lee los mismos canales que la vista "Equipo" y usa la misma simulación de motores, estrobo y aros.
import { Emulator, ringColors, strobeHz } from './emulator.js';
import { SECTORS } from '../fixture/patrones-aros.js';
import { HEADS } from '../fixture/movimientos.js';

const TAU = Math.PI * 2;
const frac = (v) => v - Math.floor(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const m = Math.hypot(...a) || 1; return [a[0] / m, a[1] / m, a[2] / m]; };

// metros: x a la derecha (visto desde el público), y arriba, z hacia el público. El DJ está en z = 0.
export const CAMERAS = {
  publico: { name: 'Público', from: [0, 1.5, 4.3], to: [0, 1.4, 0], zoom: 1.35 },
  costado: { name: 'Costado', from: [3.9, 2.0, 2.0], to: [0, 1.4, 0.2], zoom: 1.3 },
  arriba: { name: 'Desde arriba', from: [0, 5.6, 1.3], to: [0, 1.2, 0.3], zoom: 1.35 },
  cabina: { name: 'Desde atrás', from: [1.4, 2.2, -3.4], to: [0, 1.35, 0.6], zoom: 1.2 },
};
const LUZ = [0, 1.52, -0.85];
const LARGO = 3.6;
// lo que tapa los haces: cabeza y torso del DJ
const CUERPO = [{ c: [0, 1.69, 0], r: [0.115, 0.14, 0.12] }, { c: [0, 1.27, 0], r: [0.23, 0.31, 0.13] }];

function choque(p, d) {
  let t = LARGO;
  for (const { c, r } of CUERPO) {
    const o = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]], v = [d[0] / r[0], d[1] / r[1], d[2] / r[2]];
    const A = dot(v, v), B = 2 * dot(o, v), C = dot(o, o) - 1, q = B * B - 4 * A * C;
    if (q > 0) { const hit = (-B - Math.sqrt(q)) / (2 * A); if (hit > 0) t = Math.min(t, hit); }
  }
  return t;
}

export class Stage extends Emulator {
  constructor(canvas) {
    super(canvas);
    this.camera = 'publico';
  }

  draw(s, dt) {
    this.resize();
    this.step(s, dt);
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    const cam = CAMERAS[this.camera] ?? CAMERAS.publico;
    const F = norm(sub(cam.to, cam.from)), R = norm(cross(F, [0, 1, 0])), U = cross(R, F);
    const f = Math.min(H, W * 0.9) * cam.zoom;
    const P = (p) => {
      const v = sub(p, cam.from), depth = dot(v, F), k = f / Math.max(0.25, depth);
      return { x: W / 2 + dot(v, R) * k, y: H / 2 - dot(v, U) * k, k, depth };
    };
    const path = (pts) => { g.beginPath(); pts.forEach((p, i) => { const q = P(p); i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); }); };
    const poly = (pts, fill) => { path(pts); g.closePath(); g.fillStyle = fill; g.fill(); };
    const line = (a, b, color, width) => { const p = P(a), q = P(b); g.strokeStyle = color; g.lineWidth = Math.max(1, width * p.k); g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); };
    const glow = (p, r, color, a) => {
      if (a <= 0.005 || !(r > 0)) return;
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gr.addColorStop(0, rgba(color, a)); gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
    };

    const gate = s.strobe >= 5 && this.flashes ? (frac(this.phase) < Math.min(0.65, strobeHz(s.strobe) * 0.035) ? 1 : 0) : 1;
    const dim = (s.dim / 255) * gate;
    const rgb = s.beam ?? [0, 0, 0];
    const rings = ringColors(s.stripFx, this.ringTime, s.strip, s.stripBg);

    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
    for (let x = -3; x <= 3; x += 0.6) line([x, 0, -2], [x, 0, 1.6], '#11131a', 0.006);
    for (let z = -2; z <= 1.6; z += 0.6) line([-3, 0, z], [3, 0, z], '#11131a', 0.006);
    if (s.beam && dim) { g.globalCompositeOperation = 'lighter'; glow(P(LUZ), 1.7 * P(LUZ).k, rgb, 0.16 * dim); g.globalCompositeOperation = 'source-over'; }

    // cabezas: el giro del cuerpo es alrededor del eje que apunta al público
    const yaw = (this.pan * Math.PI) / 180, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const heads = HEADS.map((h) => {
      const fx = h.side * 0.17, fz = h.row * 0.15, a = (this.tilts[h.i] * Math.PI) / 180;
      const pos = [LUZ[0] + fx * cy + fz * sy, LUZ[1] - (-fx * sy + fz * cy), LUZ[2]];
      const d = [-Math.sin(a) * sy, Math.sin(a) * cy, Math.cos(a)];
      const u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u);
      const lens = add(pos, d, 0.07);
      return { i: h.i, d, lens, end: add(lens, d, choque(lens, d)), at: (ang, r, lift) => add(add(add(pos, d, lift), u, Math.cos(ang) * r), v, Math.sin(ang) * r) };
    });

    const haz = (from, to) => {
      const a = P(from), b = P(to);
      if (a.depth < 0.3 || b.depth < 0.3) return;
      const dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1, nx = -dy / m, ny = dx / m;
      const ancho = (p) => (0.05 + 0.07 * Math.hypot(...sub(p, LUZ))) * 1;
      const w0 = ancho(from) * a.k, w1 = ancho(to) * b.k;
      const fade = (p) => clamp(1 - Math.hypot(...sub(p, LUZ)) / (LARGO * 1.1), 0, 1);
      // dos capas: el cono de humo y un centro más fino y brillante
      for (const [ancho, fuerza] of [[1, 0.46], [0.35, 0.4]]) {
        const gr = g.createLinearGradient(a.x, a.y, b.x + (m < 2 ? 2 : 0), b.y);
        gr.addColorStop(0, rgba(rgb, fuerza * dim * fade(from))); gr.addColorStop(1, rgba(rgb, fuerza * dim * fade(to)));
        const n0 = w0 * ancho, n1 = w1 * ancho;
        g.fillStyle = gr; g.beginPath();
        g.moveTo(a.x + nx * n0, a.y + ny * n0); g.lineTo(b.x + nx * n1, b.y + ny * n1); g.lineTo(b.x - nx * n1, b.y - ny * n1); g.lineTo(a.x - nx * n0, a.y - ny * n0);
        g.closePath(); g.fill();
      }
    };
    // cada haz se parte en el plano del DJ: lo de atrás se dibuja antes que él y lo de adelante, después
    const haces = (delante) => {
      if (!s.beam || dim <= 0.01) return;
      g.globalCompositeOperation = 'lighter';
      for (const h of heads) {
        const corte = h.d[2] > 0.001 ? (0 - h.lens[2]) / h.d[2] : Infinity;
        const total = Math.hypot(...sub(h.end, h.lens)), medio = add(h.lens, h.d, Math.min(corte, total));
        if (!delante) haz(h.lens, medio);
        else if (corte < total) haz(medio, h.end);
      }
      g.globalCompositeOperation = 'source-over';
    };

    const luz = () => {
      // trípode
      for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [0, -1.55]]) line([0, 0.55, -0.92], [x, 0, z], '#262a33', 0.028);
      line([0, 0.3, -0.92], [0, 1.4, -0.92], '#2e323d', 0.04);
      const c = (x, y) => [LUZ[0] + x * cy + y * sy, LUZ[1] - (-x * sy + y * cy), LUZ[2] - 0.02];
      poly([c(-0.085, -0.23), c(0.085, -0.23), c(0.085, 0.23), c(-0.085, 0.23)], '#1b1e26');
      for (const h of [...heads].sort((a, b) => P(b.lens).depth - P(a.lens).depth)) {
        const face = (r, lift) => Array.from({ length: 6 }, (_, i) => h.at((i / 6) * TAU, r, lift));
        poly(face(0.075, -0.03), '#14161c'); poly(face(0.072, 0.05), '#2a2f3a');
        const facing = clamp(dot(h.d, norm(sub(cam.from, h.lens))), 0, 1);
        poly(face(0.042, 0.06), s.beam && dim ? rgba(rgb, 0.3 + 0.7 * dim) : '#0b0c10');
        g.globalCompositeOperation = 'lighter';
        for (let b = 0; b < SECTORS; b++) {
          const led = rings[h.i * SECTORS + b];
          if (led && led[1] * dim > 0.01) line(h.at((b / SECTORS) * TAU, 0.062, 0.065), h.at(((b + 1) / SECTORS) * TAU, 0.062, 0.065), rgba(led[0], led[1] * dim), 0.014);
        }
        // encandilamiento cuando el foco apunta a quien mira
        if (s.beam && dim) glow(P(h.lens), (0.1 + 0.55 * facing ** 10) * P(h.lens).k, rgb, (0.25 + 0.6 * facing ** 6) * dim);
        g.globalCompositeOperation = 'source-over';
      }
      const bola = P(c(0, -0.03));
      g.fillStyle = s.ball && dim ? rgba(s.ball, dim) : '#14161c'; g.beginPath(); g.arc(bola.x, bola.y, 0.045 * bola.k, 0, TAU); g.fill();
      g.globalCompositeOperation = 'lighter';
      if (s.gold && dim) for (const y of [-0.18, 0.18]) glow(P(c(0, y)), 0.3 * P(c(0, y)).k, [255, 176, 40], (s.gold / 255) * dim);
      for (const [value, color, seed] of [[dim ? s.laserR : 0, [255, 20, 20], 1], [dim ? s.laserG : 0, [20, 255, 60], 41]]) {
        for (let i = 0; value && i < 7; i++) {
          const a = i * 0.9 + seed + this.t * 0.5, to = [Math.sin(a) * 1.6, LUZ[1] + Math.cos(a * 1.7) * 0.7, 1.8];
          line(c(0, 0), to, rgba(color, 0.35 * (value / 255)), 0.004);
        }
      }
      g.globalCompositeOperation = 'source-over';
    };

    const dj = () => {
      const centro = P([0, 1.3, 0]);
      const ojo = (p) => P(p);
      const silueta = () => {
        // torso, hombros y brazos hacia la mesa
        path([[-0.17, 0.78, 0], [-0.2, 1.25, 0], [-0.26, 1.46, 0], [-0.07, 1.54, 0], [-0.055, 1.6, 0], [0.055, 1.6, 0], [0.07, 1.54, 0], [0.26, 1.46, 0], [0.2, 1.25, 0], [0.17, 0.78, 0]]);
        g.closePath();
      };
      g.lineJoin = 'round';
      for (const lado of [-1, 1]) { line([lado * 0.24, 1.43, 0], [lado * 0.34, 1.16, 0.12], '#0a0b0f', 0.09); line([lado * 0.34, 1.16, 0.12], [lado * 0.24, 1.0, 0.34], '#0a0b0f', 0.075); line([lado * 0.1, 0.8, 0], [lado * 0.13, 0, 0], '#0a0b0f', 0.13); }
      silueta(); g.fillStyle = '#0a0b0f'; g.fill();
      if (s.beam && dim) { silueta(); g.strokeStyle = rgba(rgb, 0.5 * dim); g.lineWidth = Math.max(1, 0.012 * centro.k); g.stroke(); }
      const cabeza = ojo([0, 1.69, 0]);
      g.fillStyle = '#0a0b0f'; g.beginPath(); g.ellipse(cabeza.x, cabeza.y, 0.105 * cabeza.k, 0.13 * cabeza.k, 0, 0, TAU); g.fill();
      if (s.beam && dim) { g.strokeStyle = rgba(rgb, 0.6 * dim); g.lineWidth = Math.max(1, 0.012 * cabeza.k); g.stroke(); }
      for (const lado of [-1, 1]) line([lado * 0.115, 1.72, 0], [lado * 0.115, 1.65, 0], '#20232c', 0.05);
    };

    const mesa = () => {
      const top = [[-0.75, 0.97, 0.22], [0.75, 0.97, 0.22], [0.75, 0.97, 0.62], [-0.75, 0.97, 0.62]];
      poly([[-0.75, 0, 0.62], [0.75, 0, 0.62], [0.75, 0.97, 0.62], [-0.75, 0.97, 0.62]], '#0c0d12');
      poly(top, '#171a22');
      for (const x of [-0.45, 0, 0.45]) poly([[x - 0.17, 0.99, 0.28], [x + 0.17, 0.99, 0.28], [x + 0.17, 0.99, 0.56], [x - 0.17, 0.99, 0.56]], '#262b36');
    };

    // orden de pintado según desde dónde se mira
    if (cam.from[2] > 0) { haces(false); luz(); dj(); haces(true); mesa(); }
    else { mesa(); haces(true); dj(); haces(false); luz(); }
    g.globalCompositeOperation = 'source-over';
  }
}
