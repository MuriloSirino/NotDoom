import { mulberry32 } from '../sim/map.js';

const S = 64;

// Paletas por área: parede, detalhe, piso, teto, faixa que brilha e cor da luz ambiente das lâmpadas.
export const THEMES = [
  { wall: [74, 88, 104], trim: [44, 54, 68], floor: [70, 76, 86], ceil: [46, 52, 62], glow: [90, 220, 255], lamp: [0.78, 0.94, 1.04] },
  { wall: [128, 84, 54], trim: [72, 46, 32], floor: [94, 78, 66], ceil: [58, 46, 40], glow: [255, 170, 60], lamp: [1.04, 0.85, 0.65] },
  { wall: [104, 126, 112], trim: [54, 74, 66], floor: [84, 98, 92], ceil: [52, 64, 60], glow: [110, 255, 130], lamp: [0.77, 1.04, 0.82] },
  { wall: [98, 68, 112], trim: [54, 36, 68], floor: [78, 64, 88], ceil: [48, 38, 56], glow: [255, 70, 150], lamp: [1.04, 0.69, 0.92] },
  { wall: [116, 100, 70], trim: [58, 48, 34], floor: [82, 74, 62], ceil: [50, 44, 38], glow: [255, 70, 40], lamp: [1.04, 0.70, 0.59] },
];

const clamp = (v) => Math.max(0, Math.min(255, v));

function paint(fn) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  const image = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const [r, gr, b, glow = 0] = fn(x, y);
      // O alfa guarda quanto o ponto brilha sozinho: 255 = nada, 1 = tudo.
      image.data.set([clamp(r), clamp(gr), clamp(b), 255 - Math.round(glow * 200)], (y * S + x) * 4);
    }
  }
  return { data: image.data, size: S };
}

const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

function noiseField(seed) {
  const rng = mulberry32(seed);
  const cells = Float32Array.from({ length: S * S }, () => rng());
  const at = (x, y) => cells[((y + S) % S) * S + ((x + S) % S)];
  // Grão fino somado a manchas largas.
  return (x, y) => at(x, y) * 0.5 + at(x >> 2, (y >> 2) + 20) * 0.3 + at((x >> 4) + 40, (y >> 4) + 40) * 0.2;
}

// Relevo de um painel: claro em cima/esquerda, escuro embaixo/direita.
function bevel(x, y, x0, y0, w, h) {
  const i = x - x0;
  const j = y - y0;
  if (i < 0 || j < 0 || i >= w || j >= h) return 0;
  if (i === 0 || j === 0) return 1.35;
  if (i === w - 1 || j === h - 1) return 0.55;
  return 1;
}

export function wallTexture(area) {
  const t = THEMES[area];
  const n = noiseField(area + 1);
  return paint((x, y) => {
    const grain = 0.78 + n(x, y) * 0.42;
    if (y < 5 || y > 57) return shade(t.trim, grain * (y === 4 || y === 58 ? 0.5 : y === 0 || y === 57 ? 1.4 : 1));
    if (y >= 26 && y <= 30) {
      if (y === 26 || y === 30) return shade(t.trim, 0.6);
      const on = (x >> 2) % 8 !== 0;
      return on ? [...shade(t.glow, 0.85 + n(x, 3) * 0.15), 1] : shade(t.trim, 0.8);
    }
    const upper = y < 26;
    const w = area % 2 ? 32 : upper ? 64 : 32;
    const x0 = Math.floor(x / w) * w;
    const b = upper ? bevel(x, y, x0, 5, w, 21) : bevel(x, y, x0, 31, w, 26);
    const base = upper ? t.wall : shade(t.wall, 0.86);
    const px = x - x0;
    const py = upper ? y - 5 : y - 31;
    const height = upper ? 21 : 26;
    const rivet = (px === 3 || px === w - 4) && (py === 3 || py === height - 4);
    if (rivet) return shade(t.wall, 1.7);
    // Grade de ventilação e ferrugem escorrendo dão variedade.
    if (!upper && x0 === 32 && px > 7 && px < 25 && py > 6 && py < 19) return shade(t.trim, py % 3 === 0 ? 0.35 : 1.2);
    const drip = n(x, 7) > 0.66 ? 1 - Math.max(0, 0.35 - py * 0.012) : 1;
    return shade(base, grain * b * drip);
  });
}

export function floorTexture(area) {
  const t = THEMES[area];
  const n = noiseField(area + 31);
  return paint((x, y) => {
    const b = bevel(x, y, (x >> 5) << 5, (y >> 5) << 5, 32, 32);
    const grain = 0.72 + n(x, y) * 0.5;
    const odd = ((x >> 5) + (y >> 5)) & 1;
    const tread = odd && (x + y) % 8 < 2 && (x % 32) > 3 && (y % 32) > 3 && (x % 32) < 28 && (y % 32) < 28;
    return shade(t.floor, grain * (b === 1 ? 1 : b < 1 ? 0.5 : 1.15) * (tread ? 1.3 : 1));
  });
}

export function ceilingTexture(area) {
  const t = THEMES[area];
  const n = noiseField(area + 61);
  return paint((x, y) => {
    const beam = x % 32 < 5;
    const b = beam ? (x % 32 === 0 ? 1.4 : x % 32 === 4 ? 0.5 : 1.05) : y % 16 === 0 ? 0.6 : 0.85;
    return shade(beam ? t.trim : t.ceil, b * (0.75 + n(x, y) * 0.45));
  });
}

const DOOR_COLORS = {
  common: [[96, 104, 112], [255, 200, 90]], arena: [[92, 78, 74], [255, 60, 40]], shortcut: [[70, 82, 92], [230, 240, 255]],
  red: [[120, 50, 46], [255, 50, 40]], blue: [[48, 68, 128], [70, 140, 255]], yellow: [[128, 108, 44], [255, 225, 60]],
};

export function doorTexture(kind) {
  const [base, light] = DOOR_COLORS[kind];
  const n = noiseField(kind.length + 90);
  return paint((x, y) => {
    const grain = 0.8 + n(x, y) * 0.35;
    const edge = x < 4 || x > 59 || y < 4 || y > 59;
    if (edge) return shade(base, grain * 0.5);
    if (x === 31 || x === 32) return shade(base, 0.3);
    if (Math.abs(y - 32) < 9 && Math.abs(x - 32) < 11) {
      if (Math.abs(y - 32) > 6 || Math.abs(x - 32) > 8) return shade(base, 0.4);
      return [...light, 1];
    }
    if (y > 48 && y < 57) return ((x + y) >> 2) % 2 ? shade(light, 0.7) : [24, 22, 22];
    const panel = bevel(x, y, x < 32 ? 6 : 34, 7, 24, 14);
    return shade(base, grain * (panel || 0.8));
  });
}
