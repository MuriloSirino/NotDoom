import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, idx } from '../../js/sim/map.js';
import { createWorld } from '../../js/sim/world.js';

const world = () => createWorld(buildMap());
const run = (w, seconds, bodies = []) => { for (let i = 0; i < seconds * 60; i++) w.stepDoors(1 / 60, bodies); };
const RED = { id: 'door_25_31', x: 25.5, y: 31.5 };

test('desliza na parede', () => {
  const w = world();
  const b = { x: 28, y: 27.5, r: 0.3 };
  w.move(b, 0.5, -0.5);
  assert(Math.abs(b.x - 28.5) < 1e-6, `x=${b.x}`);
  assert(b.y >= 27.3 - 1e-6 && b.y < 27.4);
});

test('não atravessa parede com passo enorme', () => {
  const w = world();
  const b = { x: 37, y: 28.5, r: 0.3 };
  w.move(b, 5, 0);
  assert(b.x <= 38.7 + 1e-6, `x=${b.x}`);
});

test('porta fechada bloqueia, aberta libera visão e movimento', () => {
  const w = world();
  assert(!w.lineOfSight(26.5, 31.5, 23.5, 31.5));
  const b = { x: 26.5, y: 31.5, r: 0.3 };
  w.move(b, -3, 0);
  assert(b.x >= 26.3 - 1e-6);
  w.requestOpen(RED.id);
  run(w, 0.5);
  assert.equal(w.doorState.get(RED.id).open, 1);
  assert(w.lineOfSight(26.5, 31.5, 23.5, 31.5));
  w.move(b, -3, 0);
  assert(Math.abs(b.x - 23.5) < 1e-6, `x=${b.x}`);
});

test('porta não fecha com corpo no vão', () => {
  const w = world();
  const body = { ...RED, r: 0.3 };
  w.requestOpen(RED.id);
  run(w, 0.5);
  w.requestClose(RED.id);
  run(w, 2, [body]);
  assert.equal(w.doorState.get(RED.id).open, 1);
  body.x = 24.6;
  run(w, 2, [body]);
  assert.equal(w.doorState.get(RED.id).open, 1, 'encostado no vão ainda segura');
  body.x = 23.5;
  run(w, 1, [body]);
  assert.equal(w.doorState.get(RED.id).open, 0);
});

test('caminho contorna paredes até o alvo sem cortar quina', () => {
  const w = world();
  for (const id of ['door_40_34', 'door_46_30']) w.requestOpen(id);
  run(w, 0.5);
  const field = w.flowField(28.5, 28.5);
  let at = { x: 49.5, y: 21.5 };
  for (let i = 0; i < 200 && Math.hypot(at.x - 28.5, at.y - 28.5) > 0.1; i++) {
    const next = w.nextStep(field, at.x, at.y);
    assert(next, 'há próximo passo');
    if (next.x !== at.x && next.y !== at.y) {
      assert(!w.isSolid(next.x, at.y) && !w.isSolid(at.x, next.y), 'cortou quina');
    }
    assert(!w.isSolid(next.x, next.y));
    at = next;
  }
  assert(Math.hypot(at.x - 28.5, at.y - 28.5) <= 0.1);
});

test('raio mede a distância até a parede', () => {
  const w = world();
  const hit = w.raycast(28.5, 34.5, Math.PI, 20);
  assert(Math.abs(hit.dist - 1.5) < 1e-6, `dist=${hit.dist}`);
  assert.equal(w.raycast(28.5, 34.5, 0, 3).dist, 3);
  assert(w.isSolid(-5, 3) && w.isSolid(3, 99), 'fora do mapa é sólido');
  assert.equal(w.map.cells[idx(28, 34)], 0);
});
