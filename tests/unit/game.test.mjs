import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../js/sim/game.js';
import { ENEMIES, STORY } from '../../js/sim/defs.js';

const DT = 1 / 60;
const idle = { forward: 0, strafe: 0, turn: 0, fire: false, nextWeapon: false };

// Roda a simulação e devolve todos os eventos do período.
function run(game, seconds, input = idle, each = () => {}) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    each(game.state, i * DT);
    game.step(DT, input);
    events.push(...game.drainEvents());
  }
  return events;
}
const place = (game, x, y, angle = 0) => Object.assign(game.state.player, { x, y, angle });
const only = (game, ...enemies) => { game.state.enemies = enemies; return enemies; };
const make = (type, x, y, mode = 'sleep') => ({
  id: `t_${type}_${x}_${y}`, type, x, y, r: ENEMIES[type].r, hp: ENEMIES[type].hp, mode, timer: 0,
});
const immortal = (s) => { s.player.hp = 100; };
const types = (events) => events.map((e) => e.type);
const startWave = (game, key, x, y) => {
  only(game);
  place(game, x, y);
  const events = run(game, 0.1);
  assert(game.state.player.keys.includes(key));
  return events;
};
const killWave = (game) => {
  const events = [];
  for (let i = 0; i < 600 && game.state.wave; i++) {
    for (const e of game.state.enemies) if (e.mode !== 'dead') game.hurt(e, 1e6);
    events.push(...run(game, 0.1, idle, immortal));
  }
  return events;
};

test('jogador anda para onde olha e não passa da velocidade na diagonal', () => {
  const g = createGame({});
  only(g);
  place(g, 28.5, 34.5, 0);
  run(g, 0.5, { ...idle, forward: 1, strafe: 1 });
  const { x, y } = g.state.player;
  assert(x > 29.5 && y > 35.5);
  assert(Math.hypot(x - 28.5, y - 34.5) <= 2.51);
});

test('inimigo dorme sem visão e acorda ao ver', () => {
  const g = createGame({});
  const [e] = only(g, make('crawler', 45.5, 34.5));
  place(g, 34.5, 34.5);
  run(g, 1);
  assert.equal(e.mode, 'sleep');
  g.world.requestOpen('door_40_34');
  run(g, 1.5, idle, immortal);
  assert.notEqual(e.mode, 'sleep');
});

test('inimigo acorda com tiro próximo, mas não com tiro distante', () => {
  const g = createGame({});
  g.world.requestOpen('door_40_34');
  const [near, far] = only(g, make('crawler', 44.5, 38.5), make('crawler', 50.5, 42.5));
  place(g, 38.5, 34.5, Math.PI);
  run(g, 0.5);
  assert.equal(near.mode, 'sleep');
  run(g, 0.05, { ...idle, fire: true });
  assert.notEqual(near.mode, 'sleep');
  assert.equal(far.mode, 'sleep');
});

test('todo ataque avisa pelo menos 0,35 s antes do dano', () => {
  for (const [type, dist] of [['crawler', 0.9], ['brute', 1.2], ['spitter', 5], ['watcher', 5]]) {
    const g = createGame({});
    const [e] = only(g, make(type, 28.5 + dist, 34.5, 'chase'));
    place(g, 28.5, 34.5);
    let warned = null;
    let hurt = null;
    run(g, 6, idle, (s, t) => {
      if (warned === null && e.mode === 'windup') warned = t;
      if (hurt === null && s.player.hp < 100) hurt = t;
    });
    assert(warned !== null && hurt !== null, `${type} atacou`);
    assert(hurt - warned >= 0.35 - 1e-6, `${type} avisou ${hurt - warned}`);
  }
});

test('no máximo 24 inimigos ativos', () => {
  const g = createGame({});
  const many = Array.from({ length: 40 }, (_, i) => make('crawler', 28.5 + (i % 10), 36.5 + (i % 2)));
  only(g, ...many.map((e, i) => ({ ...e, id: `m${i}` })));
  place(g, 28.5, 34.5);
  const active = () => g.state.enemies.filter((e) => e.mode !== 'sleep' && e.mode !== 'dead');
  run(g, 1, idle, immortal);
  assert.equal(active().length, 24);
  active().slice(0, 5).forEach((e) => g.hurt(e, 1e6));
  run(g, 1, idle, immortal);
  assert.equal(active().length, 24);
});

test('chave tranca a arena, solta a onda e vencer abre o atalho', () => {
  const g = createGame({});
  const start = startWave(g, 'red', 46.5, 7.5);
  assert(types(start).includes('wave'));
  assert(start.some((e) => e.type === 'message' && e.text === STORY.red));
  assert(!types(start).includes('checkpoint'));
  const wave = g.state.enemies.filter((e) => e.wave);
  assert.equal(wave.length, 8, 'entra um grupo de cada vez');
  assert.equal(g.state.wave.queue.length, 4);
  for (const e of wave) assert(Math.hypot(e.x - 46.5, e.y - 7.5) >= 3 - 0.2);
  run(g, 0.6, idle, immortal);
  assert.equal(g.world.doorState.get('door_51_4').open, 0);
  assert.equal(g.world.doorState.get('sc_red').open, 0);
  const before = g.state.score;
  const events = killWave(g);
  assert.equal(g.state.wave, null);
  assert(types(events).includes('waveClear') && types(events).includes('checkpoint'));
  assert.equal(before, 200);
  run(g, 0.6);
  assert.equal(g.world.doorState.get('door_51_4').open, 1);
  assert.equal(g.world.doorState.get('sc_red').open, 1);
});

test('fugir da arena durante a onda reabre a porta em vez de travar', () => {
  const g = createGame({});
  startWave(g, 'red', 46.5, 7.5);
  run(g, 0.6, idle, immortal);
  place(g, 56.5, 3.5);
  run(g, 0.6, idle, immortal);
  assert.equal(g.world.doorState.get('door_51_4').open, 1);
  assert(g.state.wave);
});

test('inimigo de onda preso é movido depois de 10 s', () => {
  const g = createGame({});
  startWave(g, 'red', 46.5, 7.5);
  run(g, 1, idle, immortal);
  const stuck = g.state.enemies.find((e) => e.wave);
  g.state.enemies = [stuck];
  Object.assign(stuck, { x: 2.5, y: 2.5, mode: 'chase' }); // outra área, sem caminho aberto
  run(g, 11, idle, immortal);
  const arena = g.world.map.arenas.find((a) => a.id === 'd5');
  assert(stuck.x > arena.x && stuck.x < arena.x + arena.w && stuck.y > arena.y && stuck.y < arena.y + arena.h);
});

test('porta colorida sem chave avisa no máximo a cada 2 s', () => {
  const g = createGame({});
  only(g);
  place(g, 26.4, 31.5, Math.PI);
  const denied = run(g, 3.9).filter((e) => e.type === 'denied');
  assert.equal(denied.length, 2);
  assert.equal(denied[0].text, 'Precisa da chave vermelha');
  assert.equal(g.world.doorState.get('door_25_31').open, 0);
  g.state.player.keys.push('red');
  const events = run(g, 1);
  assert(types(events).includes('checkpoint'));
  assert.equal(g.world.doorState.get('door_25_31').open, 1);
});

test('pegar arma e entrar em arena principal salvam', () => {
  const g = createGame({});
  only(g);
  place(g, 46.5, 41.5);
  assert.equal(types(run(g, 0.1)).filter((t) => t === 'checkpoint').length, 1);
  place(g, 46.5, 36.5);
  assert.equal(types(run(g, 0.1)).filter((t) => t === 'checkpoint').length, 1);
  assert.equal(types(run(g, 1)).filter((t) => t === 'checkpoint').length, 0);
});

test('segredo dá 100 pontos uma vez', () => {
  const g = createGame({});
  only(g);
  place(g, 58.5, 45.5);
  assert(types(run(g, 0.1)).includes('secret'));
  assert.equal(g.state.score, 100);
  run(g, 1);
  assert.equal(g.state.score, 100);
  assert.equal(g.state.secrets.length, 1);
});

test('morrer encerra a simulação', () => {
  const g = createGame({});
  only(g, make('crawler', 29.4, 34.5, 'chase'));
  place(g, 28.5, 34.5);
  g.state.player.hp = 3;
  assert(types(run(g, 3)).includes('dead'));
  assert.equal(g.state.phase, 'dead');
  const { time } = g.state;
  run(g, 1);
  assert.equal(g.state.time, time);
});

test('chefe alterna três ataques e sua morte vence o jogo', () => {
  const g = createGame({});
  g.state.enemies = g.state.enemies.filter((e) => e.type === 'guardian');
  g.state.player.keys = ['red', 'blue', 'yellow'];
  place(g, 34.5, 50.5);
  const attacks = new Set();
  const events = run(g, 25, idle, (s) => {
    immortal(s);
    const boss = s.enemies.find((e) => e.type === 'guardian');
    if (boss.mode === 'windup') attacks.add(boss.attack);
  });
  assert(events.some((e) => e.type === 'message' && e.text === STORY.boss));
  assert.deepEqual([...attacks].sort(), ['charge', 'fan', 'summon']);
  assert(g.state.wave);
  g.hurt(g.state.enemies.find((e) => e.type === 'guardian'), 1e6);
  assert(types(run(g, 0.1)).includes('won'));
  assert.equal(g.state.phase, 'won');
});

test('frases da história cabem em 60 caracteres', () => {
  for (const text of Object.values(STORY)) assert(text.length <= 60, text);
});

test('chefe só acorda e só leva dano quando a luta começa', () => {
  const g = createGame({});
  const boss = g.state.enemies.find((e) => e.type === 'guardian');
  only(g, boss);
  place(g, 33.5, 47.6, Math.PI / 2);
  run(g, 1.5, { ...idle, fire: true });
  assert.equal(boss.mode, 'sleep');
  assert.equal(boss.hp, ENEMIES.guardian.hp);
});

test('onda começa mesmo com 24 inimigos acordados do lado de fora', () => {
  const g = createGame({});
  startWave(g, 'red', 46.5, 7.5);
  g.state.enemies.push(...Array.from({ length: 24 }, (_, i) => ({ ...make('crawler', 56.5 + (i % 5), 10.5 + (i % 3), 'chase'), id: `f${i}` })));
  for (const e of g.state.enemies.filter((x) => x.wave)) g.hurt(e, 1e6);
  run(g, 0.6, idle, immortal);
  assert(g.state.enemies.some((e) => e.wave && e.mode !== 'dead'), 'o próximo grupo entrou');
  killWave(g);
  assert.equal(g.state.wave, null);
});

test('quem seguia o jogador e ficou de fora volta a dormir quando a onda começa', () => {
  const g = createGame({});
  const [follower] = only(g, make('crawler', 58.5, 7.5, 'chase'));
  place(g, 46.5, 7.5);
  run(g, 0.05, idle, immortal);
  assert(g.state.wave);
  assert.equal(follower.mode, 'sleep');
});
