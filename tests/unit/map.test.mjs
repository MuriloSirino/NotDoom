import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, idx, reachable } from '../../js/sim/map.js';

const map = buildMap();
const base = ['common', 'arena', 'secret'];
const reach = (...kinds) => reachable(map, new Set([...base, ...kinds]));
const keyCell = (color) => {
  const item = map.items.find((i) => i.type === 'key_' + color);
  return idx(item.x, item.y);
};

test('chaves só são alcançáveis na ordem certa', () => {
  assert(reach().has(keyCell('red')));
  assert(!reach().has(keyCell('blue')));
  assert(reach('red').has(keyCell('blue')));
  assert(!reach('red').has(keyCell('yellow')));
  assert(reach('red', 'blue').has(keyCell('yellow')));
  const boss = map.arenas.find((a) => a.area === 4 && a.main);
  const cell = idx(boss.x + 1, boss.y + 1);
  assert(!reach('red', 'blue').has(cell));
  assert(reach('red', 'blue', 'yellow').has(cell));
});

test('tudo é alcançável no fim e está em chão livre', () => {
  const all = reach('red', 'blue', 'yellow', 'shortcut');
  const spawns = map.arenas.flatMap((a) => a.wave?.spawns ?? []);
  for (const e of [...map.items, ...map.enemies, ...map.secrets, ...spawns, map.start]) {
    assert.equal(map.cells[idx(e.x, e.y)], 0, `chão em ${JSON.stringify(e)}`);
    assert(all.has(idx(e.x, e.y)), `alcança ${JSON.stringify(e)}`);
  }
  map.cells.forEach((c, i) => { if (c !== 1) assert(all.has(i), `célula ${i % 64},${i >> 6} isolada`); });
});

test('conteúdo mínimo de cada área', () => {
  for (const area of [1, 2, 3]) {
    const arenas = map.arenas.filter((a) => a.area === area);
    assert(arenas.length >= 5 && arenas.length <= 7);
    const secrets = map.secrets.filter((s) => map.areas[idx(s.x, s.y)] === area);
    assert.equal(secrets.length, 2);
  }
  for (const list of [map.doors, map.arenas, map.items, map.enemies, map.secrets]) {
    assert.equal(new Set(list.map((e) => e.id)).size, list.length);
  }
  const areaOf = (type) => {
    const i = map.items.find((it) => it.type === type);
    return map.areas[idx(i.x, i.y)];
  };
  assert.equal(areaOf('shotgun'), 1);
  assert.equal(areaOf('plasma'), 2);
  assert(map.enemies.length >= 90 && map.enemies.length <= 120, `inimigos: ${map.enemies.length}`);
  for (let i = 0; i < 64; i++) {
    for (const c of [idx(i, 0), idx(i, 63), idx(0, i), idx(63, i)]) assert.equal(map.cells[c], 1);
  }
});

test('arenas de chave têm onda, portas e atalho', () => {
  const waves = map.arenas.filter((a) => a.wave);
  assert.deepEqual(waves.map((a) => [a.area, a.wave.key, a.wave.spawns.length]),
    [[1, 'red', 12], [2, 'blue', 16], [3, 'yellow', 20]]);
  for (const a of waves) {
    assert.equal(map.doors.find((d) => d.id === a.shortcutId).kind, 'shortcut');
    assert(a.doorIds.length >= 1);
    for (const id of a.doorIds) assert.equal(map.doors.find((d) => d.id === id).kind, 'arena');
  }
});

test('cada porta fica num vão entre duas paredes', () => {
  for (const d of map.doors) {
    assert.equal(map.cells[idx(d.x, d.y)], 2);
    const wall = (x, y) => map.cells[idx(x, y)] === 1;
    const h = wall(d.x - 1, d.y) && wall(d.x + 1, d.y);
    const v = wall(d.x, d.y - 1) && wall(d.x, d.y + 1);
    assert(h !== v, `porta ${d.id}`);
  }
});

test('atalho vencido não fura a ordem das chaves', () => {
  const only = (openShortcut, kinds) => {
    const m = { ...map, doors: map.doors.map((d) => (d.kind === 'shortcut' && d.id !== openShortcut ? { ...d, kind: 'closed' } : d)) };
    return reachable(m, new Set([...base, 'shortcut', ...kinds]));
  };
  const [red, blue] = map.arenas.filter((a) => a.wave);
  assert(!only(red.shortcutId, []).has(keyCell('blue')));
  assert(!only(blue.shortcutId, ['red']).has(keyCell('yellow')));
});
