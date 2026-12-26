import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { bindInput, createInput } from './input.js';
import { computeLayout } from './layout.js';
import { createQuality } from './render/quality.js';
import { createRenderer } from './render/scene.js';
import { createGame } from './sim/game.js';
import { early, firstLoad, platform } from './start.js';
import { emptySave, readSnapshot, toSnapshot } from './sim/snapshot.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const audio = createAudio(window.AudioContext ?? window.webkitAudioContext);
const input = createInput();
const hud = createHud($('hud'), $('screen'));
const quality = createQuality();

let renderer = null;
let waiting = false; // a pessoa tocou em Jogar antes de o cenário ficar pronto
let layout = null;
let turned = false; // a pessoa girou o celular, mas a tela continuou em pé
let game = createGame({}); // cenário do menu até a partida começar
let mode = 'loading'; // loading, menu, badsave, play, dead, won, unsupported
let held = null; // o que segura a partida: tap, pause, map, confirm
let askedFrom = null; // tela que abriu a confirmação de apagar
let { paused: appPaused } = early;
let imageLost = false; // o sistema descartou o contexto WebGL
let badReason = null;
let lastSave = null; // último save conhecido, no formato gravado
let sens = 1;
let acted = false;
let endTimer = 0;

const hasSave = () => !!lastSave?.run;
const running = () => mode === 'play' && !held && !appPaused && !imageLost && !layout.portrait;

function currentScreen() {
  if (mode === 'loading' || mode === 'unsupported') return [mode];
  if (layout.portrait) return ['rotate'];
  if (held === 'confirm') return ['confirm'];
  if (mode === 'badsave') return ['badsave', { reason: badReason }];
  if (mode === 'menu') return ['menu', { hasSave: hasSave(), waiting }];
  if (mode === 'play') return held ? [held, { sens, game, layout }] : [null];
  if (endTimer > 0) return [null];
  if (mode === 'dead') return ['dead', { hasSave: hasSave() }];
  const { time, score, secrets } = game.state;
  return ['won', { time, score, secrets: secrets.length, totalSecrets: game.world.map.secrets.length }];
}

function refresh() {
  const [name, data] = currentScreen();
  hud.show(name, data);
  hud.setVisible(mode === 'play' && !layout.portrait && !held);
  if (!running()) input.releaseAll();
  audio.setPaused(appPaused || layout.portrait || (mode === 'play' && !!held));
}

function store(save) {
  lastSave = save;
  platform.save(save);
}

function begin() {
  if (!renderer) { waiting = true; refresh(); return; }
  waiting = false;
  const read = readSnapshot(lastSave);
  game = createGame({ snapshot: read.ok ? read.snapshot : null, seed: Date.now() >>> 0 });
  renderer.setGame(game);
  hud.reset();
  input.releaseAll();
  mode = 'play';
  held = null;
  acted = false;
  refresh();
}

function setSensitivity(level) {
  sens = level;
  input.setSensitivity(level);
}

function onEvent(e) {
  const { player } = game.state;
  hud.handle(e, player);
  const distance = e.x === undefined ? 0 : Math.hypot(e.x - player.x, e.y - player.y);
  const pan = distance > 0.5 ? Math.sin(Math.atan2(e.y - player.y, e.x - player.x) - player.angle) * 0.7 : 0;
  audio.play(e.type, { weapon: e.weapon, item: e.item, pan, distance });
  if (e.type === 'checkpoint') store(toSnapshot(game, sens));
  else if (e.type === 'dead' || e.type === 'won') {
    platform.start(); // garante o par start/complete mesmo se a pessoa não agiu
    platform.score(game.state.score);
    platform.complete();
    if (e.type === 'won') store(emptySave(sens));
    mode = e.type;
    endTimer = e.type === 'won' ? 2 : 1.1;
    input.releaseAll();
    hud.setVisible(true);
  }
}

function advance(dt) {
  const action = input.sample(dt);
  if (!acted && (action.forward || action.strafe || action.turn || action.fire)) { acted = true; platform.start(); }
  // Divide o quadro em passos curtos; giro e toques valem só no primeiro.
  const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
  for (let i = 0; i < steps; i++) {
    game.step(dt / steps, i === 0 ? action : { ...action, turn: 0, nextWeapon: false });
  }
  if (acted) platform.score(game.state.score);
}

const marks = {}; // instantes da abertura, para os testes
let previous = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = (now - previous) / 1000;
  previous = now;
  if (!renderer || layout.portrait || appPaused) return;
  const dt = Math.max(0, Math.min(0.1, elapsed));
  let events = [];
  if (running()) {
    renderer.setQuality(quality.sample(elapsed));
    advance(dt);
    events = game.drainEvents();
    audio.setIntensity(game.state.wave ? 1 : 0);
    events.forEach(onEvent);
  } else if (mode === 'menu' || mode === 'badsave') {
    game.state.player.angle += dt * 0.12;
  }
  if (endTimer > 0) { endTimer -= dt; if (endTimer <= 0) refresh(); }
  if (mode === 'play' && !held || endTimer > 0) hud.update(game, input, dt);
  renderer.render(game, events, held ? 0 : dt, mode === 'play');
  audio.update();
}

function resize() {
  const css = getComputedStyle($('safe'));
  const px = (side) => parseFloat(css[`padding${side}`]) || 0;
  const insets = { top: px('Top'), right: px('Right'), bottom: px('Bottom'), left: px('Left') };
  if (innerWidth >= innerHeight) turned = false; // o app girou de verdade
  layout = turned
    ? computeLayout(innerHeight, innerWidth, { top: insets.right, right: insets.bottom, bottom: insets.left, left: insets.top }, true)
    : computeLayout(innerWidth, innerHeight, insets);
  const stage = $('stage').style;
  stage.width = `${layout.w}px`;
  stage.height = `${layout.h}px`;
  stage.transform = turned ? `translateX(${innerWidth}px) rotate(90deg)` : 'none';
  stage.setProperty('--vh', `${layout.h / 100}px`);
  stage.setProperty('--left', `${turned ? insets.top + 40 : insets.left}px`);
  stage.setProperty('--right', `${turned ? insets.bottom : insets.right}px`);
  input.setLayout(layout);
  hud.layout(layout);
  renderer?.resize(layout.w, layout.h);
  if (layout.portrait && mode === 'play' && !held) held = 'tap';
  refresh();
}

const hold = (name) => { held = name; refresh(); };

hud.on('turned', () => { turned = true; resize(); });
hud.on('play', begin);
hud.on('continue', begin);
hud.on('again', () => { store(emptySave(sens)); begin(); });
hud.on('resume', () => { if (!imageLost) hold(null); });
hud.on('pause', () => { if (running()) hold('pause'); });
hud.on('map', () => { if (running()) hold('map'); });
hud.on('restart', () => { askedFrom = held; hold('confirm'); });
hud.on('wipe', () => { askedFrom = null; hold('confirm'); });
hud.on('back', () => hold(askedFrom));
hud.on('confirm', () => {
  store(emptySave(sens));
  if (mode === 'badsave') { mode = 'menu'; hold(null); return; }
  platform.complete();
  begin();
});
hud.on('reload', () => load());
[0, 1, 2].forEach((level) => hud.on(`sens${level}`, () => {
  setSensitivity(level);
  store({ ...(lastSave ?? emptySave(level)), sens: level });
  refresh();
}));

audio.setMuted(early.muted);
platform.onMuteChange((value) => audio.setMuted(value));
platform.onPause(() => { appPaused = true; refresh(); });
platform.onResume(() => { appPaused = false; refresh(); });
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(type, () => audio.unlock(), { capture: true, passive: true });
canvas.addEventListener('webglcontextlost', () => {
  imageLost = true;
  if (mode === 'play' && !held) held = 'tap';
  refresh();
});
canvas.addEventListener('webglcontextrestored', () => { imageLost = false; refresh(); });
addEventListener('resize', resize);
addEventListener('orientationchange', resize);
document.addEventListener('visibilitychange', () => input.releaseAll());

async function load(answer = platform.load()) {
  mode = 'loading';
  refresh();
  const read = readSnapshot(lastSave = await answer);
  if (read.ok) { setSensitivity(read.sens); mode = 'menu'; } else { badReason = read.reason; mode = 'badsave'; }
  refresh();
}

resize();
bindInput(canvas, input, (x, y) => (turned ? [y, innerWidth - x] : [x, y]));

// Montar o cenário é a parte pesada; o menu já responde ao toque antes disso.
function buildScene() {
  try {
    renderer = createRenderer(canvas, game.world.map);
    renderer.resize(layout.w, layout.h);
    renderer.setGame(game);
    if (waiting) begin();
  } catch (error) {
    console.warn('WebGL indisponível', error);
    renderer = null;
    mode = 'unsupported';
    refresh();
  }
}

await load(firstLoad);
platform.ready();
marks.ready = performance.now();
setTimeout(() => { buildScene(); marks.scene = performance.now(); }, 30);
requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has('debug')) {
  window.__game = { get game() { return game; }, get layout() { return layout; }, get sens() { return sens; }, audio, input, marks };
}
