import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQuality } from '../../js/render/quality.js';

const feed = (q, fps, seconds) => { let level; for (let i = 0; i < fps * seconds; i++) level = q.sample(1 / fps); return level; };

test('desce um nível após 2 s de lentidão e outro depois de mais 2 s', () => {
  const q = createQuality();
  assert.equal(feed(q, 60, 5), 0);
  assert.equal(feed(q, 30, 1.8), 0);
  assert.equal(feed(q, 30, 0.4), 1);
  assert.equal(feed(q, 30, 2.4), 2);
  assert.equal(feed(q, 20, 10), 2);
});

test('um engasgo isolado não conta e o nível nunca sobe', () => {
  const q = createQuality();
  feed(q, 60, 1);
  q.sample(0.5);
  assert.equal(feed(q, 60, 5), 0);
  feed(q, 30, 2.4);
  assert.equal(feed(q, 60, 30), 1);
});
