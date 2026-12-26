import { SIZE, idx } from './map.js';

const DOOR_TIME = 0.35;
const PASSABLE = 0.8;
const FAR = 65535;

export function createWorld(map) {
  const doorState = new Map(map.doors.map((d) => {
    const open = d.kind === 'arena' ? 1 : 0;
    return [d.id, { open, target: open, locked: false }];
  }));
  const doorAt = new Map(map.doors.map((d) => [idx(d.x, d.y), d]));

  function isSolid(x, y) {
    if (!(x >= 0 && y >= 0 && x < SIZE && y < SIZE)) return true;
    const cell = map.cells[idx(x, y)];
    if (cell === 0) return false;
    return cell === 1 || doorState.get(doorAt.get(idx(x, y)).id).open < PASSABLE;
  }

  // Empurra o círculo para fora de cada bloco sólido que ele toca.
  function resolve(b) {
    for (let pass = 0; pass < 3; pass++) {
      let touched = false;
      for (let cy = Math.floor(b.y - b.r); cy <= Math.floor(b.y + b.r); cy++) {
        for (let cx = Math.floor(b.x - b.r); cx <= Math.floor(b.x + b.r); cx++) {
          if (!isSolid(cx + 0.5, cy + 0.5)) continue;
          const nx = Math.max(cx, Math.min(b.x, cx + 1));
          const ny = Math.max(cy, Math.min(b.y, cy + 1));
          const dx = b.x - nx;
          const dy = b.y - ny;
          const d = Math.hypot(dx, dy);
          if (d >= b.r - 1e-9 || d === 0) continue;
          b.x += (dx / d) * (b.r - d);
          b.y += (dy / d) * (b.r - d);
          touched = true;
        }
      }
      if (!touched) return;
    }
  }

  function move(b, dx, dy) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (b.r * 0.8)));
    for (let i = 0; i < steps; i++) {
      const x = b.x;
      const y = b.y;
      b.x += dx / steps;
      b.y += dy / steps;
      resolve(b);
      if (isSolid(b.x, b.y)) { b.x = x; b.y = y; return; }
    }
  }

  const blocksDoor = (d, b) => Math.abs(b.x - d.x - 0.5) < 0.5 + b.r && Math.abs(b.y - d.y - 0.5) < 0.5 + b.r;

  function stepDoors(dt, bodies) {
    for (const d of map.doors) {
      const s = doorState.get(d.id);
      if (s.open === s.target) continue;
      if (s.target === 0 && bodies.some((b) => blocksDoor(d, b))) { s.open = 1; continue; }
      const delta = dt / DOOR_TIME;
      s.open = s.target > s.open ? Math.min(1, s.open + delta) : Math.max(0, s.open - delta);
    }
  }

  function raycast(x, y, angle, max) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let cx = Math.floor(x);
    let cy = Math.floor(y);
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    const stepX = Math.abs(1 / dx);
    const stepY = Math.abs(1 / dy);
    let tx = dx === 0 ? Infinity : (sx > 0 ? cx + 1 - x : x - cx) * stepX;
    let ty = dy === 0 ? Infinity : (sy > 0 ? cy + 1 - y : y - cy) * stepY;
    let dist = 0;
    while (!isSolid(cx + 0.5, cy + 0.5)) {
      if (tx < ty) { dist = tx; tx += stepX; cx += sx; } else { dist = ty; ty += stepY; cy += sy; }
      if (dist >= max) { dist = max; break; }
    }
    return { dist, x: x + dx * dist, y: y + dy * dist };
  }

  function lineOfSight(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    return raycast(x0, y0, Math.atan2(y1 - y0, x1 - x0), d).dist >= d - 1e-9;
  }

  // passDoor permite traçar rota atravessando portas fechadas (seta de objetivo).
  function flowField(tx, ty, passDoor = () => false) {
    const field = new Uint16Array(SIZE * SIZE).fill(FAR);
    const start = idx(tx, ty);
    const queue = [start];
    field[start] = 0;
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q];
      for (const n of [c - 1, c + 1, c - SIZE, c + SIZE]) {
        if (n < 0 || n >= field.length || field[n] !== FAR) continue;
        const x = (n % SIZE) + 0.5;
        const y = Math.floor(n / SIZE) + 0.5;
        if (isSolid(x, y) && !(map.cells[n] === 2 && passDoor(doorAt.get(n)))) continue;
        field[n] = field[c] + 1;
        queue.push(n);
      }
    }
    return field;
  }

  function nextStep(field, x, y) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const at = (i, j) => (i < 0 || j < 0 || i >= SIZE || j >= SIZE ? FAR : field[j * SIZE + i]);
    let best = at(cx, cy);
    if (best === FAR) return null;
    if (best === 0) return { x: cx + 0.5, y: cy + 0.5 };
    let step = null;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const v = at(cx + i, cy + j);
        if (v >= best) continue;
        if (i && j && (at(cx + i, cy) === FAR || at(cx, cy + j) === FAR)) continue;
        best = v;
        step = { x: cx + i + 0.5, y: cy + j + 0.5 };
      }
    }
    return step;
  }

  return {
    map, doorState, doorAt, isSolid, move, stepDoors, raycast, lineOfSight, flowField, nextStep,
    requestOpen(id) { doorState.get(id).target = 1; },
    requestClose(id) { doorState.get(id).target = 0; },
  };
}
