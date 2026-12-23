// Secuencias de prueba para filmar la luz en 31 canales. Los tiempos son fijos, así cada
// momento del video se puede relacionar con los valores exactos que se enviaron.
import { MODES } from '../fixture/piratesix.js';

const C = MODES[31].ch;
const GAP = 0.6; // apagón entre pasos, para separarlos en el video

const set = (o, at, ...values) => values.forEach((v, j) => { o[at + j] = v; });
/** Base: focos blancos a tope, todo centrado. */
function base() {
  const o = new Uint8Array(31);
  o[C.pan] = 128; o[C.tilt] = 128; set(o, C.head, 128, 128, 128, 128, 128, 128);
  o[C.dim] = 255; o[C.beam + 3] = 255;
  return o;
}
const step = (label, sec, edit, gap = true) => { const o = base(); edit?.(o); return { label, sec, values: o, gap }; };
const heads = (o, v) => set(o, C.head, v, v, v, v, v, v);

function movimiento() {
  const s = [];
  for (let k = 0; k < 6; k++) s.push(step(`Cabeza Y${k + 1} sola`, 4, (o) => { o[C.head + k] = 40; }));
  s.push(step('Todas en 40', 4, (o) => heads(o, 40)), step('Todas en 215', 4, (o) => heads(o, 215)));
  s.push(step('Recorrido de cabezas: a 0', 3, (o) => heads(o, 0)), step('Recorrido de cabezas: a 255', 4, (o) => heads(o, 255), false));
  s.push(step('Giro a 0', 5, (o) => { o[C.pan] = 0; }), step('Giro a 255', 7, (o) => { o[C.pan] = 255; }, false), step('Giro a 128', 5, null, false));
  s.push(step('Giro lento: a 0', 8, (o) => { o[C.pan] = 0; o[C.speed] = 128; }, false), step('Giro lento: a 255', 12, (o) => { o[C.pan] = 255; o[C.speed] = 128; }, false));
  s.push(step('Inclinación general 40', 4, (o) => { o[C.tilt] = 40; }), step('Inclinación general 215', 4, (o) => { o[C.tilt] = 215; }));
  for (let v = 20; v <= 240; v += 20) s.push(step(`Efecto de movimiento ${v}`, 8, (o) => { o[C.yfx] = v; }));
  return s;
}

function colores() {
  const s = [];
  const dark = (o) => { o[C.beam + 3] = 0; };
  ['rojo', 'verde', 'azul', 'blanco'].forEach((n, j) => s.push(step(`Focos ${n}`, 2, (o) => { dark(o); o[C.beam + j] = 255; })));
  ['rojo', 'verde', 'azul'].forEach((n, j) => s.push(step(`Tiras ${n}`, 2, (o) => { dark(o); o[C.strip + j] = 255; })));
  ['rojo', 'verde', 'azul', 'blanco'].forEach((n, j) => s.push(step(`Bola ${n}`, 2, (o) => { dark(o); o[C.ball + j] = 255; })));
  for (const [n, at] of [['Láser rojo', C.laserR], ['Láser verde', C.laserG], ['Luz dorada', C.gold]]) {
    for (const v of [100, 255]) s.push(step(`${n} ${v}`, 2.5, (o) => { dark(o); o[at] = v; }));
  }
  s.push(step('Todo encendido con dimmer en 0', 4, (o) => { o[C.dim] = 0; set(o, C.strip, 255, 0, 0); set(o, C.ball, 0, 255, 0, 0); o[C.laserR] = 255; o[C.gold] = 255; }));
  for (const v of [5, 128, 255]) s.push(step(`Estrobo ${v}`, 3, (o) => { o[C.strobe] = v; }));
  for (let k = 0; k < 30; k++) {
    const v = 5 + Math.round(((k + 0.5) * 250) / 30);
    s.push(step(`Efecto de tiras ${v}`, 6, (o) => { dark(o); set(o, C.strip, 255, 0, 0); o[C.stripFx] = v; o[C.stripSpeed] = 150; }));
  }
  s.push(step('Fondo de tiras azul', 5, (o) => { dark(o); set(o, C.strip, 255, 0, 0); o[C.stripFx] = 9; o[C.stripSpeed] = 150; o[C.stripBg] = 40; }));
  return s;
}

export const SEQUENCES = {
  movimiento: { name: 'Video 1 · movimiento', steps: movimiento() },
  colores: { name: 'Video 2 · colores y tiras', steps: colores() },
};

// tres destellos dorados marcan el comienzo, para sincronizar el video
const LEAD = 3;
export const duration = (steps) => steps.reduce((t, s) => t + s.sec + (s.gap ? GAP : 0), LEAD);

/** Qué hay que enviar `t` segundos después de partir. Devuelve null al terminar. */
export function frameAt(steps, t) {
  if (t < LEAD) {
    const o = base();
    o[C.beam + 3] = 0; o[C.dim] = 0;
    if (t < 1.8 && t % 0.6 < 0.3) { o[C.dim] = 255; o[C.gold] = 255; }
    return { index: -1, label: 'Marca de inicio', values: o };
  }
  let at = LEAD;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.gap) {
      if (t < at + GAP) { const o = s.values.slice(); o[C.dim] = 0; o[C.strobe] = o[C.gold] = o[C.laserR] = o[C.laserG] = 0; o[C.stripFx] = 0; for (const p of ['beam', 'strip', 'ball']) MODES[31].clearColor(o, p); return { index: i, label: s.label, values: o }; }
      at += GAP;
    }
    if (t < at + s.sec) return { index: i, label: s.label, values: s.values };
    at += s.sec;
  }
  return null;
}
