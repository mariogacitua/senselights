// Efectos para la luz montada en trípode detrás del DJ, mirando al público (modo 31CH).
// Así montada, el giro del cuerpo queda de frente (como una rueda) y cada cabeza se abre en un solo plano:
// con el giro al centro las filas quedan arriba/medio/abajo; girada 90°, quedan izquierda/medio/derecha.
// Ángulo de cada cabeza: 0 = derecho al frente; positivo = hacia arriba (con el giro al centro).
import { HEADS } from '../fixture/movimientos.js';

const TAU = Math.PI * 2;
const frac = (v) => v - Math.floor(v);
const sin = (x) => Math.sin(TAU * x);
const suave = (x) => 0.5 - 0.5 * Math.cos(TAU * x);      // 0 → 1 → 0
const grados = (d) => 128 + (d / 540) * 255;              // giro del cuerpo, en grados desde el centro
const HORIZONTAL = grados(90);
const tictac = (u) => { const n = ((Math.floor(u) % 32) + 32) % 32; return n <= 16 ? n : 32 - n; }; // 0 → 16 → 0
const porCabeza = (fn) => HEADS.map((h) => fn(h, h.row, h.side));   // row: -1, 0, 1 · side: -1 izq, 1 der
const abrir = (cuanto) => porCabeza((h, fila) => -fila * cuanto);
const ola = (u, amp = 38) => porCabeza((h, fila) => amp * sin(u / 4 - (fila + 1) / 6));
const vaiven = (u, beats) => 128 + 127 * sin(u / beats);    // todo el recorrido del giro: ±270°

export const STAGE_EFFECTS = {
  apertura: { name: 'Apertura', desc: 'Todas salen derecho desde el centro y se abren', fn: (u) => ({ pan: 128, heads: abrir(48 * suave(u / 8)) }) },
  ola: { name: 'Ola', desc: 'Una fila, después la otra y la otra, como una onda', fn: (u) => ({ pan: 128, heads: ola(u) }) },
  aperturaH: { name: 'Apertura horizontal', desc: 'La misma apertura, hacia los lados', fn: (u) => ({ pan: HORIZONTAL, heads: abrir(52 * suave(u / 8)) }) },
  olaH: { name: 'Ola horizontal', desc: 'La onda corre de lado a lado', fn: (u) => ({ pan: HORIZONTAL, heads: ola(u, 42) }) },
  giro: { name: 'Giro alrededor tuyo', desc: 'Abiertas, girando como rueda detrás de ti', fn: (u) => ({ pan: vaiven(u, 16), heads: abrir(40) }) },
  reloj: { name: 'Reloj', desc: 'Las seis juntas como una manecilla: un paso por golpe, 16 hacia un lado y 16 de vuelta', fn: (u) => ({ pan: grados(240 - 30 * tictac(u + 8)), heads: porCabeza((h, fila) => 42 - fila * 10) }) },
  torbellino: { name: 'Torbellino', desc: 'Giro y onda al mismo tiempo', fn: (u) => ({ pan: vaiven(u, 24), heads: ola(u, 45) }) },
  latido: { name: 'Latido', desc: 'Cerradas, y en cada bombo se abren de golpe', fn: (u) => ({ pan: 128, heads: abrir(34 * Math.exp(-2.6 * frac(u))) }) },
  tijera: { name: 'Tijera', desc: 'Un lado sube mientras el otro baja y se cruzan', fn: (u) => ({ pan: 128, heads: porCabeza((h, fila, lado) => 36 * lado * sin(u / 4)) }) },
  estrella: { name: 'Estrella', desc: 'Apertura en diagonal, cambiando de diagonal cada 8 golpes', fn: (u) => ({ pan: grados(Math.floor(u / 8) % 2 ? -45 : 45), heads: abrir(50 * suave(u / 4)) }) },
  corona: { name: 'Corona', desc: 'Todo arriba, haciendo un halo sobre tu cabeza (para breaks)', fn: (u) => ({ pan: grados(14 * sin(u / 16)), heads: porCabeza((h, fila) => 40 - fila * 18 + 5 * sin(u / 8)) }) },
  barrido: { name: 'Cortina', desc: 'Todas paralelas barriendo de la altura de la gente al techo', fn: (u) => ({ pan: 128, heads: porCabeza(() => 15 + 28 * sin(u / 8)) }) },
  amanecer: {
    name: 'Amanecer', desc: 'Para la subida: nacen abajo, suben detrás de ti y estallan abiertas',
    fn: (u) => {
      const p = frac(u / 32) * 32;
      return p < 16 ? { pan: 128, heads: porCabeza(() => -50 + 88 * (p / 16)), luz: 0.25 + 0.75 * (p / 16) } : { pan: 128, heads: abrir(52 * Math.min(1, (p - 16) * 2)) };
    },
  },
};
const KEYS = Object.keys(STAGE_EFFECTS);

/** Lo que hace la luz en el golpe `u`. `key` = un efecto o 'todos' (cambia cada 16 golpes). `invertir` si quedó montada al revés. */
export function stageMove(key, u, invertir = false) {
  const k = key === 'todos' ? KEYS[((Math.floor(u / 16) % KEYS.length) + KEYS.length) % KEYS.length] : key;
  const m = STAGE_EFFECTS[k]?.fn(u);
  if (!m) return null;
  const heads = m.heads.map((a) => Math.max(-50, Math.min(62, invertir ? -a : a)));
  return { key: k, pan: Math.round(Math.max(0, Math.min(255, m.pan))), heads, luz: m.luz ?? 1 };
}
