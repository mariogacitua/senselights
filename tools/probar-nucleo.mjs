// Corre el análisis sobre el tema sintético (o un archivo vía ffmpeg) e imprime tempo y secciones.
//   node tools/probar-nucleo.mjs [bpm]
//   node tools/probar-nucleo.mjs "ruta/al/tema.wav"
import { execFileSync } from 'node:child_process';
import { Analyzer, HOP } from '../src/audio/dsp.js';
import { synthTrack, DEMO_PARTS } from '../src/audio/demo.js';
import { BeatTracker } from '../src/show/tempo.js';
import { SectionTracker } from '../src/show/sections.js';

const sr = 48000, arg = process.argv[2] ?? '140';
let audio, truth = 0;
if (/^\d+(\.\d+)?$/.test(arg)) { truth = +arg; audio = synthTrack(sr, truth); }
else {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', arg, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 29 });
  audio = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
}
const an = new Analyzer(sr), bt = new BeatTracker(an.fps), st = new SectionTracker();
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const bpms = [], phase = [];
for (let i = 0; i < audio.length; i += HOP) {
  for (const f of an.push(audio.subarray(i, i + HOP))) {
    for (const b of bt.push(f.t, f.fluxAll, f.fluxLow)) {
      st.beat(b);
      if (truth && f.t > 12) { const P = 60 / truth, e = b.t - Math.round(b.t / P) * P; phase.push(e); }
    }
    for (const e of st.frame(f, bt.bpm)) console.log(fmt(f.t), e.type, e.strength ? e.strength.toFixed(2) : '', bt.bpm.toFixed(1));
    if (bt.bpm) bpms.push(bt.bpm);
  }
}
bpms.sort((a, b) => a - b); phase.sort((a, b) => a - b);
console.log('BPM mediana', bpms[bpms.length >> 1]?.toFixed(2), 'p5', bpms[Math.floor(bpms.length * 0.05)]?.toFixed(1), 'p95', bpms[Math.floor(bpms.length * 0.95)]?.toFixed(1));
if (truth) {
  console.log('error de fase ms: p10', (phase[Math.floor(phase.length * 0.1)] * 1000).toFixed(0), 'mediana', (phase[phase.length >> 1] * 1000).toFixed(0), 'p90', (phase[Math.floor(phase.length * 0.9)] * 1000).toFixed(0));
  let b = 0; console.log('Real:', DEMO_PARTS.map(([n, l]) => { const s = `${fmt((b * 60) / truth)} ${n}`; b += l; return s; }).join(' · '));
}
