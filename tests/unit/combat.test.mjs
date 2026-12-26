import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMap } from '../../js/sim/map.js';
import { createWorld } from '../../js/sim/world.js';
import { aimAssist, applyItem, cycleWeapon, damagePlayer, fire, hurtEnemy, newPlayer } from '../../js/sim/combat.js';
import { ENEMIES, WEAPONS } from '../../js/sim/defs.js';

const rad = (deg) => (deg * Math.PI) / 180;
const middle = () => 0.5; // sorteio central: tiro sem espalhar
const enemy = (x, y, type = 'crawler') => ({ id: `${type}${x}${y}`, type, x, y, r: ENEMIES[type].r, hp: ENEMIES[type].hp, mode: 'chase' });
function setup(enemies = []) {
  const player = { ...newPlayer(), x: 28.5, y: 34.5, angle: 0 };
  return { state: { player, enemies, projectiles: [], items: [], events: [], score: 0, drops: 0 }, world: createWorld(buildMap()) };
}

test('armadura absorve metade do dano', () => {
  const p = { hp: 100, armor: 100 };
  damagePlayer(p, 20);
  assert.deepEqual([p.hp, p.armor], [90, 90]);
  const q = { hp: 100, armor: 4 };
  damagePlayer(q, 20);
  assert.deepEqual([q.hp, q.armor], [84, 0]);
  damagePlayer(q, 999);
  assert.equal(q.hp, 0);
});

test('pistola acerta sem gastar munição e respeita o intervalo', () => {
  const { state, world } = setup([enemy(34.5, 34.5)]);
  fire(state, world, middle);
  fire(state, world, middle);
  assert.equal(state.enemies[0].hp, 30 - WEAPONS.pistol.damage);
  assert.deepEqual(state.player.ammo, { shells: 0, cells: 0 });
});

test('escopeta gasta um cartucho e solta vários projéteis', () => {
  const { state, world } = setup([enemy(30.5, 34.5, 'brute')]);
  Object.assign(state.player, { weapon: 'shotgun', owned: ['pistol', 'shotgun'], ammo: { shells: 2, cells: 0 } });
  fire(state, world, middle);
  assert.equal(state.player.ammo.shells, 1);
  assert.equal(state.enemies[0].hp, 180 - 88);
});

test('sem munição volta para a pistola', () => {
  const { state, world } = setup();
  Object.assign(state.player, { weapon: 'shotgun', owned: ['pistol', 'shotgun'], ammo: { shells: 1, cells: 0 } });
  fire(state, world, middle);
  assert.equal(state.player.weapon, 'pistol');
  assert.equal(state.player.ammo.shells, 0);
});

test('trocar pula arma sem munição', () => {
  const p = { weapon: 'pistol', owned: ['pistol', 'shotgun', 'plasma'], ammo: { shells: 0, cells: 9 } };
  cycleWeapon(p);
  assert.equal(p.weapon, 'plasma');
  cycleWeapon(p);
  assert.equal(p.weapon, 'pistol');
});

test('tiro não atravessa parede nem porta', () => {
  const { state, world } = setup([enemy(43.5, 34.5)]); // atrás da porta comum em 40,34
  fire(state, world, middle);
  assert.equal(state.enemies[0].hp, 30);
  const wall = setup([enemy(43.5, 36.5)]);
  wall.state.player.y = 36.5;
  fire(wall.state, wall.world, middle);
  assert.equal(wall.state.enemies[0].hp, 30);
});

test('ajuda de mira puxa só o que está perto do centro e visível', () => {
  const at = (deg) => enemy(28.5 + 8 * Math.cos(rad(deg)), 34.5 + 8 * Math.sin(rad(deg)));
  const { state, world } = setup();
  const near = aimAssist(state.player, [at(3)], world);
  assert(Math.abs(near - rad(3)) < 1e-6);
  assert.equal(aimAssist(state.player, [at(15)], world), 0);
  assert.equal(aimAssist(state.player, [enemy(44.5, 34.9)], world), 0);
  const angles = [at(7)].map((e) => aimAssist(state.player, [e], world));
  assert(Math.abs(angles[0]) <= rad(4) + 1e-9);
});

test('plasma cria projétil que se move para a frente', () => {
  const { state, world } = setup();
  Object.assign(state.player, { weapon: 'plasma', owned: ['pistol', 'plasma'], ammo: { shells: 0, cells: 5 } });
  fire(state, world, middle);
  assert.equal(state.player.ammo.cells, 4);
  const [p] = state.projectiles;
  assert.equal(p.owner, 'player');
  assert(Math.abs(p.vx - 14) < 1e-9 && Math.abs(p.vy) < 1e-9);
});

test('itens respeitam o limite', () => {
  const p = newPlayer();
  assert.equal(applyItem(p, 'health'), false);
  p.hp = 90;
  assert.equal(applyItem(p, 'health'), true);
  assert.equal(p.hp, 100);
  p.ammo.shells = 58;
  assert.equal(applyItem(p, 'shells'), true);
  assert.equal(p.ammo.shells, 60);
  assert.equal(applyItem(p, 'shells'), false);
  assert.equal(applyItem(p, 'cells'), true);
  assert.equal(p.ammo.cells, 40);
  assert.equal(applyItem(p, 'shotgun'), true);
  assert.equal(p.weapon, 'shotgun');
  assert.equal(applyItem(p, 'key_red'), true);
  assert.deepEqual(p.keys, ['red']);
});

test('matar dá os pontos de cada inimigo uma única vez', () => {
  const points = { crawler: 10, spitter: 20, watcher: 30, brute: 50, guardian: 500 };
  for (const [type, value] of Object.entries(points)) {
    const { state } = setup([enemy(30, 34.5, type)]);
    hurtEnemy(state, state.enemies[0], 99999, middle);
    hurtEnemy(state, state.enemies[0], 99999, middle);
    assert.equal(state.score, value);
    assert.equal(state.enemies[0].mode, 'dead');
    assert.equal(state.events.filter((e) => e.type === 'kill').length, 1);
  }
});
