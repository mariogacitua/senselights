import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildFrame, HANDSHAKE, GOODBYE } from '../src/salida/ry.js';
import { MODES } from '../src/fixture/piratesix.js';
import { Engine } from '../src/show/engine.js';
import { SEQUENCES, frameAt, duration } from '../src/show/calibracion.js';

const ref = JSON.parse(readFileSync(new URL('./vectores-ry.json', import.meta.url)));

test('las tramas son idénticas a las de la versión Python que ya funciona', () => {
  for (const { code, sha256 } of ref.frames) {
    const frame = buildFrame(Uint8Array.from(ref.channels), code);
    assert.equal(createHash('sha256').update(frame).digest('hex'), sha256, `code ${code}`);
  }
  assert.deepEqual([...HANDSHAKE], ref.handshake);
  assert.deepEqual([...GOODBYE], ref.disconnect);
});

test('31 canales: cada cabeza, colores mezclados y controles en vivo', () => {
  const eng = new Engine({ mode: 31 }, { seed: 3 });
  eng.intent = { ...eng.rest(), dim: 200, beam: 'blanco', strip: 'blanco', ball: 'rojo', heads: [-90, -45, 0, 45, 90, 0] };
  let o = eng.frame(0);
  assert.equal(o.length, 31);
  assert.deepEqual([...o.slice(3, 9)], [191, 255, 128, 128, 64, 0]); // Y1…Y6 según lo medido
  assert.equal(o[2], 0);                                              // canal 3 en 0: si no, la luz ignora Y1…Y6
  assert.deepEqual([...o.slice(12, 16)], [0, 0, 0, 255]);
  assert.deepEqual([...o.slice(16, 19)], [255, 255, 255]);
  assert.deepEqual([...o.slice(22, 26)], [255, 0, 0, 0]);
  eng.live.strobeHold = true;
  o = eng.frame(0);
  assert.equal(o[10], 255); assert.equal(o[11], 200);
  eng.live.blackout = true;
  o = eng.frame(0);
  for (const i of [10, 11, 12, 13, 14, 15, 16, 17, 18, 22, 23, 24, 25, 26, 27, 28]) assert.equal(o[i], 0, `canal ${i + 1}`);
});

test('el modo se puede cambiar sin arrastrar canales a mano', () => {
  const eng = new Engine({}, { seed: 1 });
  eng.manual = { 3: 99 };
  eng.setMode(31);
  assert.equal(eng.frame(0).length, 31);
  assert.equal(Object.keys(eng.manual).length, 0);
});

test('calibración: nunca usa macro ni reset y tiene tiempos fijos', () => {
  for (const { steps } of Object.values(SEQUENCES)) {
    const total = duration(steps);
    for (let t = 0; t < total; t += 0.1) {
      const f = frameAt(steps, t);
      if (!f) continue;
      assert.equal(f.values.length, 31);
      assert.equal(f.values[MODES[31].ch.macro], 0);
      assert.equal(f.values[MODES[31].ch.reset], 0);
    }
    assert.equal(frameAt(steps, total + 0.01), null);
  }
});
