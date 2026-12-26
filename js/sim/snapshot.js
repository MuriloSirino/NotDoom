import { WEAPONS } from './defs.js';
import { SIZE, buildMap, idx } from './map.js';

export const VERSION = 1;
const map = buildMap();
const LISTS = {
  secrets: map.secrets, cleared: map.arenas, visited: map.arenas, killed: map.enemies, taken: map.items, opened: map.doors,
};

function packBits(bits) {
  let out = '';
  for (let i = 0; i < bits.length; i += 4) out += (bits[i] | (bits[i + 1] << 1) | (bits[i + 2] << 2) | (bits[i + 3] << 3)).toString(16);
  return out;
}
const unpackBits = (hex) => Uint8Array.from({ length: hex.length * 4 }, (_, i) => (parseInt(hex[i >> 2], 16) >> (i & 3)) & 1);

// Guarda só preferências: não há campanha em andamento.
export const emptySave = (sens) => ({ v: VERSION, sens, run: null });

export function toSnapshot(game, sens) {
  const { player, score, time, revealed } = game.state;
  const { x, y, angle, hp, armor, weapon, owned, ammo, keys } = player;
  const run = { player: { x, y, angle, hp, armor, weapon, owned: [...owned], ammo: { ...ammo }, keys: [...keys] }, score, time, revealed: packBits(revealed) };
  for (const key of Object.keys(LISTS)) run[key] = [...game.state[key]];
  return { v: VERSION, sens, run };
}

const num = (v, min, max) => typeof v === 'number' && v >= min && v <= max;
const subset = (list, allowed) => Array.isArray(list) && list.every((v) => allowed.includes(v));

function validRun(run) {
  const p = run?.player;
  if (!p || !num(p.x, 0, SIZE - 0.01) || !num(p.y, 0, SIZE - 0.01) || !num(p.angle, -10, 10)) return false;
  if (map.cells[idx(p.x, p.y)] === 1) return false;
  if (!num(p.hp, 0, 100) || !num(p.armor, 0, 100) || !num(p.ammo?.shells, 0, 60) || !num(p.ammo?.cells, 0, 240)) return false;
  if (!subset(p.owned, Object.keys(WEAPONS)) || !p.owned.includes('pistol') || !p.owned.includes(p.weapon)) return false;
  if (!subset(p.keys, ['red', 'blue', 'yellow'])) return false;
  if (!num(run.score, 0, 1e9) || !num(run.time, 0, 1e9)) return false;
  if (typeof run.revealed !== 'string' || !/^[0-9a-f]{1024}$/.test(run.revealed)) return false;
  return Object.entries(LISTS).every(([key, all]) => subset(run[key], all.map((e) => e.id)));
}

export function readSnapshot(raw) {
  if (raw === null || raw === undefined) return { ok: true, snapshot: null, sens: 1 };
  if (typeof raw === 'object' && num(raw.v, VERSION + 1, Infinity)) return { ok: false, reason: 'newer' };
  if (typeof raw !== 'object' || raw.v !== VERSION || (raw.run !== null && !validRun(raw.run))) return { ok: false, reason: 'corrupt' };
  const sens = [0, 1, 2].includes(raw.sens) ? raw.sens : 1;
  if (!raw.run) return { ok: true, snapshot: null, sens };
  const run = structuredClone(raw.run);
  return { ok: true, snapshot: { ...run, revealed: unpackBits(run.revealed) }, sens };
}
