import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../../js/audio.js';

const param = () => ({ value: 0, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(v) { this.value = v; } });
let contexts = [];
class FakeContext {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'suspended'; this.sources = []; this.gains = []; this.destination = {}; contexts.push(this); }
  node(extra) { return { connect(n) { return n; }, disconnect() {}, ...extra }; }
  createGain() { const g = this.node({ gain: param() }); this.gains.push(g); return g; }
  source(extra) { const s = this.node({ start() {}, stop() {}, onended: null, frequency: param(), detune: param(), playbackRate: param(), ...extra }); this.sources.push(s); return s; }
  createOscillator() { return this.source({ type: 'sine' }); }
  createBufferSource() { return this.source({ buffer: null }); }
  createBuffer(c, n) { const d = new Float32Array(n); return { getChannelData: () => d }; }
  createBiquadFilter() { return this.node({ frequency: param(), Q: param(), type: '' }); }
  createStereoPanner() { return this.node({ pan: param() }); }
  createDynamicsCompressor() { return this.node({ threshold: param(), ratio: param() }); }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
}
const make = () => { contexts = []; return createAudio(FakeContext); };

test('nada é criado antes do primeiro toque', () => {
  const a = make();
  a.play('shot', { weapon: 'pistol' });
  a.update();
  assert.equal(contexts.length, 0);
  a.unlock();
  a.unlock();
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].state, 'running');
});

test('mudo pedido antes do primeiro toque continua valendo', () => {
  const a = make();
  a.setMuted(true);
  a.unlock();
  assert.equal(contexts[0].gains[0].gain.value, 0);
  a.setMuted(false);
  assert(contexts[0].gains[0].gain.value > 0);
});

test('mudo e pausa são independentes', () => {
  const a = make();
  a.unlock();
  const [ctx] = contexts;
  a.setPaused(true);
  assert.equal(ctx.state, 'suspended');
  a.setMuted(true);
  a.setPaused(false);
  assert.equal(ctx.state, 'running');
  assert.equal(ctx.gains[0].gain.value, 0);
  a.setPaused(true);
  a.setMuted(false);
  assert.equal(ctx.state, 'suspended');
});

test('no máximo 16 efeitos ao mesmo tempo, e termina libera vaga', () => {
  const a = make();
  a.unlock();
  for (let i = 0; i < 100; i++) a.play('hit', {});
  assert.equal(a.voices, 16);
  const ctx = contexts[0];
  ctx.currentTime = 10;
  a.play('hit', {});
  assert.equal(a.voices, 1);
});

test('todo evento do jogo pode ser tocado e aparelho sem áudio não quebra', () => {
  const events = ['shot', 'hit', 'kill', 'hurt', 'pickup', 'door', 'denied', 'wave', 'waveClear', 'secret', 'message', 'checkpoint', 'dead', 'won', 'projectile', 'windup', 'alert', 'spawn', 'switch', 'spark'];
  const a = make();
  a.unlock();
  for (const type of events) a.play(type, { weapon: 'shotgun', pan: 0.5, distance: 3 });
  const none = createAudio(undefined);
  none.unlock(); none.setMuted(true); none.setPaused(true); none.setIntensity(1); none.update();
  for (const type of events) none.play(type, {});
});
