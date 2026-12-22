// Mide el tempo contra el BPM que trae el nombre del archivo y resume las secciones detectadas.
//   node tools/probar-masters.mjs "archivo_CLUB_145_4A.wav" ...
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { Analyzer, HOP } from '../src/audio/dsp.js';
import { BeatTracker } from '../src/show/tempo.js';
import { SectionTracker } from '../src/show/sections.js';

const sr = 48000;
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
for (const file of process.argv.slice(2)) {
  const truth = +(basename(file).match(/_(\d{2,3})_\d{1,2}[AB]\.\w+$/)?.[1] ?? 0);
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 29 });
  const audio = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const an = new Analyzer(sr), bt = new BeatTracker(an.fps), st = new SectionTracker();
  const bpms = [], ev = [];
  for (let i = 0; i < audio.length; i += HOP) {
    for (const f of an.push(audio.subarray(i, i + HOP))) {
      for (const b of bt.push(f.t, f.fluxAll, f.fluxLow)) st.beat(b);
      for (const e of st.frame(f, bt.bpm)) ev.push(`${fmt(f.t)} ${e.type}`);
      if (bt.bpm) bpms.push(bt.bpm);
    }
  }
  const ok = bpms.filter((b) => Math.abs(b - truth) <= 1).length / (bpms.length || 1);
  const med = [...bpms].sort((a, b) => a - b)[bpms.length >> 1] ?? 0;
  console.log(`${basename(file).slice(0, 44).padEnd(44)} real ${truth}  medido ${med.toFixed(1)}  dentro de ±1: ${(ok * 100).toFixed(0)}%  (${fmt(audio.length / sr)})`);
  console.log('   ', ev.slice(1).join(' · '));
}
