// Lo medido en la luz: que las definiciones estén completas y coherentes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Y_EFFECTS, yEffectOf, stripIndex } from '../src/fixture/piratesix.js';
import { PATTERNS, HEADS, LIMITS, headAngle } from '../src/fixture/movimientos.js';
import { RING_PATTERNS, SECTORS } from '../src/fixture/patrones-aros.js';
import { ringColors, strobeHz } from '../src/emulator/emulator.js';

test('los 12 efectos de movimiento cubren el canal 4 y se quedan dentro del recorrido', () => {
  assert.equal(Y_EFFECTS.length, 12);
  for (let v = 15; v <= 255; v++) assert.ok(PATTERNS[yEffectOf(v)?.[2]], `canal 4 = ${v}`);
  assert.equal(yEffectOf(14), null);
  for (const [, , key] of Y_EFFECTS) {
    for (const h of HEADS) for (let turns = 0; turns < 2; turns += 0.05) {
      const a = headAngle(h, key, 0, turns);
      assert.ok(a >= LIMITS[0] && a <= LIMITS[1], `${key}: ${a}`);
    }
  }
});

test('los 30 efectos de aros traen su patrón completo', () => {
  assert.equal(RING_PATTERNS.length, 30);
  RING_PATTERNS.forEach((p, k) => {
    assert.equal(stripIndex(p.v), k);
    assert.equal(Buffer.from(p.data, 'base64').length, p.n * 6 * SECTORS * (p.own ? 3 : 1), `aro ${p.v}`);
    for (const t of [0, 1.7, 9.9]) assert.equal(ringColors(p.v, t, [0, 255, 0], null).length, 6 * SECTORS);
  });
});

test('el estrobo va de medio destello a unos 10 por segundo', () => {
  assert.equal(strobeHz(0), 0);
  assert.ok(strobeHz(5) < 1 && strobeHz(200) === 10 && strobeHz(255) < 11);
});
