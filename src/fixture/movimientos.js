// Movimiento de las 6 cabezas, medido en la luz real con la cámara (modo 17 canales).
// En 17 canales los efectos los hace la luz; en 31 canales la app los genera amarrados al beat.
// Ángulo en grados desde la vertical: negativo = hacia el frente (lado de la pantalla), positivo = hacia atrás.
const TAU = Math.PI * 2;
const frac = (v) => v - Math.floor(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const hash = (n) => frac(Math.sin(n * 127.1) * 43758.5453);

// 2 columnas × 3 filas. Índice 0-2: columna izquierda de atrás hacia el frente; 3-5: columna derecha.
// El canal de cada cabeza en 31 canales está en HEAD_CHANNEL (piratesix.js).
export const HEADS = [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]].map(([side, row], i) => ({ i, side, row, x: side * 0.95, z: row * 0.95 }));

const sine = (x) => Math.sin(TAU * x);
const triangle = (x) => (2 / Math.PI) * Math.asin(sine(x));
const sixths = (...n) => n.map((v) => v / 6);
const ALL = [0, 0, 0, 0, 0, 0];
const COLUMNS = [0, 0, 0, 0.5, 0.5, 0.5];
const MIDDLE = [0, 0.5, 0, 0, 0.5, 0];
const FAN = [35, 0, -35, 35, 0, -35]; // la fila de atrás se queda más atrás y la del frente más al frente

// período en segundos (con velocidad XY en 0), desfase de cada cabeza en ciclos (positivo = va adelantada)
export const PATTERNS = {
  vuelta: { period: 2.06, shift: sixths(0, 1, 2, 3, 4, 5), wave: triangle, amp: 68 },
  ola: { period: 2.06, shift: sixths(0, 1, 2, 0, 1, 2), wave: triangle, amp: 68 },
  juntas: { period: 1.54, shift: ALL, wave: sine, amp: 72 },
  domino: { period: 1.44, shift: [0, -0.06, -0.19, 0, -0.06, -0.19], wave: sine, amp: 66 },
  opuestas: { period: 1.54, shift: COLUMNS, wave: sine, amp: 70 },
  'abanico-cruzado': { period: 2.3, shift: COLUMNS, wave: sine, amp: 75, offset: FAN },
  beso: { period: 1.56, shift: MIDDLE, wave: sine, amp: 66 },
  abanico: { period: 2.3, shift: ALL, wave: sine, amp: 75, offset: FAN },
  cadena: { period: 2.3, shift: sixths(0, 1, 2, 5, 4, 3), wave: sine, amp: 80 },
  recorrido: { period: 3.1, shift: ALL, wave: triangle, amp: 58 },
  'opuestas-lento': { period: 3.2, shift: COLUMNS, wave: triangle, amp: 58 },
  'beso-lento': { period: 3.1, shift: MIDDLE, wave: triangle, amp: 58 },
};
export const LIMITS = [-50, 62];

/** Ángulo de una cabeza. `turns` = cuántos ciclos van. */
export function headAngle(head, pattern, base, turns) {
  const p = PATTERNS[pattern];
  if (!p) return base;
  const v = 6 + (p.offset?.[head.i] ?? 0) + p.amp * p.wave(turns + p.shift[head.i]);
  return clamp(v, ...LIMITS);
}
