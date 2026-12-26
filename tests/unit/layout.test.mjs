import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout } from '../../js/layout.js';

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const [w, h] of [[568, 320], [667, 375], [740, 360], [844, 390], [932, 430], [1024, 768]]) {
  for (const side of [0, 47]) {
    test(`controles cabem em ${w}x${h} com recorte ${side}`, () => {
      const l = computeLayout(w, h, { top: 0, right: side, bottom: side ? 21 : 0, left: side });
      assert.equal(l.portrait, false);
      const names = ['fire', 'weapon', 'map', 'pause', 'bars', 'objective'];
      const app = [{ x: 0, y: 0, w: 64 + side, h: 104 }, { x: w - 64 - side, y: 0, w: 64 + side, h: 64 }];
      names.forEach((n, i) => {
        const r = l[n];
        for (const m of names.slice(i + 1)) assert(!overlap(r, l[m]), `${n} sobre ${m}`);
        for (const corner of app) assert(!overlap(r, corner), `${n} no canto do app`);
        assert(r.x >= side && r.y >= 0 && r.x + r.w <= w - side && r.y + r.h <= h - (side ? 21 : 0), `${n} fora da área segura`);
      });
      for (const n of ['fire', 'weapon', 'map', 'pause']) assert(l[n].w >= 56 && l[n].h >= 56, n);
      assert(l.fire.x > w / 2 && l.weapon.x > w / 2, 'tiro e arma à direita');
    });
  }
}

test('em pé pede para virar', () => {
  assert.equal(computeLayout(390, 844, { top: 47, right: 0, bottom: 34, left: 0 }).portrait, true);
  assert.equal(computeLayout(500, 500, { top: 0, right: 0, bottom: 0, left: 0 }).portrait, false);
});

for (const [w, h] of [[440, 320], [568, 320], [844, 390], [930, 430]]) {
  test(`jogo desenhado de lado (${w}x${h}) desvia dos botões do app`, () => {
    // Com a tela presa em pé, os cantos do app caem no lado esquerdo do desenho.
    const l = computeLayout(w, h, { top: 0, right: 0, bottom: 0, left: 0 }, true);
    const names = ['fire', 'weapon', 'map', 'pause', 'bars', 'objective'];
    const app = [{ x: 0, y: 0, w: 64, h: 64 }, { x: 0, y: h - 64, w: 104, h: 64 }];
    names.forEach((n, i) => {
      for (const m of names.slice(i + 1)) assert(!overlap(l[n], l[m]), `${n} sobre ${m}`);
      for (const corner of app) assert(!overlap(l[n], corner), `${n} no canto do app`);
      assert(l[n].x >= 0 && l[n].y >= 0 && l[n].x + l[n].w <= w && l[n].y + l[n].h <= h, `${n} fora da tela`);
    });
  });
}
