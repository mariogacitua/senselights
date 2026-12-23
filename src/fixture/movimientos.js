// Patrones de inclinación de las 6 cabezas. En 17 canales los hace la luz (el emulador los imita);
// en 31 canales los genera la app, amarrados al beat.
const TAU = Math.PI * 2;
const frac = (v) => v - Math.floor(v);
export const hash = (n) => frac(Math.sin(n * 127.1) * 43758.5453);

// 2 columnas × 3 cabezas; el índice recorre el contorno (Y1…Y6 mientras no se calibre)
export const HEADS = [[-1, -1], [-1, 0], [-1, 1], [1, 1], [1, 0], [1, -1]].map(([side, row], i) => ({ i, side, row, x: side * 0.95, z: row * 0.95 }));

/** Ángulo en grados desde el centro. `turns` = cuántos ciclos van. */
export function headAngle(head, pattern, base, turns) {
  if (!pattern) return base;
  const k = pattern.replace('-lento', ''), w = turns * TAU * (pattern.endsWith('-lento') ? 0.45 : 1);
  const i = head.i, row = head.row + 1;
  switch (k) {
    case 'libre': return 65 * Math.sin(w * (0.7 + 0.6 * hash(i)) + TAU * hash(i + 9));
    case 'juntas': return 60 * Math.sin(w);
    case 'domino': return 60 * Math.sin(w - row * 0.9);
    case 'opuestas': return 60 * Math.sin(w) * head.side;
    case 'beso': return -head.side * 50 * Math.max(0, Math.sin(w - row * 1.1));
    case 'cadena': return 65 * Math.sin(w - i * (TAU / 6));
    case 'recorrido': return 85 * Math.sin(w * 0.8);
    default: return base;
  }
}
