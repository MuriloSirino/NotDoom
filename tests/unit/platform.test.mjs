import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../support/fake-playloop.js';
import { createPlatform } from '../../js/platform.js';

const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const advance = async (t, ms) => { t.mock.timers.tick(ms); await flush(); };
const setup = (t, options) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fake = globalThis.createFakePlayloop(options);
  return { fake, platform: createPlatform(fake.sdk) };
};
const saves = (fake) => fake.calls.filter((c) => c[0] === 'save').map((c) => c[1].n);

test('load repete até dar certo e só então libera ready', async (t) => {
  const { fake, platform } = setup(t, { saved: { n: 7 }, loadFailures: 2 });
  let result;
  platform.load().then((v) => { result = v; });
  await flush();
  platform.ready();
  assert.equal(fake.count('ready'), 0);
  await advance(t, 250);
  assert.equal(result, undefined);
  await advance(t, 500);
  assert.deepEqual(result, { n: 7 });
  platform.ready();
  platform.ready();
  assert.equal(fake.count('ready'), 1);
});

test('load sem resposta é repetido e a resposta atrasada não atrapalha', async (t) => {
  const { fake, platform } = setup(t, { saved: { n: 1 } });
  const real = fake.sdk.load;
  let late;
  fake.sdk.load = () => { fake.sdk.load = real; return new Promise((r) => { late = r; }); };
  const results = [];
  platform.load().then((v) => results.push(v));
  await flush();
  await advance(t, 2499);
  assert.equal(results.length, 0);
  await advance(t, 1);
  await advance(t, 250);
  late({ n: 99 });
  await flush();
  assert.deepEqual(results, [{ n: 1 }]);
});

test('salvar durante uma gravação guarda só o mais novo', async (t) => {
  const { fake, platform } = setup(t);
  platform.save({ n: 1 });
  platform.save({ n: 2 });
  platform.save({ n: 3 });
  await flush();
  assert.deepEqual(saves(fake), [1, 3]);
  assert.deepEqual(fake.saved, { n: 3 });
});

test('gravação que falha é repetida com o dado mais novo', async (t) => {
  const { fake, platform } = setup(t, { saveFailures: 1 });
  platform.save({ n: 1 });
  await flush();
  platform.save({ n: 2 });
  await advance(t, 250);
  assert.deepEqual(saves(fake), [1, 2]);
  assert.deepEqual(fake.saved, { n: 2 });
});

test('gravação que falha sem outra nova repete a mesma', async (t) => {
  const { fake, platform } = setup(t, { saveFailures: 2 });
  const data = { n: 1 };
  platform.save(data);
  data.n = 50; // mudar depois não pode afetar o que foi pedido
  await flush();
  await advance(t, 250);
  await advance(t, 500);
  assert.deepEqual(saves(fake), [1, 1, 1]);
});

test('start e complete valem uma vez por partida', (t) => {
  const { fake, platform } = setup(t);
  platform.complete();
  platform.start();
  platform.start();
  platform.complete();
  platform.complete();
  platform.start();
  assert.deepEqual(fake.calls.map((c) => c[0]), ['start', 'complete', 'start']);
});

test('score só é enviado quando muda, e de novo a cada partida', (t) => {
  const { fake, platform } = setup(t);
  platform.score(10);
  platform.score(10);
  platform.score(20);
  assert.deepEqual(fake.calls, [['score', 10], ['score', 20]]);
  platform.start();
  platform.score(20);
  assert.deepEqual(fake.calls.at(-1), ['score', 20]);
});

test('load que sempre demora 3 s ainda funciona', async (t) => {
  const { fake, platform } = setup(t);
  fake.sdk.load = () => new Promise((r) => { setTimeout(() => r({ n: 3 }), 3000); });
  let result;
  platform.load().then((v) => { result = v; });
  await flush();
  for (let i = 0; i < 13; i++) await advance(t, 250);
  assert.deepEqual(result, { n: 3 });
});

test('gravação antiga que termina atrasada não fica por cima da nova', async (t) => {
  const { fake, platform } = setup(t);
  const real = fake.sdk.save;
  fake.sdk.save = (data) => { fake.sdk.save = real; return new Promise((r) => { setTimeout(() => { fake.saved = data; r(); }, 9500); }); };
  platform.save({ n: 'velho' });
  platform.save({ n: 'novo' });
  await flush();
  for (let i = 0; i < 44; i++) await advance(t, 250);
  assert.deepEqual(fake.saved, { n: 'novo' });
});
