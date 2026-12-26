import { ENEMIES, WEAPONS } from './sim/defs.js';
import { SIZE, idx } from './sim/map.js';
import { drawSprite } from './render/sprites.js';
import { THEMES } from './render/textures.js';

const DOOR_COLORS = { common: '#8d95a0', arena: '#8d95a0', shortcut: '#e8f0ff', red: '#ff4a3c', blue: '#4c90ff', yellow: '#ffd83c' };
const SENS = ['Lenta', 'Média', 'Rápida'];
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function el(tag, className, parent) {
  const node = document.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
}

// Desenha a parte já visitada do mapa, com `cell` pixels por bloco e canto superior em (x0, y0).
function drawMap(canvas, game, { x0, y0, cells, cell }) {
  const size = cells * cell;
  if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, size, size);
  const { revealed, player, opened, items } = game.state;
  const { map } = game.world;
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(SIZE, y0 + cells); y++) {
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(SIZE, x0 + cells); x++) {
      const i = idx(x, y);
      if (!revealed[i]) continue;
      const theme = THEMES[map.areas[i]];
      if (map.cells[i] === 1) g.fillStyle = '#a79fbd';
      else g.fillStyle = `rgb(${theme.glow.map((v) => Math.round(28 + v * 0.3))})`;
      const door = map.cells[i] === 2 && game.world.doorAt.get(i);
      if (door && door.kind === 'secret' && !opened.includes(door.id)) g.fillStyle = '#a79fbd';
      else if (door && !opened.includes(door.id)) g.fillStyle = DOOR_COLORS[door.kind] ?? '#8d95a0';
      g.fillRect(Math.round((x - x0) * cell), Math.round((y - y0) * cell), cell, cell);
    }
  }
  for (const item of items) {
    if (!item.type.startsWith('key_') || !revealed[idx(item.x, item.y)]) continue;
    g.fillStyle = DOOR_COLORS[item.type.slice(4)];
    g.fillRect((item.x - x0) * cell - cell, (item.y - y0) * cell - cell, cell * 2, cell * 2);
  }
  g.save();
  g.translate((player.x - x0) * cell, (player.y - y0) * cell);
  g.rotate(player.angle);
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(cell * 1.7, 0);
  g.lineTo(-cell * 1.1, cell * 1.1);
  g.lineTo(-cell * 1.1, -cell * 1.1);
  g.fill();
  g.restore();
}

export function createHud(hudRoot, screenRoot) {
  const handlers = {};
  const act = (action) => handlers[action]?.();

  el('div', 'pain', hudRoot);
  el('div', 'gain', hudRoot);
  const [pain, gain] = hudRoot.children;
  const from = el('div', 'from', hudRoot);
  const crosshair = el('div', 'crosshair', hudRoot);
  const objective = el('div', 'objective', hudRoot);
  el('i', '', objective);
  const boss = el('div', 'boss', hudRoot);
  boss.innerHTML = '<i></i><span></span>';
  boss.lastChild.textContent = ENEMIES.guardian.name;
  const message = el('div', 'message', hudRoot);
  const stick = el('div', 'stick', hudRoot);
  el('i', '', stick);
  const bars = el('div', 'bars', hudRoot);
  bars.innerHTML = '<span class="hp">VIDA <b></b></span><span class="armor">ARM <b></b></span><span class="keys"><i></i><i></i><i></i></span><span class="ammo"><span></span> <b></b></span>';
  const fire = el('div', 'button fire', hudRoot);
  fire.textContent = 'TIRO';
  const weapon = el('div', 'button weapon', hudRoot);
  const pause = el('button', 'pause', hudRoot);
  pause.setAttribute('aria-label', 'Pausar');
  const map = el('button', 'map', hudRoot);
  map.setAttribute('aria-label', 'Abrir o mapa');
  const mini = el('canvas', '', map);
  // pointerdown, e não click: o navegador não gera click com outro dedo na tela.
  pause.addEventListener('pointerdown', () => act('pause'));
  map.addEventListener('pointerdown', () => act('map'));

  const icons = { pistol: null };
  for (const name of ['shotgun', 'plasma']) icons[name] = drawSprite(name);

  // Só escreve no DOM quando o valor muda.
  const cache = new Map();
  const put = (key, value, apply) => { if (cache.get(key) !== value) { cache.set(key, value); apply(value); } };
  let messageTime = 0;
  let painLevel = 0;
  let gainLevel = 0;
  let fromLevel = 0;
  let hitTime = 0;
  let mapTimer = 0;

  function place(node, r) {
    Object.assign(node.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  }

  function handle(event, player) {
    if (event.type === 'message' || event.type === 'denied') { message.textContent = event.text; messageTime = 3.6; }
    else if (event.type === 'hurt') {
      painLevel = Math.min(0.9, painLevel + 0.25 + event.amount / 60);
      fromLevel = 1;
      const angle = Math.atan2(event.y - player.y, event.x - player.x) - player.angle;
      from.style.transform = `rotate(${angle}rad)`;
    } else if (event.type === 'pickup') gainLevel = 0.6;
    else if (event.type === 'hit' || event.type === 'kill') hitTime = 0.1;
  }

  const sensRow = (sens) => `<div class="row"><span>Olhar</span>${SENS.map((s, i) => `<button data-action="sens${i}" class="${i === sens ? 'on' : ''}">${s}</button>`).join('')}</div>`;
  const button = (action, label, main) => `<button data-action="${action}" class="${main ? 'main' : ''}">${label}</button>`;
  const SCREENS = {
    loading: () => '<p class="loading">Carregando…</p>',
    rotate: () => '<div class="solid upright"><div class="phone"></div><h2>Vire o celular para jogar</h2><p>O Setor Zero é jogado com a tela deitada.</p>' + button('turned', 'Já girei', true) + '</div>',
    menu: (d) => `<div class="clear"><h1>SETOR ZERO</h1><p>Ache as chaves. Fuja vivo.</p>${button('play', d.waiting ? 'Preparando…' : d.hasSave ? 'Continuar' : 'Jogar', true)}
      ${d.hasSave ? button('restart', 'Começar do zero') : '<p>Esquerda: andar · Direita: olhar · TIRO: segure e arraste para mirar</p>'}</div>`,
    tap: () => `<div><h2>Pausado</h2>${button('resume', 'Toque para continuar', true)}</div>`,
    pause: (d) => `<div><h2>Pausado</h2>${button('resume', 'Continuar', true)}${sensRow(d.sens)}${button('restart', 'Começar do zero')}</div>`,
    map: () => `<div class="solid"><canvas class="full"></canvas><button class="close" data-action="resume">Fechar</button></div>`,
    dead: (d) => `<div><h2>Você caiu</h2><p>${d.hasSave ? 'Seu progresso até o último ponto salvo está guardado.' : 'O setor ainda espera por você.'}</p>${button('continue', d.hasSave ? 'Voltar ao ponto salvo' : 'Tentar de novo', true)}</div>`,
    won: (d) => `<div class="clear"><h1>VOCÊ ESCAPOU</h1><div class="stats"><span>Tempo<b>${clock(d.time)}</b></span><span>Pontos<b>${d.score}</b></span><span>Segredos<b>${d.secrets} de ${d.totalSecrets}</b></span></div>${button('again', 'Jogar de novo', true)}</div>`,
    confirm: () => `<div class="solid"><h2>Apagar o progresso?</h2><p>A campanha volta para o começo. Não dá para desfazer.</p><div class="row">${button('back', 'Cancelar', true)}${button('confirm', 'Apagar e começar')}</div></div>`,
    badsave: (d) => `<div class="solid"><h2>Não deu para abrir seu progresso</h2><p>${d.reason === 'newer' ? 'Ele foi salvo por uma versão mais nova do jogo. Feche e abra o jogo para atualizar.' : 'O arquivo salvo está ilegível. Ele continua guardado até você decidir.'}</p><div class="row">${button('reload', 'Tentar de novo', true)}${button('wipe', 'Começar do zero')}</div></div>`,
    unsupported: () => '<div class="solid"><h2>Este aparelho não consegue abrir o jogo</h2><p>O Setor Zero precisa de gráficos 3D (WebGL 2) ativados.</p></div>',
  };
  // O toque vale quando começa e termina no mesmo botão, mesmo com outros dedos na tela.
  let pressed = null;
  screenRoot.addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-action]');
    if (button) pressed = { button, id: e.pointerId };
  });
  screenRoot.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pressed?.id) return;
    const { button } = pressed;
    pressed = null;
    if (button.isConnected && button.contains(document.elementFromPoint(e.clientX, e.clientY))) act(button.dataset.action);
  });
  screenRoot.addEventListener('pointercancel', () => { pressed = null; });

  return {
    on(action, fn) { handlers[action] = fn; },
    handle,
    show(name, data = {}) {
      screenRoot.dataset.screen = name ?? '';
      screenRoot.innerHTML = name ? SCREENS[name](data) : '';
      if (name !== 'map') return;
      const canvas = screenRoot.querySelector('canvas');
      const room = Math.min(data.layout.h - 16, data.layout.w - 220);
      const cell = Math.max(3, Math.floor((room * 2) / SIZE));
      drawMap(canvas, data.game, { x0: 0, y0: 0, cells: SIZE, cell });
      canvas.style.width = canvas.style.height = `${Math.min(room, (cell * SIZE) / 2)}px`;
    },
    setVisible(visible) { hudRoot.hidden = !visible; },
    layout(l) {
      bars.classList.toggle('compact', l.bars.w < 340);
      for (const [node, name] of [[fire, 'fire'], [weapon, 'weapon'], [pause, 'pause'], [map, 'map'], [objective, 'objective'], [bars, 'bars']]) place(node, l[name]);
    },
    reset() { messageTime = painLevel = gainLevel = fromLevel = mapTimer = 0; },
    update(game, input, dt) {
      const { state } = game;
      const { player } = state;
      messageTime -= dt;
      put('message', messageTime > 0, (on) => message.classList.toggle('on', on));
      painLevel = Math.max(0, painLevel - dt * 1.6);
      gainLevel = Math.max(0, gainLevel - dt * 3);
      fromLevel = Math.max(0, fromLevel - dt * 1.4);
      hitTime -= dt;
      put('pain', painLevel.toFixed(2), (v) => { pain.style.opacity = v; });
      put('gain', gainLevel.toFixed(2), (v) => { gain.style.opacity = v; });
      put('from', fromLevel.toFixed(2), (v) => { from.style.opacity = v; });
      put('hit', hitTime > 0, (on) => crosshair.classList.toggle('hit', on));
      const [hp, armor, keys, ammo] = bars.children;
      put('hp', Math.ceil(player.hp), (v) => { hp.lastChild.textContent = v; hp.classList.toggle('low', v <= 30); });
      put('armor', Math.ceil(player.armor), (v) => { armor.lastChild.textContent = v; });
      put('keys', player.keys.join(), () => ['red', 'blue', 'yellow'].forEach((k, i) => { keys.children[i].className = player.keys.includes(k) ? k : ''; }));
      const spec = WEAPONS[player.weapon];
      put('ammo', spec.ammo ? player.ammo[spec.ammo] : '∞', (v) => { ammo.lastChild.textContent = v; });
      put('weapon', player.weapon, (v) => {
        ammo.firstChild.textContent = spec.name.toUpperCase();
        weapon.replaceChildren(icons[v] ?? 'ARMA');
      });
      put('fire', input.firing, (on) => fire.classList.toggle('on', on));
      const { stick: s } = input;
      put('stick', s.active, (on) => { stick.hidden = !on; });
      if (s.active) {
        stick.style.left = `${s.ox}px`;
        stick.style.top = `${s.oy}px`;
        stick.firstChild.style.transform = `translate(${s.x * 40}px, ${s.y * 40}px)`;
      }
      const goal = game.objective();
      put('goal', !!goal, (on) => { objective.hidden = !on; });
      if (goal) objective.firstChild.style.transform = `rotate(${goal.angle - player.angle}rad)`;
      const guardian = state.wave?.boss && state.enemies.find((e) => e.type === 'guardian');
      put('boss', guardian ? Math.ceil((guardian.hp / ENEMIES.guardian.hp) * 100) : 0, (v) => { boss.hidden = !v; boss.firstChild.style.width = `${v}%`; });
      mapTimer -= dt;
      if (mapTimer <= 0) { mapTimer = 0.2; drawMap(mini, game, { x0: player.x - 14, y0: player.y - 14, cells: 28, cell: 5 }); }
    },
  };
}
