import test from 'node:test';
import assert from 'node:assert/strict';
import { Analyzer, HOP } from '../src/audio/dsp.js';
import { synthTrack, DEMO_PARTS } from '../src/audio/demo.js';
import { Engine } from '../src/show/engine.js';
import { CH } from '../src/fixture/piratesix.js';

const sr = 48000;
function run(bpm, live = {}) {
  const audio = synthTrack(sr, bpm), an = new Analyzer(sr), eng = new Engine(live, { seed: 7, fps: an.fps });
  const log = [];
  for (let i = 0; i < audio.length; i += HOP) {
    for (const f of an.push(audio.subarray(i, i + HOP))) {
      eng.feed(f);
      log.push({ t: f.t, sec: eng.sections.name, out: Array.from(eng.frame()), bpm: eng.tracker.bpm });
    }
  }
  const beat = 60 / bpm;
  let b = 0;
  const parts = DEMO_PARTS.map(([name, len]) => { const p = { name, from: b * beat, to: (b + len) * beat }; b += len; return p; });
  return { log, parts, beat, eng };
}
const during = (log, from, to) => log.filter((x) => x.t >= from && x.t < to);
const avg = (rows, i) => rows.reduce((s, r) => s + r.out[i], 0) / rows.length;

for (const bpm of [130, 143, 155]) {
  test(`${bpm} BPM: tempo, breaks y drops`, () => {
    const { log, parts, beat } = run(bpm);
    assert.ok(Math.abs(log.at(-1).bpm - bpm) < 1, `bpm ${log.at(-1).bpm}`);
    const drops = log.filter((x, i) => x.sec === 'drop' && log[i - 1].sec !== 'drop').map((x) => x.t);
    const real = parts.filter((p) => p.name === 'drop').map((p) => p.from);
    assert.equal(drops.length, real.length);
    drops.forEach((t, i) => assert.ok(t - real[i] > -0.02 && t - real[i] < 0.08, `drop ${i} con ${((t - real[i]) * 1000).toFixed(0)} ms`));
    for (const p of parts.filter((p) => p.name === 'break')) {
      const rows = during(log, p.from + 7 * beat, p.to - 0.1);
      assert.ok(rows.every((r) => r.sec === 'break' || r.sec === 'subida'), 'el break se mantiene');
    }
  });
}

test('el tempo se mide bien con audio de 44.100 Hz', () => {
  const rate = 44100, audio = synthTrack(rate, 140, [['groove', 48]]), an = new Analyzer(rate), eng = new Engine({}, { seed: 7 });
  eng.resetAudio(an.fps); // como en la app: el motor parte asumiendo 48.000 Hz
  for (let i = 0; i < audio.length; i += HOP) for (const f of an.push(audio.subarray(i, i + HOP))) eng.feed(f);
  assert.ok(Math.abs(eng.tracker.bpm - 140) < 1, `bpm ${eng.tracker.bpm}`);
});

test('el break queda cada vez más oscuro y el drop explota', () => {
  const { log, parts, beat } = run(140);
  const br = parts.filter((p) => p.name === 'break')[1], drop = parts.filter((p) => p.name === 'drop')[1];
  const early = avg(during(log, br.from + 5 * beat, br.from + 10 * beat), CH.dim);
  const late = avg(during(log, br.to - 8 * beat, br.to), CH.dim);
  assert.ok(late < early * 0.6, `${early} → ${late}`);
  const boom = during(log, drop.from + 0.1, drop.from + beat);
  assert.ok(boom.every((r) => r.out[CH.dim] === 255));
});

test('blackout, strobe, intensidad, manual y canales prohibidos', () => {
  const { eng, log } = run(143);
  assert.ok(log.every((r) => r.out[CH.macro] === 0 && r.out[CH.reset] === 0));
  eng.manual = { [CH.macro]: 230, [CH.reset]: 255, [CH.pan]: 33 };
  let o = eng.frame();
  assert.deepEqual([o[CH.macro], o[CH.reset], o[CH.pan]], [0, 0, 33]);
  eng.live.strobeHold = true;
  o = eng.frame();
  assert.equal(o[CH.dim], 255);
  assert.equal(o[CH.strobe], eng.live.strobeSpeed);
  eng.live.master = 0.5;
  assert.equal(eng.frame()[CH.dim], 128);
  eng.live.blackout = true;
  o = eng.frame();
  for (const i of [CH.dim, CH.strobe, CH.laserR, CH.laserG, CH.gold]) assert.equal(o[i], 0);
});

test('congelar mantiene la escena aunque siga la música', () => {
  const { eng } = run(143);
  const before = Array.from(eng.frame());
  eng.live.freeze = true;
  eng.intent = { ...eng.intent, pan: 9, dim: 9 };
  eng.apply();
  assert.deepEqual(Array.from(eng.output), before);
});

test('el estrobo automático nunca queda pegado, pero el que pides tú sí', () => {
  const eng = new Engine({ mode: 31 }, { seed: 7 });
  const prender = () => { let n = 0; for (let t = 0; t < 30; t += 0.02) { eng.t = t; if (eng.limitStrobe({ strobe: 200 }).strobe) n++; else break; } return n * 0.02; };
  const seguidos = prender();
  assert.ok(seguidos > 5 && seguidos < 8, `${seguidos} s`); // 16 golpes a 140 BPM = 6,9 s
  eng.director.trigger('torbellino', Infinity);
  assert.equal(eng.limitStrobe({ strobe: 200 }).strobe, 200);
});
