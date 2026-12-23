// El catálogo: cada momento encuentra escena, no se repite la anterior y lo puesto a mano manda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, MOMENTS, Director, scenesFor, renderScene } from '../src/show/catalogo.js';
import { PALETTES } from '../src/show/looks.js';

const vivo = (d, pos, section, beats, extra = {}) => d.update({ pos, listening: true, section, beats, catalog: {}, automatic: true, ...extra });

test('cada momento tiene al menos una escena y todas entregan valores válidos', () => {
  for (const m of Object.keys(MOMENTS)) assert.ok(scenesFor(m, {}).length, m);
  for (const key of Object.keys(SCENES)) for (let u = 0; u < 33; u += 0.25) {
    const s = renderScene(key, u, PALETTES.rojo, u);
    for (const v of [s.pan, s.dim, s.strobe, s.gold]) assert.ok(v >= 0 && v <= 255, `${key} ${u}: ${v}`);
    assert.equal(s.heads.length, 6, key);
  }
});

test('en el groove rota cada 32 golpes sin repetir, y el drop entra al tiro', () => {
  let n = 0;
  const d = new Director(() => (n = (n + 0.37) % 1));
  let previa = vivo(d, 0, 'groove', 0).key;
  assert.equal(vivo(d, 31, 'groove', 31).key, previa);
  for (let pos = 32; pos <= 320; pos += 32) {
    const { key } = vivo(d, pos, 'groove', 8);
    assert.notEqual(key, previa);
    previa = key;
  }
  assert.equal(vivo(d, 321, 'drop', 0).key, 'explosion');
  assert.ok(scenesFor('dropSigue', {}).includes(vivo(d, 329, 'drop', 8).key));
});

test('una escena a mano manda y al terminar vuelve el automático', () => {
  const d = new Director(() => 0);
  d.trigger('corte');
  assert.equal(vivo(d, 100, 'groove', 0).key, 'corte');
  assert.equal(vivo(d, 107, 'groove', 7).key, 'corte');
  assert.notEqual(vivo(d, 108, 'groove', 8).key, 'corte');
  d.trigger('reloj', Infinity);
  assert.equal(vivo(d, 500, 'break', 3, { automatic: false }).key, 'reloj');
});

test('una escena sin momentos no entra sola', () => {
  const catalog = { brasa: { stars: 3, moments: [] } };
  assert.ok(!scenesFor('intro', catalog).includes('brasa'));
});

test('el acento de frase pasa por encima y vuelve la misma escena', () => {
  const d = new Director(() => 0);
  vivo(d, 40, 'groove', 40);
  assert.equal(vivo(d, 64, 'groove', 64).key, 'estrella');
  const base = d.auto.key; // lo que quedó debajo del acento
  assert.notEqual(base, 'estrella');
  assert.equal(vivo(d, 69, 'groove', 69).key, base);
});
