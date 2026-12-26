import { AMMO_MAX, ENEMIES, ITEMS, PLAYER, WEAPONS, WEAPON_ORDER } from './defs.js';

const MAX_ASSIST = (4 * Math.PI) / 180;

export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function newPlayer() {
  return {
    x: 0, y: 0, angle: 0, r: PLAYER.r, hp: 100, armor: 0, weapon: 'pistol', owned: ['pistol'],
    ammo: { shells: 0, cells: 0 }, keys: [], cooldown: 0,
  };
}

export function damagePlayer(player, n) {
  const absorbed = Math.min(player.armor, Math.floor(n / 2));
  player.armor -= absorbed;
  player.hp = Math.max(0, player.hp - (n - absorbed));
}

const hasAmmo = (player, weapon) => {
  const { ammo } = WEAPONS[weapon];
  return !ammo || player.ammo[ammo] > 0;
};

export function cycleWeapon(player) {
  const from = WEAPON_ORDER.indexOf(player.weapon);
  for (let i = 1; i <= WEAPON_ORDER.length; i++) {
    const w = WEAPON_ORDER[(from + i) % WEAPON_ORDER.length];
    if (player.owned.includes(w) && hasAmmo(player, w)) { player.weapon = w; return; }
  }
}

// Corrige a mira em até 4° na direção do inimigo visível mais próximo do centro.
export function aimAssist(player, enemies, world) {
  let best = 0;
  let bestDiff = Infinity;
  for (const e of enemies) {
    if (e.mode === 'dead') continue;
    const dist = Math.hypot(e.x - player.x, e.y - player.y);
    const diff = wrapAngle(Math.atan2(e.y - player.y, e.x - player.x) - player.angle);
    const tolerance = MAX_ASSIST + Math.atan2(e.r, dist);
    if (Math.abs(diff) > tolerance || Math.abs(diff) >= bestDiff) continue;
    if (!world.lineOfSight(player.x, player.y, e.x, e.y)) continue;
    bestDiff = Math.abs(diff);
    best = Math.max(-MAX_ASSIST, Math.min(MAX_ASSIST, diff));
  }
  return player.angle + best;
}

export function hurtEnemy(state, enemy, damage, rng) {
  // O chefe só pode ser ferido depois que a luta começa.
  if (enemy.mode === 'dead' || (enemy.mode === 'sleep' && ENEMIES[enemy.type].boss)) return;
  enemy.hp -= damage;
  enemy.flash = 0.12;
  if (enemy.mode === 'sleep') enemy.mode = 'chase';
  if (enemy.hp > 0) {
    state.events.push({ type: 'hit', x: enemy.x, y: enemy.y, enemy: enemy.type, id: enemy.id });
    return;
  }
  enemy.hp = 0;
  enemy.mode = 'dead';
  enemy.deadTime = 0;
  state.score += ENEMIES[enemy.type].points;
  state.events.push({ type: 'kill', x: enemy.x, y: enemy.y, enemy: enemy.type, id: enemy.id });
  if (rng() < 0.3) {
    const options = ['health', 'shells', ...(state.player.owned.includes('plasma') ? ['cells'] : ['armor'])];
    const type = options[Math.floor(rng() * options.length)];
    state.items.push({ id: `drop_${state.drops++}`, type, x: enemy.x, y: enemy.y, drop: true });
  }
}

function hitscan(state, world, angle, damage, rng) {
  const { player } = state;
  const wall = world.raycast(player.x, player.y, angle, 40);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let target = null;
  let nearest = wall.dist;
  for (const e of state.enemies) {
    if (e.mode === 'dead') continue;
    const along = (e.x - player.x) * dx + (e.y - player.y) * dy;
    const across = Math.abs((e.x - player.x) * dy - (e.y - player.y) * dx);
    if (along > 0 && along < nearest && across < e.r) { nearest = along; target = e; }
  }
  if (target) hurtEnemy(state, target, damage, rng);
  else state.events.push({ type: 'spark', x: wall.x - dx * 0.05, y: wall.y - dy * 0.05 });
}

export function fire(state, world, rng) {
  const { player } = state;
  if (player.cooldown > 0) return;
  if (!hasAmmo(player, player.weapon)) player.weapon = 'pistol';
  const name = player.weapon;
  const w = WEAPONS[name];
  if (w.ammo) player.ammo[w.ammo]--;
  player.cooldown = w.interval;
  const aim = aimAssist(player, state.enemies, world);
  state.events.push({ type: 'shot', weapon: name, x: player.x, y: player.y });
  for (let i = 0; i < w.pellets; i++) {
    const angle = aim + (rng() - 0.5) * 2 * w.spread;
    if (w.projectile) {
      state.projectiles.push({
        x: player.x, y: player.y, vx: Math.cos(angle) * w.projectile, vy: Math.sin(angle) * w.projectile,
        owner: 'player', kind: 'plasma', damage: w.damage, life: 3,
      });
    } else hitscan(state, world, angle, w.damage, rng);
  }
  if (!hasAmmo(player, name)) player.weapon = 'pistol';
}

const addAmmo = (player, kind, amount) => {
  if (player.ammo[kind] >= AMMO_MAX[kind]) return false;
  player.ammo[kind] = Math.min(AMMO_MAX[kind], player.ammo[kind] + amount);
  return true;
};

// Devolve false quando o item não serviria para nada e deve continuar no chão.
export function applyItem(player, type) {
  if (type.startsWith('key_')) { player.keys.push(type.slice(4)); return true; }
  const { ammo, amount } = ITEMS[type];
  if (type in AMMO_MAX) return addAmmo(player, type, amount);
  if (type in WEAPONS) {
    const isNew = !player.owned.includes(type);
    if (isNew) { player.owned.push(type); player.weapon = type; }
    return addAmmo(player, ammo, amount) || isNew;
  }
  const [stat, max] = type === 'health' ? ['hp', PLAYER.maxHp] : ['armor', PLAYER.maxArmor];
  if (player[stat] >= max) return false;
  player[stat] = Math.min(max, player[stat] + amount);
  return true;
}
