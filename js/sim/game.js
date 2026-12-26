import { applyItem, cycleWeapon, fire, hurtEnemy, newPlayer, wrapAngle } from './combat.js';
import { COLOR_NAMES, PLAYER, POINTS, STORY, WAVE_ACTIVE } from './defs.js';
import { isAwake, makeEnemy, stepEnemies, stepProjectiles } from './enemies.js';
import { SIZE, buildMap, idx, mulberry32 } from './map.js';
import { createWorld } from './world.js';

const COLORED = ['red', 'blue', 'yellow'];

export function createGame({ snapshot = null, seed = 1 } = {}) {
  const map = buildMap();
  const world = createWorld(map);
  const rng = mulberry32(seed);
  const state = {
    player: { ...newPlayer(), ...map.start },
    enemies: [], projectiles: [], items: [], events: [],
    score: 0, time: 0, phase: 'play', wave: null, drops: 0,
    revealed: new Uint8Array(SIZE * SIZE),
    secrets: [], cleared: [], visited: [], killed: [], taken: [], opened: [],
  };
  if (snapshot) restore(snapshot);
  state.enemies = map.enemies.filter((e) => !state.killed.includes(e.id)).map((e) => makeEnemy(e.id, e.type, e.x, e.y));
  state.items = map.items.filter((i) => !state.taken.includes(i.id)).map((i) => ({ ...i }));

  let started = !!snapshot;
  let checkpointDue = false;
  let deniedTimer = 0;
  let fieldTimer = 0;
  let revealTimer = 0;
  let route = null;

  function restore(s) {
    Object.assign(state.player, s.player);
    const { player } = state;
    player.hp = Math.max(50, player.hp);
    if (player.owned.includes('shotgun')) player.ammo.shells = Math.max(12, player.ammo.shells);
    if (player.owned.includes('plasma')) player.ammo.cells = Math.max(40, player.ammo.cells);
    for (const key of ['score', 'time', 'revealed', 'secrets', 'cleared', 'visited', 'killed', 'taken', 'opened']) state[key] = s[key];
    for (const id of state.opened) Object.assign(world.doorState.get(id), { open: 1, target: 1 });
  }

  const emit = (type, data = {}) => state.events.push({ type, ...data });
  const inside = (a, x, y, margin = 0) => x > a.x + margin && y > a.y + margin && x < a.x + a.w - margin && y < a.y + a.h - margin;
  const arenaById = (id) => map.arenas.find((a) => a.id === id);

  function openDoor(id) {
    world.requestOpen(id);
    if (state.opened.includes(id)) return;
    state.opened.push(id);
    const door = map.doors.find((d) => d.id === id);
    emit('door', { id, x: door.x + 0.5, y: door.y + 0.5, kind: door.kind });
  }

  function hurt(enemy, damage) {
    const wasAlive = enemy.mode !== 'dead';
    hurtEnemy(state, enemy, damage, rng);
    if (wasAlive && enemy.mode === 'dead' && !enemy.wave) state.killed.push(enemy.id);
  }

  // Lugar livre da arena, longe do jogador e de outros inimigos.
  function freeSpot(arena, preferred = []) {
    const { player } = state;
    const ok = (s) => Math.hypot(s.x - player.x, s.y - player.y) >= 3
      && !state.enemies.some((e) => e.mode !== 'dead' && Math.hypot(e.x - s.x, e.y - s.y) < 0.7);
    const found = preferred.find(ok);
    if (found) return { x: found.x, y: found.y };
    for (let tries = 0; ; tries++) {
      const s = { x: arena.x + 1.5 + Math.floor(rng() * (arena.w - 2)), y: arena.y + 1.5 + Math.floor(rng() * (arena.h - 2)) };
      if (map.cells[idx(s.x, s.y)] === 0 && (tries > 200 || ok(s))) return s;
    }
  }

  function releaseQueue() {
    const { wave } = state;
    const inWave = () => state.enemies.filter((e) => e.wave && e.mode !== 'dead').length;
    // Só a própria onda limita a fila: contar inimigos de fora trancaria a arena vazia.
    while (wave.queue.length && inWave() < WAVE_ACTIVE) {
      const { type, x, y } = wave.queue.shift();
      const spot = freeSpot(arenaById(wave.arenaId), [{ x, y }]);
      state.enemies.push(makeEnemy(`wave_${wave.arenaId}_${wave.spawned++}`, type, spot.x, spot.y,
        { wave: true, mode: 'spawn', timer: 0.6 + rng() * 0.6 }));
      emit('spawn', spot);
    }
  }

  function startWave(arena, key) {
    state.wave = { arenaId: arena.id, key, boss: arena.boss, queue: [...(arena.wave?.spawns ?? [])], spawned: 0 };
    emit('wave', { key, arenaId: arena.id });
    // Quem perseguia o jogador e ficou do lado de fora desiste, para não somar com a onda.
    for (const e of state.enemies) if (isAwake(e) && !inside(arena, e.x, e.y)) Object.assign(e, { mode: 'sleep', timer: 0.5 });
    emit('message', { text: arena.boss ? STORY.boss : STORY[key] });
    if (arena.boss) {
      const boss = state.enemies.find((e) => e.type === 'guardian');
      Object.assign(boss, { wave: true, mode: 'spawn', timer: 1.2 });
    }
    releaseQueue();
  }

  function stepWave() {
    const { wave, player } = state;
    if (!wave) {
      const boss = map.arenas.find((a) => a.boss);
      if (inside(boss, player.x, player.y, 2)) startWave(boss, null);
      return;
    }
    const arena = arenaById(wave.arenaId);
    // Se o jogador escapou antes de a porta fechar, ela reabre: ninguém fica do lado errado.
    const locked = inside(arena, player.x, player.y);
    for (const id of arena.doorIds) (locked ? world.requestClose : world.requestOpen)(id);
    releaseQueue();
    const alive = state.enemies.some((e) => e.wave && e.mode !== 'dead' && (!wave.boss || e.type === 'guardian'));
    if (alive || wave.queue.length) return;
    for (const id of arena.doorIds) world.requestOpen(id);
    state.wave = null;
    state.cleared.push(arena.id);
    if (wave.boss) {
      state.phase = 'won';
      emit('message', { text: STORY.end });
      emit('won');
      return;
    }
    openDoor(arena.shortcutId);
    emit('waveClear', { key: wave.key });
    checkpointDue = true;
  }

  function stepDoors(dt) {
    const { player } = state;
    deniedTimer -= dt;
    for (const d of map.doors) {
      if (d.kind === 'arena' || state.opened.includes(d.id)) continue;
      const gap = Math.max(Math.abs(player.x - d.x - 0.5), Math.abs(player.y - d.y - 0.5)) - 0.5;
      if (gap > player.r + 0.25) continue;
      const colored = COLORED.includes(d.kind);
      if (d.kind === 'shortcut' || (colored && !player.keys.includes(d.kind))) {
        if (deniedTimer > 0) continue;
        deniedTimer = 2;
        emit('denied', { text: colored ? `Precisa da chave ${COLOR_NAMES[d.kind]}` : 'Só abre pelo outro lado' });
        continue;
      }
      openDoor(d.id);
      if (colored) checkpointDue = true;
    }
    world.stepDoors(dt, [player, ...state.enemies.filter((e) => e.mode !== 'dead')]);
  }

  function stepPickups() {
    const { player } = state;
    state.items = state.items.filter((item) => {
      if (Math.hypot(item.x - player.x, item.y - player.y) > 0.65) return true;
      if (!applyItem(player, item.type)) return true;
      if (!item.drop) state.taken.push(item.id);
      emit('pickup', { item: item.type, x: item.x, y: item.y });
      if (item.type.startsWith('key_')) {
        const key = item.type.slice(4);
        state.score += POINTS.key;
        startWave(map.arenas.find((a) => a.wave?.key === key), key);
      } else if (item.type === 'shotgun' || item.type === 'plasma') checkpointDue = true;
      return false;
    });
    for (const s of map.secrets) {
      if (state.secrets.includes(s.id) || Math.hypot(s.x - player.x, s.y - player.y) > 0.9) continue;
      state.secrets.push(s.id);
      state.score += POINTS.secret;
      emit('secret');
      emit('message', { text: 'Segredo encontrado!' });
    }
    const here = map.arenas.find((a) => inside(a, player.x, player.y));
    if (here?.main && !state.visited.includes(here.id)) {
      state.visited.push(here.id);
      if (here.id !== 'central') checkpointDue = true;
    }
  }

  function reveal() {
    const { x, y } = state.player;
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      const { dist } = world.raycast(x, y, angle, 10);
      for (let d = 0; d <= dist + 0.3; d += 0.45) state.revealed[idx(x + Math.cos(angle) * d, y + Math.sin(angle) * d)] = 1;
    }
  }

  const ctx = {
    state, world, rng, field: null, noise: false,
    pathDistance: (x, y) => ctx.field[idx(x, y)],
    waveSpot: () => { const a = arenaById(state.wave.arenaId); return freeSpot(a, a.wave?.spawns); },
    summon() {
      if (state.enemies.filter((e) => e.wave && e.type === 'crawler' && e.mode !== 'dead').length >= 6) return;
      const arena = arenaById(state.wave.arenaId);
      for (let i = 0; i < 3; i++) state.wave.queue.push({ type: 'crawler', ...freeSpot(arena) });
    },
  };

  function movePlayer(dt, input) {
    const { player } = state;
    player.angle = wrapAngle(player.angle + input.turn);
    const size = Math.max(1, Math.hypot(input.forward, input.strafe));
    const f = (input.forward / size) * PLAYER.speed * dt;
    const s = (input.strafe / size) * PLAYER.speed * dt;
    const cos = Math.cos(player.angle);
    const sin = Math.sin(player.angle);
    if (f || s) world.move(player, cos * f - sin * s, sin * f + cos * s);
    player.cooldown = Math.max(0, player.cooldown - dt);
    if (input.nextWeapon) { cycleWeapon(player); emit('switch', { weapon: player.weapon }); }
    ctx.noise = false;
    if (input.fire && player.cooldown <= 0) { fire(state, world, rng); ctx.noise = true; }
  }

  function step(dt, input) {
    if (state.phase !== 'play') return;
    if (!started) { started = true; emit('message', { text: STORY.start }); }
    state.time += dt;
    movePlayer(dt, input);
    stepDoors(dt);
    fieldTimer -= dt;
    if (fieldTimer <= 0) { ctx.field = world.flowField(state.player.x, state.player.y); fieldTimer = 0.25; route = null; }
    // Mortes por tiro direto também entram na lista do save.
    for (const e of state.enemies) if (e.mode === 'dead' && !e.wave && !state.killed.includes(e.id)) state.killed.push(e.id);
    stepEnemies(ctx, dt);
    stepProjectiles(ctx, dt, hurt);
    stepPickups();
    stepWave();
    revealTimer -= dt;
    if (revealTimer <= 0) { reveal(); revealTimer = 0.15; }
    if (state.phase === 'play' && state.player.hp <= 0) {
      state.phase = 'dead';
      checkpointDue = false;
      emit('dead');
    }
    if (checkpointDue && !state.wave && state.phase === 'play') { checkpointDue = false; emit('checkpoint'); }
  }

  const canPass = (d) => ['common', 'arena'].includes(d.kind) || state.player.keys.includes(d.kind) || state.opened.includes(d.id);

  // Próximo passo até o objetivo e a direção um pouco adiante, para a seta não tremer.
  function objective() {
    const { player } = state;
    if (state.wave || state.phase !== 'play') return null;
    if (!route) {
      const missing = COLORED.find((c) => !player.keys.includes(c));
      const boss = map.arenas.find((a) => a.boss);
      const goal = missing ? map.items.find((i) => i.type === `key_${missing}`) : { x: boss.x + boss.w / 2 - 0.5, y: boss.y + 5.5 };
      route = world.flowField(goal.x, goal.y, canPass);
    }
    const next = world.nextStep(route, player.x, player.y);
    if (!next) return null;
    let far = next;
    for (let i = 0; i < 4; i++) far = world.nextStep(route, far.x, far.y) ?? far;
    return { ...next, angle: Math.atan2(far.y - player.y, far.x - player.x), dist: route[idx(player.x, player.y)] };
  }

  return {
    state, world, step, objective, hurt,
    drainEvents() { const { events } = state; state.events = []; return events; },
  };
}
