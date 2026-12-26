import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../js/sim/game.js';
import { emptySave, readSnapshot, toSnapshot } from '../../js/sim/snapshot.js';

const idle = { forward: 0, strafe: 0, turn: 0, fire: false, nextWeapon: false };
function advanced() {
  const g = createGame({});
  Object.assign(g.state.player, {
    x: 46.5, y: 41.5, angle: 1.25, hp: 77, armor: 33, weapon: 'plasma', owned: ['pistol', 'shotgun', 'plasma'],
    ammo: { shells: 21, cells: 90 }, keys: ['red'],
  });
  g.hurt(g.state.enemies[0], 1e6);
  g.state.opened.push('door_40_34');
  g.state.score = 340;
  g.state.enemies = g.state.enemies.map((e) => ({ ...e, mode: e.mode === 'dead' ? 'dead' : 'sleep' }));
  g.step(1 / 60, idle);
  return g;
}
const json = (v) => JSON.parse(JSON.stringify(v));

test('ida e volta preserva a campanha', () => {
  const a = advanced();
  const saved = json(toSnapshot(a, 2));
  assert(JSON.stringify(saved).length < 100000);
  const read = readSnapshot(saved);
  assert.equal(read.ok, true);
  assert.equal(read.sens, 2);
  const b = createGame({ snapshot: read.snapshot });
  assert.deepEqual(json(toSnapshot(b, 2)), saved);
  assert.equal(b.state.enemies.length, a.state.enemies.length - 1);
  assert.equal(b.world.doorState.get('door_40_34').open, 1);
  assert.equal(b.state.score, 340);
});

test('volta com vida e munição mínimas', () => {
  const g = advanced();
  Object.assign(g.state.player, { hp: 10, ammo: { shells: 0, cells: 0 } });
  const { player } = createGame({ snapshot: readSnapshot(json(toSnapshot(g, 1))).snapshot }).state;
  assert.equal(player.hp, 50);
  assert.deepEqual(player.ammo, { shells: 12, cells: 40 });
});

test('sem save ou só com preferências começa do zero', () => {
  assert.deepEqual(readSnapshot(null), { ok: true, snapshot: null, sens: 1 });
  assert.deepEqual(readSnapshot(json(emptySave(2))), { ok: true, snapshot: null, sens: 2 });
});

test('recusa save ilegível ou mais novo', () => {
  const good = json(toSnapshot(advanced(), 1));
  const corrupt = { ok: false, reason: 'corrupt' };
  const withRun = (changes) => ({ ...good, run: { ...good.run, ...changes } });
  assert.deepEqual(readSnapshot({ ...good, v: 2 }), { ok: false, reason: 'newer' });
  const { v, ...noVersion } = good;
  for (const bad of [
    noVersion, 'texto', 7, [], {}, withRun({ player: null }), withRun({ killed: null }), withRun({ killed: [5] }),
    withRun({ score: null }), withRun({ player: { ...good.run.player, x: null } }),
    withRun({ player: { ...good.run.player, x: 0.5, y: 0.5 } }), withRun({ player: { ...good.run.player, x: 900 } }),
    withRun({ player: { ...good.run.player, weapon: 'bazuca' } }), withRun({ player: { ...good.run.player, owned: ['x'] } }),
    withRun({ player: { ...good.run.player, ammo: {} } }), withRun({ revealed: 5 }),
  ]) assert.deepEqual(readSnapshot(bad), corrupt, JSON.stringify(bad)?.slice(0, 80));
});
