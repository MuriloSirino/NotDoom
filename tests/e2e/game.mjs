import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../support/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS;
const server = await serve();
const browser = await chromium.launch();
const LAND = { width: 844, height: 390 };
const PORT = { width: 390, height: 844 };
const outside = [];

async function openGame({ size = LAND, options = {}, noFrames = false } = {}) {
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(server.url) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  await page.addInitScript((o) => { window.__fakeOptions = o; }, options);
  if (noFrames) await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  const began = Date.now();
  await page.goto(`${server.url}?debug`);
  await page.waitForFunction(() => window.__playloop.count('ready') === 1 || document.querySelector('[data-screen]'), null, { timeout: 20000 });
  page.readyIn = Date.now() - began;
  const cdp = await context.newCDPSession(page);
  page.touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  page.finish = async () => { assert.deepEqual(page.errors, []); await context.close(); };
  return page;
}
const screen = (page) => page.evaluate(() => document.querySelector('#screen').dataset.screen || null);
const waitScreen = (page, name) => page.waitForFunction((n) => (document.querySelector('#screen').dataset.screen || null) === n, name, { timeout: 8000 });
const tap = (page, action) => page.tap(`#screen [data-action="${action}"]`);
const read = (page) => page.evaluate(() => {
  const { state } = window.__game.game;
  const { x, y, angle, hp, ammo, weapon } = state.player;
  return { x, y, angle, hp, ammo, weapon, time: state.time, score: state.score, phase: state.phase };
});
const count = (page, name) => page.evaluate((n) => window.__playloop.count(n), name);
const calm = (page) => page.evaluate(() => { window.__game.game.state.enemies = []; });
const layoutOf = (page) => page.evaluate(() => window.__game.layout);
const middle = (r) => [r.x + r.w / 2, r.y + r.h / 2];
const play = async (page) => { await waitScreen(page, 'menu'); await tap(page, 'play'); await waitScreen(page, null); await calm(page); };

const tests = {
  async 'em pé pede para virar, deitado mostra o menu'() {
    const page = await openGame({ size: PORT });
    await waitScreen(page, 'rotate');
    assert.match(await page.textContent('#screen'), /Vire o celular para jogar/);
    if (shots) await page.screenshot({ path: `${shots}/ui-rotate.png` });
    await page.setViewportSize(LAND);
    await waitScreen(page, 'menu');
    assert.match(await page.textContent('#screen'), /Jogar/);
    assert(page.readyIn < 8000, `ready em ${page.readyIn} ms`);
    assert.equal(await count(page, 'start'), 0);
    if (shots) await page.screenshot({ path: `${shots}/ui-menu.png` });
    await page.finish();
  },

  async 'cabe em todos os tamanhos pedidos e fica pronto sem depender de animação'() {
    for (const [width, height, name] of [[320, 440, 'rotate'], [430, 930, 'rotate'], [740, 360, 'menu']]) {
      const page = await openGame({ size: { width, height }, noFrames: true });
      await waitScreen(page, name);
      await page.waitForFunction(() => window.__playloop.count('ready') === 1);
      const cut = await page.evaluate(() => [...document.querySelectorAll('#screen h1, #screen h2, #screen p, #screen button, #screen .phone')]
        .filter((n) => { const r = n.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; })
        .map((n) => n.textContent));
      assert.deepEqual(cut, [], `${width}x${height}`);
      await page.finish();
    }
  },

  async 'botão Já girei desenha o jogo deitado com a tela presa em pé'() {
    for (const [width, height] of [[320, 440], [390, 844]]) {
      const page = await openGame({ size: { width, height } });
      await waitScreen(page, 'rotate');
      assert.match(await page.textContent('#screen'), /Já girei/);
      if (shots) await page.screenshot({ path: `${shots}/turn-ask${width}.png` });
      await tap(page, 'turned');
      const fits = () => page.evaluate(() => {
        const app = [[0, 0, 64, 104], [innerWidth - 64, 0, innerWidth, 64]];
        return [...document.querySelectorAll('#screen h1, #screen h2, #screen p, #screen button')].filter((n) => {
          const range = document.createRange();
          range.selectNodeContents(n);
          const r = n.tagName === 'BUTTON' ? n.getBoundingClientRect() : range.getBoundingClientRect();
          return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight
            || app.some(([x0, y0, x1, y1]) => r.left < x1 && r.right > x0 && r.top < y1 && r.bottom > y0);
        }).map((n) => n.textContent);
      });
      await waitScreen(page, 'menu');
      assert.deepEqual(await fits(), [], `menu ${width}`);
      if (shots) await page.screenshot({ path: `${shots}/turn-menu${width}.png` });
      await play(page);
      const l = await layoutOf(page);
      assert.deepEqual([l.w, l.h, l.portrait], [height, width, false]);
      const at = (x, y) => [width - y, x]; // do desenho deitado para a tela em pé
      const before = await read(page);
      const [fx, fy] = middle(l.fire);
      await page.touch('touchStart', [[1, ...at(130, 160)]]);
      await page.touch('touchMove', [[1, ...at(130, 100)]]);
      await page.touch('touchStart', [[1, ...at(130, 100)], [2, ...at(fx, fy)]]);
      await page.touch('touchMove', [[1, ...at(130, 100)], [2, ...at(fx - 60, fy)]]);
      await page.waitForTimeout(500);
      if (shots) await page.screenshot({ path: `${shots}/turn-play${width}.png` });
      const stick = await page.evaluate(() => window.__game.input.stick.y);
      assert(stick < -0.99, `alavanca para cima: ${stick}`);
      const after = await read(page);
      assert(Math.abs(after.angle - before.angle + 0.39) < 0.02, `girou ${after.angle - before.angle}`);
      assert(Math.hypot(after.x - before.x, after.y - before.y) > 0.3, 'andou');
      await page.touch('touchEnd', []);
      const spill = await page.evaluate(() => { const b = document.querySelector('.bars'); return b.scrollWidth - b.clientWidth; });
      assert(spill <= 0, `barra de vida cabe: ${spill}`);
      await page.touch('touchStart', [[3, ...at(...middle(l.pause))]]);
      await page.touch('touchEnd', []);
      await waitScreen(page, 'pause');
      assert.deepEqual(await fits(), [], `pausa ${width}`);
      if (shots) await page.screenshot({ path: `${shots}/turn-pause${width}.png` });
      // Se o app girar de verdade, o desenho volta ao normal e a partida continua.
      const { time } = await read(page);
      await page.setViewportSize({ width: height, height: width });
      await tap(page, 'resume');
      await waitScreen(page, null);
      await page.waitForTimeout(200);
      assert((await read(page)).time > time);
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#stage')).transform), 'none');
      await page.finish();
    }
  },

  async 'fica pronto dentro do prazo em internet lenta e celular fraco'() {
    const context = await browser.newContext({ viewport: PORT, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 500 * 125, uploadThroughput: 500 * 125 });
    const began = Date.now();
    await page.goto(server.url, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__playloop?.count('ready') === 1, null, { timeout: 25000, polling: 100 });
    const took = Date.now() - began;
    assert(took < 6000, `ready em ${took} ms`);
    await context.close();
  },

  async 'pronto antes de montar o cenário, e Jogar espera por ele'() {
    const page = await openGame();
    await waitScreen(page, 'menu');
    await tap(page, 'play');
    await waitScreen(page, null);
    const { ready, scene } = await page.evaluate(() => window.__game.marks);
    assert(ready < scene, `ready ${ready}, cenário ${scene}`);
    await page.finish();
  },

  async 'três dedos andam, olham e atiram; start só na primeira ação'() {
    const page = await openGame();
    await play(page);
    await page.waitForTimeout(300);
    assert.equal(await count(page, 'start'), 0);
    const before = await read(page);
    const { fire } = await layoutOf(page);
    const [fx, fy] = middle(fire);
    await page.evaluate(() => { const { player } = window.__game.game.state; player.owned.push('shotgun'); player.weapon = 'shotgun'; player.ammo.shells = 50; });
    await page.touch('touchStart', [[1, 150, 250]]);
    await page.touch('touchMove', [[1, 150, 190]]);
    await page.touch('touchStart', [[1, 150, 190], [2, 500, 150]]);
    await page.touch('touchStart', [[1, 150, 190], [2, 500, 150], [3, fx, fy]]);
    await page.touch('touchMove', [[1, 150, 190], [2, 560, 150], [3, fx, fy]]);
    await page.waitForTimeout(700);
    if (shots) await page.screenshot({ path: `${shots}/ui-play.png` });
    const after = await read(page);
    assert(Math.hypot(after.x - before.x, after.y - before.y) > 0.5, 'andou');
    assert(Math.abs(after.angle - before.angle - 0.39) < 0.02, `girou ${after.angle - before.angle}`);
    assert(after.ammo.shells < 50, 'atirou');
    await page.touch('touchEnd', []);
    await page.waitForTimeout(200);
    const still = await read(page);
    await page.waitForTimeout(300);
    const end = await read(page);
    assert.deepEqual([end.x, end.y, end.ammo.shells], [still.x, still.y, still.ammo.shells], 'soltar para tudo');
    assert.equal(await count(page, 'start'), 1);
    await page.finish();
  },

  async 'girar pausa e só volta com um toque; pausa do app se soma'() {
    const page = await openGame();
    await play(page);
    await page.setViewportSize(PORT);
    await waitScreen(page, 'rotate');
    const frozen = (await read(page)).time;
    await page.waitForTimeout(300);
    assert.equal((await read(page)).time, frozen);
    await page.evaluate(() => { window.__playloop.emit('pause'); window.__playloop.emit('resume'); });
    await page.waitForTimeout(200);
    assert.equal((await read(page)).time, frozen, 'em pé continua parado');
    await page.evaluate(() => window.__playloop.emit('pause'));
    await page.setViewportSize(LAND);
    await waitScreen(page, 'tap');
    assert.match(await page.textContent('#screen'), /Toque para continuar/);
    await tap(page, 'resume');
    await page.waitForTimeout(200);
    assert.equal((await read(page)).time, frozen, 'pausa do app continua valendo');
    await page.evaluate(() => window.__playloop.emit('resume'));
    await page.waitForTimeout(300);
    const later = (await read(page)).time;
    assert(later > frozen && later < frozen + 1.5, `sem salto: ${later - frozen}`);
    await page.finish();
  },

  async 'quadro muito longo não faz a simulação saltar'() {
    const page = await openGame();
    await play(page);
    const jump = await page.evaluate(async () => {
      const { state } = window.__game.game;
      const t = state.time;
      const end = performance.now() + 1500;
      while (performance.now() < end); // trava a página
      await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); });
      return state.time - t;
    });
    assert(jump <= 0.35, `saltou ${jump}`);
    await page.finish();
  },

  async 'menu de pausa, mapa, sensibilidade e mudo'() {
    const page = await openGame({ size: { width: 568, height: 320 } });
    await play(page);
    await page.touchscreen.tap(...middle((await layoutOf(page)).map));
    await waitScreen(page, 'map');
    if (shots) await page.screenshot({ path: `${shots}/ui-map.png` });
    await tap(page, 'resume');
    await waitScreen(page, null);
    if (shots) await page.screenshot({ path: `${shots}/ui-small.png` });
    await page.touchscreen.tap(...middle((await layoutOf(page)).pause));
    await waitScreen(page, 'pause');
    const { time } = await read(page);
    await tap(page, 'sens2');
    await page.waitForFunction(() => window.__playloop.saved?.sens === 2);
    if (shots) await page.screenshot({ path: `${shots}/ui-pause.png` });
    assert.equal((await read(page)).time, time);
    await page.evaluate(() => window.__playloop.emit('mute', true));
    assert.equal(await page.evaluate(() => window.__game.audio.muted), true);
    await tap(page, 'restart');
    await waitScreen(page, 'confirm');
    await tap(page, 'back');
    await waitScreen(page, 'pause');
    await tap(page, 'resume');
    await waitScreen(page, null);
    await page.finish();
  },

  async 'morrer encerra a partida e continuar volta ao ponto salvo'() {
    const page = await openGame();
    await play(page);
    await page.evaluate(() => Object.assign(window.__game.game.state.player, { x: 46.5, y: 41.5 }));
    await page.waitForFunction(() => window.__playloop.saved?.run);
    await page.touch('touchStart', [[1, 500, 200]]);
    await page.touch('touchMove', [[1, 520, 200]]);
    await page.touch('touchEnd', []);
    await page.evaluate(() => { const { state } = window.__game.game; state.score = 990; state.player.hp = 0; });
    await waitScreen(page, 'dead');
    assert.equal(await count(page, 'complete'), 1);
    if (shots) await page.screenshot({ path: `${shots}/ui-dead.png` });
    await tap(page, 'continue');
    await waitScreen(page, null);
    const back = await read(page);
    assert(Math.hypot(back.x - 46.5, back.y - 41.5) < 1);
    assert.equal(back.score, 0);
    assert.equal(await count(page, 'start'), 1, 'nova partida só começa com ação');
    const saved = await page.evaluate(() => window.__playloop.saved);
    await page.finish();

    const again = await openGame({ options: { saved, loadFailures: 1 } });
    await waitScreen(again, 'menu');
    assert.match(await again.textContent('#screen'), /Continuar/);
    await tap(again, 'play');
    await waitScreen(again, null);
    const loaded = await read(again);
    assert(Math.hypot(loaded.x - saved.run.player.x, loaded.y - saved.run.player.y) < 1);
    await again.finish();
  },

  async 'save de versão mais nova nunca é apagado sem confirmar'() {
    const page = await openGame({ options: { saved: { v: 2, outro: true } } });
    await waitScreen(page, 'badsave');
    if (shots) await page.screenshot({ path: `${shots}/ui-badsave.png` });
    await tap(page, 'wipe');
    await waitScreen(page, 'confirm');
    assert.equal(await count(page, 'save'), 0);
    await tap(page, 'back');
    await waitScreen(page, 'badsave');
    await tap(page, 'wipe');
    await tap(page, 'confirm');
    await waitScreen(page, 'menu');
    await page.waitForFunction(() => window.__playloop.saved?.v === 1);
    await page.finish();
  },

  async 'tentar de novo com resposta atrasada não derruba nada'() {
    const page = await openGame({ options: { saved: { v: 2 } } });
    await waitScreen(page, 'badsave');
    await page.evaluate(() => {
      const { sdk } = window.__playloop;
      const real = sdk.load;
      sdk.load = async () => { await new Promise((r) => { setTimeout(r, 700); }); return real(); };
    });
    await tap(page, 'reload');
    await waitScreen(page, 'loading');
    await waitScreen(page, 'badsave');
    await page.finish();
  },

  async 'pausa e mapa abrem com o outro polegar na alavanca'() {
    const page = await openGame();
    await play(page);
    const { pause, map } = await layoutOf(page);
    for (const [name, rect] of [['pause', pause], ['map', map]]) {
      await page.touch('touchStart', [[1, 150, 250]]);
      await page.touch('touchMove', [[1, 150, 200]]);
      await page.touch('touchStart', [[1, 150, 200], [2, ...middle(rect)]]);
      await waitScreen(page, name);
      await page.touch('touchEnd', []);
      await waitScreen(page, name);
      await tap(page, 'resume');
      await waitScreen(page, null);
    }
    await page.finish();
  },

  async 'perder a imagem segura a partida até ela voltar'() {
    const page = await openGame();
    await play(page);
    await page.evaluate(() => {
      window.__ext = document.getElementById('view').getContext('webgl2').getExtension('WEBGL_lose_context');
      window.__ext.loseContext();
    });
    await waitScreen(page, 'tap');
    const { time } = await read(page);
    await tap(page, 'resume');
    await page.waitForTimeout(300);
    assert.equal((await read(page)).time, time, 'sem imagem a partida não anda');
    await page.evaluate(() => window.__ext.restoreContext());
    await page.waitForTimeout(300);
    await tap(page, 'resume');
    await waitScreen(page, null);
    await page.waitForTimeout(200);
    assert((await read(page)).time > time);
    await page.finish();
  },

  async 'morrer sem agir ainda manda start antes de score'() {
    const page = await openGame();
    await play(page);
    await page.evaluate(() => { window.__game.game.state.score = 40; window.__game.game.state.player.hp = 0; });
    await waitScreen(page, 'dead');
    const order = await page.evaluate(() => window.__playloop.calls.map((c) => c[0]).filter((n) => ['start', 'score', 'complete'].includes(n)));
    assert.deepEqual(order, ['start', 'score', 'complete']);
    await page.finish();
  },

  async 'telas respeitam os cantos do app com recorte lateral'() {
    const page = await openGame({ size: { width: 568, height: 320 }, options: { saved: { v: 2 } } });
    await waitScreen(page, 'badsave');
    const bad = await page.evaluate(() => {
      document.querySelector('#stage').style.setProperty('--left', '47px');
      document.querySelector('#stage').style.setProperty('--right', '47px');
      return [...document.querySelectorAll('#screen h2, #screen p, #screen button')].map((n) => {
        const range = document.createRange();
        range.selectNodeContents(n);
        return [n.textContent, range.getBoundingClientRect()];
      }).filter(([, r]) => (r.left < 111 && r.top < 104) || (r.right > 457 && r.top < 64)).map(([t]) => t);
    });
    assert.deepEqual(bad, []);
    await page.finish();
  },

  async 'vencer mostra o resultado e jogar de novo zera mantendo a sensibilidade'() {
    const page = await openGame({ options: { saved: { v: 1, sens: 2, run: null } } });
    await waitScreen(page, 'menu');
    await tap(page, 'play');
    await waitScreen(page, null);
    await page.evaluate(() => {
      const { game } = window.__game;
      game.state.enemies = game.state.enemies.filter((e) => e.type === 'guardian');
      game.state.player.keys = ['red', 'blue', 'yellow'];
      Object.assign(game.state.player, { x: 34.5, y: 50.5, angle: 1.57 });
      game.state.score = 1234;
    });
    await page.waitForFunction(() => window.__game.game.state.wave);
    await page.waitForTimeout(400);
    if (shots) await page.screenshot({ path: `${shots}/ui-boss.png` });
    await page.evaluate(() => { const { game } = window.__game; game.hurt(game.state.enemies.find((e) => e.type === 'guardian'), 1e6); });
    await waitScreen(page, 'won');
    if (shots) await page.screenshot({ path: `${shots}/ui-won.png` });
    const text = await page.textContent('#screen');
    assert.match(text, /1734/);
    assert.match(text, /0 de 6/);
    assert.match(text, /\d+:\d\d/);
    assert.deepEqual(await page.evaluate(() => window.__playloop.saved), { v: 1, sens: 2, run: null });
    await tap(page, 'again');
    await waitScreen(page, null);
    assert.equal((await read(page)).score, 0);
    assert.equal(await page.evaluate(() => window.__game.sens), 2);
    await page.finish();
  },
};

const chosen = process.argv[2];
let failed = 0;
try {
  // Três de cada vez: rápido sem disputar processador a ponto de falsear os tempos.
  const queue = Object.entries(tests).filter(([name]) => !chosen || name.includes(chosen));
  await Promise.all([0, 1, 2].map(async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, fn] = next;
      try { await fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`ERRO ${name}\n${e.stack}`); }
    }
  }));
  assert.deepEqual(outside, [], 'pedidos para outros sites');
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `game: ${failed} falharam` : 'game: ok');
process.exitCode = failed ? 1 : 0;
