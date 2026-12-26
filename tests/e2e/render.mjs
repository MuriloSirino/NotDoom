import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../support/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS;
const server = await serve();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${server.url}tests/support/render.html`);
  await page.waitForFunction(() => window.loaded, null, { timeout: 15000 }).catch((e) => { throw new Error(`${e.message} ${errors}`); });

  // Quantas cores diferentes aparecem numa grade de pontos da imagem.
  const colors = () => page.evaluate(() => {
    window.view.draw();
    const gl = document.getElementById('c');
    const copy = document.createElement('canvas');
    copy.width = 64; copy.height = 32;
    const g = copy.getContext('2d');
    g.drawImage(gl, 0, 0, 64, 32);
    const { data } = g.getImageData(0, 0, 64, 32);
    const seen = new Set();
    for (let i = 0; i < data.length; i += 4) seen.add(`${data[i] >> 3},${data[i + 1] >> 3},${data[i + 2] >> 3}`);
    return seen.size;
  });
  assert(await colors() > 40, 'a cena tem variedade de cores');

  await page.evaluate(async () => {
    const gl = document.getElementById('c').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_lose_context');
    ext.loseContext();
    await new Promise((r) => { setTimeout(r, 200); });
    window.view.draw();
    ext.restoreContext();
    await new Promise((r) => { setTimeout(r, 300); });
  });
  assert(await colors() > 40, 'a imagem volta depois de perder o contexto');
  assert.deepEqual(errors, []);

  if (shots) {
    const spots = { central: [28.5, 37.5, -0.8], deposito: [43.8, 42.5, -0.8], laboratorio: [21.5, 35.5, -2.4], reator: [28, 19.5, -0.8], elevador: [33.5, 47.6, 1.57] };
    for (const [name, [x, y, angle]] of Object.entries(spots)) {
      await page.evaluate(([px, py, a]) => { Object.assign(window.view.game.state.player, { x: px, y: py, angle: a }); window.view.draw(); }, [x, y, angle]);
      await page.screenshot({ path: `${shots}/${name}.png` });
    }
    const sheet = await page.evaluate(async () => {
      const { atlasCanvas } = await import('/js/render/sprites.js');
      return atlasCanvas().toDataURL();
    });
    await page.setContent(`<body style="margin:0;background:#667"><img src="${sheet}" style="width:1024px;image-rendering:pixelated">`);
    await page.setViewportSize({ width: 1024, height: 1024 });
    await page.screenshot({ path: `${shots}/sprites.png` });
  }
  console.log('render: ok');
} finally {
  await browser.close();
  server.close();
}
