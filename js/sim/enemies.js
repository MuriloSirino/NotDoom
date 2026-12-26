import { damagePlayer } from './combat.js';
import { ENEMIES, MAX_ACTIVE } from './defs.js';

const SIGHT = 13;
const HEARING = 12;
const BOSS_ATTACKS = ['fan', 'charge', 'summon'];

export function makeEnemy(id, type, x, y, extra = {}) {
  const { r, hp } = ENEMIES[type];
  return { id, type, x, y, r, hp, mode: 'sleep', timer: 0, ...extra };
}

export const isAwake = (e) => e.mode !== 'sleep' && e.mode !== 'dead';

function hurtPlayer(ctx, amount, from) {
  damagePlayer(ctx.state.player, amount);
  ctx.state.events.push({ type: 'hurt', amount, x: from.x, y: from.y });
}

function shoot(ctx, e, angle, { kind, speed }, damage) {
  ctx.state.projectiles.push({
    x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, owner: 'enemy', kind, damage, life: 5,
  });
  ctx.state.events.push({ type: 'projectile', kind, x: e.x, y: e.y });
}

function walk(ctx, e, angle, speed, dt) {
  ctx.world.move(e, Math.cos(angle) * speed * dt, Math.sin(angle) * speed * dt);
}

function walkPath(ctx, e, speed, dt) {
  const next = ctx.world.nextStep(ctx.field, e.x, e.y);
  if (next) walk(ctx, e, Math.atan2(next.y - e.y, next.x - e.x), speed, dt);
}

function wake(ctx, e, dt, count) {
  if (count >= MAX_ACTIVE) return false;
  e.timer -= dt;
  const { player } = ctx.state;
  const near = Math.hypot(player.x - e.x, player.y - e.y);
  const heard = ctx.noise && near <= HEARING && ctx.pathDistance(e.x, e.y) <= HEARING;
  if (!heard) {
    if (e.timer > 0) return false;
    e.timer = 0.2;
    if (near > SIGHT || !ctx.world.lineOfSight(e.x, e.y, player.x, player.y)) return false;
  }
  e.mode = 'chase';
  e.timer = 0.2 + ctx.rng() * 0.4;
  ctx.state.events.push({ type: 'alert', enemy: e.type, x: e.x, y: e.y });
  return true;
}

function startWindup(ctx, e, def) {
  e.mode = 'windup';
  e.timer = def.windup;
  if (def.boss) {
    e.turn = (e.turn ?? -1) + 1;
    e.attack = BOSS_ATTACKS[e.turn % BOSS_ATTACKS.length];
  }
  ctx.state.events.push({ type: 'windup', enemy: e.type, attack: e.attack, x: e.x, y: e.y });
}

function chase(ctx, e, def, dt, dist, angle, sees) {
  e.timer -= dt;
  if (sees && e.timer <= 0 && dist <= def.range) { startWindup(ctx, e, def); return; }
  if (!sees) { walkPath(ctx, e, def.speed, dt); return; }
  if (def.keep && dist < def.keep) walk(ctx, e, angle + Math.PI, def.speed * 0.8, dt);
  else if (def.keep && dist < def.keep + 3) {
    // Anda de lado enquanto espera o próximo tiro.
    e.side ??= ctx.rng() < 0.5 ? 1 : -1;
    const { x, y } = e;
    walk(ctx, e, angle + (e.side * Math.PI) / 2, def.speed * 0.6, dt);
    if (Math.hypot(e.x - x, e.y - y) < def.speed * 0.2 * dt) e.side *= -1;
  } else if (dist > e.r + ctx.state.player.r + 0.1) walk(ctx, e, angle, def.speed, dt);
}

function release(ctx, e, def, dist, angle, sees) {
  e.mode = 'rest';
  e.timer = def.rest;
  if (def.melee) {
    if (sees && dist <= def.range + 0.35) hurtPlayer(ctx, def.damage, e);
  } else if (def.shot) {
    e.mode = 'burst';
    e.shots = def.shot.count;
    e.timer = 0;
  } else if (e.attack === 'fan') {
    const count = e.hp < def.hp / 2 ? 13 : 9;
    for (let i = 0; i < count; i++) {
      shoot(ctx, e, angle + (i / (count - 1) - 0.5) * (Math.PI / 2), { kind: 'fire', speed: 6.5 }, 10);
    }
  } else if (e.attack === 'charge') {
    Object.assign(e, { mode: 'charge', timer: 0.9, heading: angle, struck: false });
  } else ctx.summon(e);
}

function charge(ctx, e, def, dt) {
  const { player } = ctx.state;
  const { x, y } = e;
  walk(ctx, e, e.heading, 9, dt);
  e.timer -= dt;
  if (!e.struck && Math.hypot(player.x - e.x, player.y - e.y) < e.r + player.r + 0.15) {
    e.struck = true;
    hurtPlayer(ctx, def.damage, e);
  }
  const blocked = Math.hypot(e.x - x, e.y - y) < 9 * dt * 0.3;
  if (e.timer <= 0 || blocked) { e.mode = 'rest'; e.timer = def.rest; }
}

// Quem não vê o jogador nem se aproxima dele por 10 s volta para a arena da onda.
function unstick(ctx, e, dt, sees) {
  const d = ctx.pathDistance(e.x, e.y);
  if (sees || d < (e.bestPath ?? Infinity)) { e.bestPath = d; e.stuck = 0; return; }
  e.stuck = (e.stuck ?? 0) + dt;
  if (e.stuck < 10) return;
  Object.assign(e, ctx.waveSpot(), { stuck: 0, bestPath: Infinity, mode: 'spawn', timer: 0.6 });
}

function separate(ctx, awake) {
  const { player } = ctx.state;
  for (let i = 0; i < awake.length; i++) {
    const a = awake[i];
    for (let j = i + 1; j < awake.length; j++) {
      const b = awake[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const overlap = a.r + b.r - Math.hypot(dx, dy);
      if (overlap <= 0) continue;
      const angle = dx || dy ? Math.atan2(dy, dx) : i;
      const push = overlap * 0.25;
      ctx.world.move(a, -Math.cos(angle) * push, -Math.sin(angle) * push);
      ctx.world.move(b, Math.cos(angle) * push, Math.sin(angle) * push);
    }
    const overlap = a.r + player.r - Math.hypot(a.x - player.x, a.y - player.y);
    if (overlap > 0) {
      const angle = Math.atan2(a.y - player.y, a.x - player.x);
      ctx.world.move(a, Math.cos(angle) * overlap * 0.5, Math.sin(angle) * overlap * 0.5);
    }
  }
}

export function stepEnemies(ctx, dt) {
  const { state, world } = ctx;
  const { player } = state;
  let count = state.enemies.filter(isAwake).length;
  for (const e of [...state.enemies]) {
    if (e.flash > 0) e.flash -= dt;
    if (e.mode === 'dead') { e.deadTime += dt; continue; }
    const def = ENEMIES[e.type];
    if (e.mode === 'sleep') { if (!def.boss && wake(ctx, e, dt, count)) count++; continue; }
    const dist = Math.hypot(player.x - e.x, player.y - e.y);
    const angle = Math.atan2(player.y - e.y, player.x - e.x);
    const sees = world.lineOfSight(e.x, e.y, player.x, player.y);
    if (e.wave && !def.boss) unstick(ctx, e, dt, sees);
    if (e.mode === 'chase') chase(ctx, e, def, dt, dist, angle, sees);
    else if (e.mode === 'charge') charge(ctx, e, def, dt);
    else {
      e.timer -= dt;
      if (e.timer > 0) continue;
      if (e.mode === 'windup') release(ctx, e, def, dist, angle, sees);
      else if (e.mode === 'burst') {
        shoot(ctx, e, angle, def.shot, def.damage);
        e.shots--;
        e.timer = e.shots > 0 ? def.shot.gap : def.rest;
        if (e.shots <= 0) e.mode = 'rest';
      } else { e.mode = 'chase'; e.timer = 0; }
    }
  }
  separate(ctx, state.enemies.filter(isAwake));
}

export function stepProjectiles(ctx, dt, hurtEnemy) {
  const { state, world } = ctx;
  const { player } = state;
  state.projectiles = state.projectiles.filter((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) return false;
    if (p.owner === 'player') {
      const hit = state.enemies.find((e) => e.mode !== 'dead' && Math.hypot(e.x - p.x, e.y - p.y) < e.r + 0.15);
      if (hit) { hurtEnemy(hit, p.damage); return false; }
    } else if (Math.hypot(player.x - p.x, player.y - p.y) < player.r + 0.12) {
      hurtPlayer(ctx, p.damage, { x: p.x - p.vx, y: p.y - p.vy });
      return false;
    }
    if (!world.isSolid(p.x, p.y)) return true;
    state.events.push({ type: 'spark', kind: p.kind, x: p.x - p.vx * dt, y: p.y - p.vy * dt });
    return false;
  });
}
