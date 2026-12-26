import { ARENAS, LINKS, SECRETS, START } from './mapdata.js';

export const SIZE = 64;
export const idx = (x, y) => Math.floor(y) * SIZE + Math.floor(x);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fill(grid, [x, y, w, h], value) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) grid[idx(i, j)] = value;
}

// O resultado é sempre igual: os saves guardam ids, então nada aqui pode depender do acaso.
export function buildMap() {
  const cells = new Uint8Array(SIZE * SIZE).fill(1);
  const areas = new Uint8Array(SIZE * SIZE);
  const map = { size: SIZE, cells, areas, start: { ...START }, doors: [], arenas: [], items: [], enemies: [], secrets: [] };
  const used = new Set([idx(START.x, START.y)]);

  const carve = (rect, area) => { fill(cells, rect, 0); fill(areas, rect, area); };
  const addDoor = (kind, x, y, id = `door_${x}_${y}`) => {
    cells[idx(x, y)] = 2;
    map.doors.push({ id, x, y, kind });
    return id;
  };

  for (const a of ARENAS) carve(a.rect, a.area);
  const arenaDoors = {};
  for (const link of LINKS) {
    carve(link.rect, link.area);
    if (!link.door) continue;
    const [kind, x, y, id] = link.door;
    // Estreita o corredor de 2 blocos para o vão de 1 bloco da porta.
    // Todo corredor tem 2 de largura; os horizontais são os que têm altura 2.
    const sideways = link.rect[3] === 2;
    cells[sideways ? idx(x, y + 1) : idx(x + 1, y)] = 1;
    const doorId = addDoor(kind, x, y, id);
    if (link.arena) (arenaDoors[link.arena] ??= []).push(doorId);
  }

  for (const a of ARENAS) for (const p of a.pillars) fill(cells, p, 1);

  SECRETS.forEach((s, n) => {
    carve(s.rect, s.area);
    areas[idx(...s.door)] = s.area;
    addDoor('secret', ...s.door);
    const [x, y, w, h] = s.rect;
    map.secrets.push({ id: `secret_${n}`, x: x + 0.5, y: y + 0.5 });
    s.loot.forEach((type, i) => {
      map.items.push({ id: `secret_${n}_${i}`, type, x: x + (i % w) + 0.5, y: y + (Math.floor(i / w) % h) + 0.5 });
    });
  });

  ARENAS.forEach((a, n) => {
    const [ax, ay, w, h] = a.rect;
    const rng = mulberry32(1000 + n);
    const scatter = () => {
      for (;;) {
        const x = ax + 1 + Math.floor(rng() * (w - 2));
        const y = ay + 1 + Math.floor(rng() * (h - 2));
        const nearStart = Math.hypot(x + 0.5 - START.x, y + 0.5 - START.y) < 4;
        if (cells[idx(x, y)] !== 0 || used.has(idx(x, y)) || nearStart) continue;
        used.add(idx(x, y));
        return { x: x + 0.5, y: y + 0.5 };
      }
    };
    const expand = (counts) => Object.entries(counts).flatMap(([type, count]) => Array(count).fill(type));

    (a.items ?? []).forEach(([type, x, y]) => {
      used.add(idx(x, y));
      map.items.push({ id: `${a.id}_${type}`, type, x, y });
    });
    (a.enemies ?? []).forEach(([type, x, y]) => {
      used.add(idx(x, y));
      map.enemies.push({ id: `${a.id}_${type}`, type, x, y });
    });
    a.loot.forEach((type, i) => map.items.push({ id: `${a.id}_i${i}`, type, ...scatter() }));
    expand(a.pop).forEach((type, i) => map.enemies.push({ id: `${a.id}_e${i}`, type, ...scatter() }));
    const wave = a.wave
      ? { key: a.wave.key, spawns: expand(a.wave.spawns).map((type) => ({ type, ...scatter() })) }
      : null;
    map.arenas.push({
      id: a.id, area: a.area, x: ax, y: ay, w, h, main: a.main, boss: !!a.boss, wave,
      doorIds: arenaDoors[a.id] ?? [], shortcutId: a.wave?.shortcut ?? null,
    });
  });
  return map;
}

export function reachable(map, openKinds) {
  const doors = new Map(map.doors.map((d) => [idx(d.x, d.y), d]));
  const seen = new Set([idx(map.start.x, map.start.y)]);
  for (const cell of seen) {
    for (const next of [cell - 1, cell + 1, cell - SIZE, cell + SIZE]) {
      if (seen.has(next) || map.cells[next] === 1) continue;
      if (map.cells[next] === 2 && !openKinds.has(doors.get(next).kind)) continue;
      seen.add(next);
    }
  }
  return seen;
}
