import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQuality } from '../../js/render/quality.js';

// fps pode ser um número ou depender do nível atual, como num aparelho real.
function feed(q, fps, seconds) {
  let level = q.sample(1 / 60);
  for (let t = 0; t < seconds;) {
    const dt = 1 / (typeof fps === 'function' ? fps(level) : fps);
    level = q.sample(dt);
    t += dt;
  }
  return level;
}

test('desce um nível após 2 s de lentidão e outro se ainda precisar', () => {
  const q = createQuality();
  const phone = (level) => [25, 35, 58][level];
  assert.equal(feed(q, 60, 5), 0);
  assert.equal(feed(q, phone, 1.8), 0);
  assert.equal(feed(q, phone, 0.6), 1);
  assert.equal(feed(q, phone, 3), 2);
  assert.equal(feed(q, phone, 30), 2);
});

test('um engasgo isolado não conta e o nível que resolveu é mantido', () => {
  const q = createQuality();
  feed(q, 60, 1);
  q.sample(0.5);
  assert.equal(feed(q, 60, 5), 0);
  assert.equal(feed(q, (level) => [30, 60, 60][level], 30), 1);
});

test('aparelho limitado a 30 quadros não fica borrado à toa', () => {
  const q = createQuality();
  assert.equal(feed(q, 30, 12), 0);
  assert.equal(feed(q, 30, 60), 0);
});
