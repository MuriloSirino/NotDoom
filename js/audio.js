const MAX_VOICES = 16;
const BPM = 118;
const STEP = 60 / BPM / 4; // semicolcheia
const VOLUME = 0.55;

// Efeitos: camadas de tom (T) ou ruído filtrado (N): frequência inicial e final, duração, volume.
const T = (f0, f1, dur, vol, wave = 'square', delay = 0) => ({ f0, f1, dur, vol, wave, delay });
const N = (f0, f1, dur, vol, delay = 0) => ({ f0, f1, dur, vol, noise: true, delay });
const EFFECTS = {
  shot_pistol: [N(3200, 500, 0.12, 0.5), T(420, 70, 0.1, 0.32)],
  shot_shotgun: [N(2400, 180, 0.34, 0.9), T(180, 38, 0.26, 0.55, 'sawtooth'), N(4200, 3000, 0.04, 0.2, 0.36), N(3000, 4000, 0.04, 0.2, 0.46)],
  shot_plasma: [T(980, 240, 0.1, 0.22, 'sawtooth'), T(1500, 500, 0.07, 0.1)],
  hit: [N(1400, 400, 0.07, 0.28), T(210, 110, 0.06, 0.16)],
  kill: [N(900, 120, 0.32, 0.5), T(260, 46, 0.34, 0.34, 'sawtooth')],
  hurt: [T(190, 70, 0.2, 0.42, 'sawtooth'), N(700, 200, 0.14, 0.32)],
  pickup: [T(620, 620, 0.06, 0.18), T(930, 930, 0.1, 0.18, 'square', 0.06)],
  key: [T(523, 523, 0.09, 0.22), T(659, 659, 0.09, 0.22, 'square', 0.09), T(784, 784, 0.09, 0.22, 'square', 0.18), T(1046, 1046, 0.3, 0.22, 'square', 0.27)],
  door: [N(500, 1100, 0.32, 0.3), T(70, 130, 0.32, 0.22, 'sawtooth')],
  denied: [T(150, 140, 0.12, 0.28), T(110, 100, 0.2, 0.28, 'square', 0.14)],
  wave: [T(330, 440, 0.32, 0.26, 'sawtooth'), T(330, 440, 0.32, 0.26, 'sawtooth', 0.38), T(330, 220, 0.5, 0.26, 'sawtooth', 0.76)],
  waveClear: [T(392, 392, 0.12, 0.22), T(523, 523, 0.12, 0.22, 'square', 0.12), T(784, 784, 0.36, 0.22, 'square', 0.24)],
  secret: [T(700, 1400, 0.2, 0.18, 'triangle'), T(900, 1800, 0.35, 0.18, 'triangle', 0.18)],
  dead: [T(240, 32, 1.1, 0.5, 'sawtooth'), N(600, 60, 0.9, 0.36)],
  won: [523, 659, 784, 1046, 1318].map((f, i) => T(f, f, i === 4 ? 0.8 : 0.16, 0.24, 'square', i * 0.15)),
  projectile: [T(520, 190, 0.18, 0.2, 'triangle'), N(900, 400, 0.12, 0.12)],
  windup: [T(120, 250, 0.26, 0.17, 'sawtooth')],
  alert: [T(170, 310, 0.14, 0.17, 'sawtooth'), T(310, 130, 0.2, 0.15, 'sawtooth', 0.13)],
  spawn: [T(90, 420, 0.4, 0.18, 'sawtooth')],
  switch: [N(2600, 2000, 0.04, 0.24), T(300, 420, 0.05, 0.14, 'square', 0.05)],
};

// Baixo original em mi menor: 8 compassos de 16 passos; 0 é pausa, os números são semitons a partir de E1.
const BASS = [
  [1, 0, 1, 1, 0, 1, 13, 0, 1, 0, 1, 1, 0, 4, 0, 6], [1, 0, 1, 1, 0, 1, 13, 0, 1, 0, 1, 1, 8, 0, 7, 0],
  [1, 0, 1, 1, 0, 1, 13, 0, 1, 0, 1, 1, 0, 4, 0, 6], [9, 0, 9, 9, 0, 9, 8, 0, 8, 0, 8, 8, 0, 6, 0, 4],
  [6, 0, 6, 6, 0, 6, 18, 0, 6, 0, 6, 6, 0, 9, 0, 8], [6, 0, 6, 6, 0, 6, 18, 0, 6, 0, 6, 6, 4, 0, 2, 0],
  [1, 0, 1, 1, 0, 1, 13, 0, 1, 0, 1, 1, 0, 4, 0, 6], [2, 0, 2, 2, 0, 2, 2, 0, 7, 0, 7, 7, 0, 8, 0, 7],
];
const LEAD = [25, 0, 0, 28, 0, 0, 32, 0, 30, 0, 0, 28, 0, 0, 27, 0];
const note = (semitone) => 41.2 * 2 ** ((semitone - 1) / 12);

export function createAudio(AudioContextClass) {
  let ctx = null;
  let master;
  let music;
  let noiseBuffer;
  let muted = false;
  let paused = false;
  let intensity = 0;
  let step = 0;
  let nextTime = 0;
  let ends = [];

  // O navegador pode recusar até o próximo toque, que tenta de novo.
  const resume = () => { ctx.resume()?.catch(() => {}); };

  function unlock() {
    if (ctx) { if (!paused && ctx.state !== 'running') resume(); return; }
    if (!AudioContextClass) return;
    try { ctx = new AudioContextClass(); } catch { return; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    music = ctx.createGain();
    music.gain.value = 0.34;
    music.connect(master);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    nextTime = ctx.currentTime + 0.1;
    if (!paused) resume();
  }

  function layer(l, start, output, volume = 1) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0002, l.vol * volume), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + l.dur);
    let source;
    if (l.noise) {
      source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(l.f0, start);
      filter.frequency.exponentialRampToValueAtTime(l.f1, start + l.dur);
      source.connect(filter);
      filter.connect(gain);
    } else {
      source = ctx.createOscillator();
      source.type = l.wave;
      source.frequency.setValueAtTime(l.f0, start);
      source.frequency.exponentialRampToValueAtTime(l.f1, start + l.dur);
      source.connect(gain);
    }
    gain.connect(output);
    source.start(start);
    source.stop(start + l.dur + 0.02);
  }

  function play(type, { weapon, item, pan = 0, distance = 0 } = {}) {
    if (!ctx || paused || muted) return;
    const name = type === 'shot' ? `shot_${weapon}` : item?.startsWith('key_') ? 'key' : type;
    const layers = EFFECTS[name];
    if (!layers) return;
    const now = ctx.currentTime;
    ends = ends.filter((t) => t > now);
    if (ends.length >= MAX_VOICES) return;
    ends.push(now + Math.max(...layers.map((l) => l.delay + l.dur)));
    let output = master;
    if (pan && ctx.createStereoPanner) {
      output = ctx.createStereoPanner();
      output.pan.value = Math.max(-1, Math.min(1, pan));
      output.connect(master);
    }
    const volume = 1 / (1 + distance * 0.16);
    for (const l of layers) layer(l, now + l.delay, output, volume);
  }

  function musicStep(at) {
    const bar = Math.floor(step / 16) % BASS.length;
    const beat = step % 16;
    const bass = BASS[bar][beat];
    if (bass) layer(T(note(bass), note(bass), STEP * 1.6, 0.42, 'sawtooth'), at, music);
    if (beat % 8 === 0) layer(T(130, 40, 0.16, 0.8, 'sine'), at, music);
    if (beat % 8 === 4) layer(N(2600, 900, 0.13, 0.3), at, music);
    if (intensity) {
      if (beat % 4 === 2) layer(T(130, 40, 0.13, 0.6, 'sine'), at, music);
      if (beat % 2 === 0) layer(N(9000, 7000, 0.04, 0.2), at, music);
      if (LEAD[beat]) layer(T(note(LEAD[beat] + (bar >= 4 && bar < 6 ? 5 : 0)), note(LEAD[beat]), STEP * 2.4, 0.13), at, music);
    } else if (beat % 4 === 2) layer(N(8000, 7000, 0.03, 0.09), at, music);
  }

  return {
    unlock, play,
    get voices() { return ends.length; },
    get muted() { return muted; },
    setIntensity(level) { intensity = level; },
    setMuted(value) { muted = value; if (ctx) master.gain.value = muted ? 0 : VOLUME; },
    setPaused(value) {
      paused = value;
      if (!ctx) return;
      if (paused) ctx.suspend()?.catch(() => {}); else resume();
    },
    // Agenda a música com folga curta; chamado a cada quadro.
    update() {
      if (!ctx || paused) return;
      if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
      while (nextTime < ctx.currentTime + 0.18) {
        if (!muted) musicStep(nextTime);
        nextTime += STEP;
        step++;
      }
    },
  };
}
