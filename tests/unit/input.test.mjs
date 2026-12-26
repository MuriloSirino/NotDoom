import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout } from '../../js/layout.js';
import { createInput } from '../../js/input.js';

const layout = computeLayout(844, 390, { top: 0, right: 0, bottom: 0, left: 0 });
const make = () => { const i = createInput(); i.setLayout(layout); return i; };
const center = (r) => [r.x + r.w / 2, r.y + r.h / 2];

test('três dedos funcionam juntos', () => {
  const i = make();
  i.down(1, 120, 250);
  i.move(1, 120, 180);
  i.down(2, 500, 150);
  i.move(2, 540, 150);
  i.down(3, ...center(layout.fire));
  const s = i.sample();
  assert.equal(s.forward, 1);
  assert(Math.abs(s.turn - 40 * 0.0065) < 1e-9);
  assert.equal(s.fire, true);
  i.up(2);
  const after = i.sample();
  assert.equal(after.forward, 1);
  assert.equal(after.fire, true);
  assert.equal(after.turn, 0, 'giro já foi usado');
});

test('arrastar a partir do tiro gira e continua atirando', () => {
  const i = make();
  const [x, y] = center(layout.fire);
  i.down(5, x, y);
  i.move(5, x - 100, y);
  const s = i.sample();
  assert.equal(s.fire, true);
  assert(Math.abs(s.turn + 0.65) < 1e-9);
  i.up(5);
  assert.equal(i.sample().fire, false);
});

test('toque curto no tiro entre dois quadros dispara uma vez', () => {
  const i = make();
  i.down(1, ...center(layout.fire));
  i.up(1);
  assert.equal(i.sample().fire, true);
  assert.equal(i.sample().fire, false);
});

test('trocar arma vale por um quadro', () => {
  const i = make();
  i.down(1, ...center(layout.weapon));
  assert.equal(i.sample().nextWeapon, true);
  assert.equal(i.sample().nextWeapon, false);
});

test('alavanca tem zona morta e limite', () => {
  const i = make();
  i.down(1, 200, 200);
  i.move(1, 204, 200);
  assert.equal(i.sample().strafe, 0);
  i.move(1, 500, 200);
  assert.equal(i.sample().strafe, 1);
  assert.equal(i.sample().forward, 0);
  i.up(1);
  assert.equal(i.sample().strafe, 0);
});

test('soltar tudo zera o estado e a sensibilidade muda o giro', () => {
  const i = make();
  i.down(1, 120, 250); i.move(1, 120, 180);
  i.down(2, ...center(layout.fire)); i.move(2, 700, 100);
  i.releaseAll();
  assert.deepEqual(i.sample(), { forward: 0, strafe: 0, turn: 0, fire: false, nextWeapon: false });
  i.move(1, 300, 300);
  assert.equal(i.sample().forward, 0);
  i.setSensitivity(2);
  i.down(4, 500, 150); i.move(4, 510, 150);
  assert(Math.abs(i.sample().turn - 0.09) < 1e-9);
});
