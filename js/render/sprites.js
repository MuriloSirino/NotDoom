import { mulberry32 } from '../sim/map.js';

export const CELL = 64;
export const COLUMNS = 8;
const FRAMES = ['walk0', 'walk1', 'attack', 'hurt', 'dead'];
const ENEMY_TYPES = ['crawler', 'spitter', 'watcher', 'brute', 'guardian'];
const PROPS = ['health', 'armor', 'shells', 'cells', 'shotgun', 'plasma', 'key_red', 'key_blue', 'key_yellow',
  'p_plasma', 'p_acid', 'p_bolt', 'p_fire', 'dot', 'shadow'];

const SLOTS = [...ENEMY_TYPES.flatMap((t) => FRAMES.map((f) => `${t}_${f}`)), ...PROPS];
const slotIndex = new Map(SLOTS.map((name, i) => [name, i]));
export const slot = (name) => slotIndex.get(name);

const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// Mini motor de pixel art: volumes sombreados por luz de cima/esquerda, em degraus de cor.
function createPainter() {
  const px = new Array(CELL * CELL).fill(null);
  const set = (x, y, color, glow = false) => {
    const i = Math.round(x);
    const j = Math.round(y);
    if (i >= 0 && j >= 0 && i < CELL && j < CELL) px[j * CELL + i] = { color, glow };
  };
  const ramp = (color, light) => {
    const step = Math.round(Math.max(0, Math.min(1, light)) * 6) / 6;
    return step < 0.5 ? mix([color[0] * 0.22, color[1] * 0.2, color[2] * 0.32], color, step * 2) : mix(color, [255, 250, 225], (step - 0.5) * 0.75);
  };
  const p = {
    px, set,
    ball(cx, cy, rx, ry, color, bright = 0) {
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          const d = nx * nx + ny * ny;
          if (d > 1) continue;
          const nz = Math.sqrt(1 - d);
          const dither = (x + y) % 2 ? 0.035 : -0.035;
          set(x, y, ramp(color, 0.12 + Math.max(0, -nx * 0.42 - ny * 0.62 + nz * 0.6) * 0.72 + bright + dither));
        }
      }
    },
    limb(x0, y0, x1, y1, r0, r1, color, bright = 0) {
      const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const r = r0 + (r1 - r0) * k;
        p.ball(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r, r, color, bright);
      }
    },
    light(cx, cy, rx, ry, color) {
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (d <= 1) set(x, y, d < 0.35 ? mix(color, [255, 255, 255], 0.65) : color, true);
        }
      }
    },
    rect(x0, y0, w, h, color, glow = false) {
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          const k = glow ? 1 : y === y0 || x === x0 ? 1.35 : y === y0 + h - 1 || x === x0 + w - 1 ? 0.55 : 1;
          set(x, y, color.map((v) => Math.min(255, v * k)), glow);
        }
      }
    },
    tooth(x, y, h, dir = 1) {
      for (let i = 0; i < h; i++) for (let j = -Math.floor((h - i) / 3); j <= (h - i) / 3; j++) set(x + j, y + i * dir, [240, 232, 205]);
    },
    outline() {
      const copy = px.slice();
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          if (copy[y * CELL + x]) continue;
          const solid = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => {
            const n = x + i >= 0 && x + i < CELL && y + j >= 0 && y + j < CELL && copy[(y + j) * CELL + x + i];
            return n && !n.glow;
          });
          if (solid) px[y * CELL + x] = { color: [14, 8, 18], glow: false };
        }
      }
    },
    speckle(color, amount, seed) {
      const rng = mulberry32(seed);
      px.forEach((v) => { if (v && !v.glow && rng() < amount) v.color = mix(v.color, color, 0.5); });
    },
    tint(color, k) { px.forEach((v) => { if (v) v.color = mix(v.color, color, k); }); },
  };
  return p;
}

const GOO = { crawler: [255, 150, 40], spitter: [150, 255, 60], watcher: [90, 230, 255], brute: [190, 120, 255], guardian: [255, 210, 80] };
export const gooColor = (type) => GOO[type].map((v) => v / 255);

function puddle(p, body, goo, seed) {
  const rng = mulberry32(seed);
  p.ball(32, 58, 25, 5, goo);
  for (let i = 0; i < 7; i++) p.ball(14 + rng() * 36, 55 + rng() * 5, 3 + rng() * 5, 2 + rng() * 3, i % 2 ? body : goo);
  p.ball(30, 53, 12, 6, body);
}

const DRAW = {
  crawler(p, f) {
    const body = [196, 66, 40];
    const leg = [120, 40, 44];
    const step = f === 'walk1' ? 3 : 0;
    const jaw = f === 'attack' ? 6 : 1;
    for (const s of [-1, 1]) {
      [[12, 26, 0], [15, 24, 1], [11, 20, 2]].forEach(([dx, reach, i]) => {
        const lift = (i % 2 ? step : 3 - step) * 1.3;
        const kx = 32 + s * (dx + 8);
        p.limb(32 + s * 8, 42, kx, 30 + i * 4 - lift, 3, 2.4, leg);
        p.limb(kx, 30 + i * 4 - lift, 32 + s * reach, 60 - lift, 2.4, 1.2, leg);
      });
    }
    p.ball(32, 36, 15, 11, body);
    for (let i = 0; i < 4; i++) p.limb(23 + i * 6, 29, 21 + i * 7, 20, 2, 0.8, [90, 34, 44]);
    p.ball(32, 45, 12, 9, body, 0.08);
    p.rect(24, 48 - (jaw > 3 ? 2 : 0), 17, 3 + jaw, [40, 8, 16]);
    for (let i = 0; i < 4; i++) { p.tooth(26 + i * 4, 48 - (jaw > 3 ? 2 : 0), 4); p.tooth(26 + i * 4, 51 + jaw, 4, -1); }
    for (const s of [-1, 1]) { p.light(32 + s * 6, 41, 2.6, 2.2, [255, 220, 40]); p.light(32 + s * 10, 37, 1.4, 1.4, [255, 180, 30]); }
  },
  spitter(p, f) {
    const skin = [92, 140, 58];
    const dark = [58, 88, 48];
    const swing = f === 'walk1' ? 3 : -3;
    for (const s of [-1, 1]) {
      p.limb(32 + s * 5, 44, 32 + s * 8 + (s * swing) / 3, 54, 4.5, 3.4, dark);
      p.limb(32 + s * 8 + (s * swing) / 3, 54, 32 + s * 10, 61 - (s * swing > 0 ? 2 : 0), 3, 3, dark);
      const hand = f === 'attack' ? 26 : 46 + (s * swing) / 2;
      p.limb(32 + s * 11, 28, 32 + s * 19, 36, 3.6, 2.8, skin);
      p.limb(32 + s * 19, 36, 32 + s * 21, hand, 2.6, 1.8, skin);
      for (let i = -1; i <= 1; i++) p.limb(32 + s * 21, hand, 32 + s * 21 + i * 3, hand + (f === 'attack' ? -4 : 5), 1, 0.6, [210, 220, 170]);
    }
    p.ball(32, 36, 12, 13, skin);
    p.ball(32, 40, 8, 8, [150, 190, 90], 0.06);
    p.ball(32, 17, 10, 9, skin, 0.05);
    for (const s of [-1, 1]) { p.limb(32 + s * 8, 12, 32 + s * 14, 4, 2, 0.8, dark); p.light(32 + s * 4.5, 15, 2.2, 1.7, [230, 255, 80]); }
    const open = f === 'attack';
    p.ball(32, 27, open ? 9 : 7, open ? 8 : 6, [170, 220, 70], 0.14);
    if (open) { p.light(32, 22, 5, 5, [170, 255, 50]); } else { p.rect(27, 21, 11, 2, [30, 40, 16]); }
    p.speckle([40, 70, 30], 0.1, 5);
  },
  watcher(p, f) {
    const shell = [84, 78, 132];
    const metal = [128, 134, 160];
    const sway = f === 'walk1' ? 3 : -3;
    for (let i = 0; i < 5; i++) {
      const x = 20 + i * 6;
      p.limb(x, 38, x + sway * (i % 2 ? 1 : -0.6), 52 + (i % 2) * 6, 2.6, 0.9, [110, 66, 132]);
    }
    p.ball(32, 26, 19, 18, shell);
    for (const s of [-1, 1]) {
      p.limb(32 + s * 16, 20, 32 + s * 25, 8, 3, 1, metal);
      p.limb(32 + s * 17, 30, 32 + s * 27, 34, 3, 1.4, metal);
      p.light(32 + s * 27, 34, 1.6, 1.6, [90, 230, 255]);
    }
    p.ball(32, 27, 12, 11, metal);
    p.ball(32, 27, 10, 9, [18, 16, 34]);
    const charge = f === 'attack';
    p.light(32, 27, charge ? 8.5 : 6, charge ? 7.5 : 5.5, charge ? [255, 90, 160] : [70, 210, 255]);
    p.rect(31, charge ? 21 : 23, 2, charge ? 13 : 9, [10, 12, 30]);
    p.speckle([40, 30, 80], 0.08, 8);
  },
  brute(p, f) {
    const rock = [112, 106, 124];
    const dark = [70, 64, 84];
    const crack = [200, 90, 255];
    const step = f === 'walk1' ? 2 : -2;
    for (const s of [-1, 1]) {
      p.limb(32 + s * 7, 44, 32 + s * 9, 58 - Math.max(0, s * step), 6.5, 6, dark);
      if (f === 'attack') {
        p.limb(32 + s * 15, 24, 32 + s * 24, 14, 6, 5.4, rock);
        p.ball(32 + s * 24, 9, 7.5, 7, rock, 0.1);
      } else {
        p.limb(32 + s * 17, 24, 32 + s * 24, 38 + s * step, 6, 5, rock);
        p.ball(32 + s * 24, 47 + s * step, 7, 7, rock, 0.06);
      }
    }
    p.ball(32, 32, 19, 17, rock);
    p.ball(22, 21, 9, 7, rock, 0.1);
    p.ball(42, 21, 9, 7, rock, 0.06);
    p.ball(32, 15, 8, 8, dark, 0.12);
    for (const [x, y] of [[26, 30], [27, 31], [28, 33], [28, 34], [30, 36], [31, 37], [33, 36], [35, 34], [36, 33], [37, 31], [39, 30], [32, 39], [32, 41], [33, 43]]) {
      p.set(x, y, crack, true); p.set(x + 1, y, crack, true);
    }
    for (const s of [-1, 1]) p.light(32 + s * 3.5, 15, 2, 1.4, [230, 130, 255]);
    p.rect(28, 19, 9, 2, [26, 16, 34]);
    p.speckle([60, 54, 74], 0.14, 11);
  },
  guardian(p, f) {
    const gold = [186, 136, 54];
    const steel = [92, 92, 108];
    const step = f === 'walk1' ? 2 : -2;
    for (const s of [-1, 1]) {
      p.limb(32 + s * 7, 44, 32 + s * 11, 53, 5, 4, steel);
      p.limb(32 + s * 11, 53, 32 + s * 10, 60 - Math.max(0, s * step), 4.4, 4.4, gold);
      p.limb(32 + s * 16, 24, 32 + s * 23, 34, 5, 4, steel);
      p.limb(32 + s * 23, 34, 32 + s * 24, f === 'attack' ? 34 : 44, 4.5, 5, gold);
      p.light(32 + s * 24, f === 'attack' ? 36 : 48, f === 'attack' ? 5 : 2.4, f === 'attack' ? 5 : 2.4, [255, 120, 40]);
      p.ball(32 + s * 17, 19, 9, 8, gold, 0.06);
      for (let i = 0; i < 3; i++) p.limb(32 + s * (13 + i * 4), 13 + i * 2, 32 + s * (14 + i * 6), 3 + i * 4, 1.8, 0.6, [225, 215, 190]);
    }
    p.ball(32, 32, 14, 16, gold);
    p.ball(32, 33, 8, 9, [30, 22, 30]);
    p.light(32, 33, f === 'attack' ? 7 : 5, f === 'attack' ? 7 : 5, [255, 80, 40]);
    p.ball(32, 13, 8, 9, steel, 0.06);
    p.rect(26, 9, 13, 3, [22, 16, 24]);
    for (const x of [28, 32, 36]) p.light(x, 10.5, 1.5, 1.3, [255, 50, 30]);
    p.speckle([90, 58, 30], 0.09, 14);
  },
};

const BODY = { crawler: [170, 60, 40], spitter: [84, 126, 54], watcher: [84, 78, 132], brute: [100, 94, 114], guardian: [170, 124, 50] };

function drawKey(p, color) {
  p.light(32, 22, 12, 12, color);
  p.light(32, 22, 6, 6, [30, 26, 36]);
  p.rect(29, 33, 7, 24, color, true);
  p.rect(36, 44, 8, 4, color, true);
  p.rect(36, 52, 6, 4, color, true);
  p.px.forEach((v, i) => { if (v && v.color[0] === 30) p.px[i] = null; });
}

function glowBall(p, color, r) {
  p.light(32, 32, r, r, color);
  for (let y = 0; y < CELL; y++) {
    for (let x = 0; x < CELL; x++) {
      const d = Math.hypot(x - 32, y - 32);
      if (d > r && d < r * 1.6 && (x + y) % 2 && ((x >> 1) + y) % 2) p.set(x, y, color.map((v) => v * 0.7), true);
    }
  }
}

const PROP_DRAW = {
  health(p) {
    p.rect(16, 34, 33, 24, [216, 222, 226]); p.rect(26, 29, 13, 5, [120, 126, 136]);
    p.rect(30, 38, 5, 16, [60, 240, 120], true); p.rect(24, 43, 17, 6, [60, 240, 120], true);
  },
  armor(p) {
    p.ball(32, 42, 15, 15, [70, 110, 170]); p.ball(20, 33, 7, 5, [90, 130, 190], 0.1); p.ball(44, 33, 7, 5, [90, 130, 190], 0.1);
    p.rect(27, 27, 11, 8, [20, 24, 36]); p.light(32, 44, 4, 4, [90, 220, 255]);
  },
  shells(p) {
    p.rect(16, 42, 33, 16, [122, 62, 38]);
    for (let i = 0; i < 5; i++) { p.rect(18 + i * 6, 30, 5, 13, [210, 54, 44]); p.rect(18 + i * 6, 39, 5, 4, [230, 190, 90]); }
  },
  cells(p) {
    p.rect(20, 30, 25, 28, [70, 80, 100]); p.rect(27, 26, 11, 5, [140, 150, 170]);
    p.rect(24, 35, 17, 18, [70, 200, 255], true); p.rect(24, 43, 17, 2, [220, 250, 255], true);
  },
  shotgun(p) {
    p.limb(8, 48, 24, 45, 4, 3, [130, 78, 42]); p.rect(22, 40, 14, 9, [90, 94, 104]);
    p.rect(34, 40, 24, 4, [140, 146, 158]); p.rect(34, 45, 18, 4, [130, 78, 42]);
  },
  plasma(p) {
    p.rect(10, 40, 18, 12, [70, 76, 96]); p.rect(26, 38, 22, 14, [96, 104, 130]); p.rect(48, 42, 9, 6, [150, 160, 190]);
    p.rect(29, 41, 15, 4, [70, 200, 255], true); p.limb(18, 50, 15, 58, 3, 3, [50, 54, 70]);
  },
  key_red: (p) => drawKey(p, [255, 60, 50]),
  key_blue: (p) => drawKey(p, [70, 140, 255]),
  key_yellow: (p) => drawKey(p, [255, 220, 60]),
  p_plasma: (p) => glowBall(p, [80, 200, 255], 15),
  p_acid: (p) => glowBall(p, [160, 255, 50], 15),
  p_bolt: (p) => glowBall(p, [255, 90, 170], 13),
  p_fire: (p) => glowBall(p, [255, 130, 40], 16),
  dot(p) { p.rect(0, 0, 64, 64, [255, 255, 255], true); },
  shadow(p) {
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const d = Math.hypot(x - 32, y - 32);
      if (d < 20 || (d < 29 && ((x >> 1) + (y >> 1)) % 2)) p.set(x, y, [10, 8, 14]);
    }
  },
};

const NO_OUTLINE = new Set(['dot', 'shadow', 'p_plasma', 'p_acid', 'p_bolt', 'p_fire']);

function paintSprite(name) {
  const p = createPainter();
  if (PROP_DRAW[name]) PROP_DRAW[name](p);
  else {
    const [type, frame] = name.split('_');
    if (frame === 'dead') puddle(p, BODY[type], GOO[type], type.length);
    else DRAW[type](p, frame);
    if (frame === 'hurt') p.tint([255, 235, 215], 0.55);
  }
  if (!NO_OUTLINE.has(name)) p.outline();
  return p.px;
}

// Alfa: 0 vazio, 255 iluminado pela cena, 128 brilha sozinho.
export function atlasPixels() {
  const size = CELL * COLUMNS;
  const data = new Uint8Array(size * size * 4);
  SLOTS.forEach((name, i) => {
    const ox = (i % COLUMNS) * CELL;
    const oy = Math.floor(i / COLUMNS) * CELL;
    paintSprite(name).forEach((v, j) => {
      if (v) data.set([v.color[0], v.color[1], v.color[2], v.glow ? 128 : 255], ((oy + Math.floor(j / CELL)) * size + ox + (j % CELL)) * 4);
    });
  });
  return { data, size };
}

function toCanvas(pixels, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const image = new ImageData(w, h);
  pixels.forEach((v, i) => { if (v) image.data.set([...v.color, 255], i * 4); });
  canvas.getContext('2d').putImageData(image, 0, 0);
  return canvas;
}

export const drawSprite = (type, frame) => toCanvas(paintSprite(frame ? `${type}_${frame}` : type), CELL, CELL);

export function atlasCanvas() {
  const { data, size } = atlasPixels();
  const pixels = Array.from({ length: size * size }, (_, i) => (data[i * 4 + 3] ? { color: [...data.subarray(i * 4, i * 4 + 3)] } : null));
  return toCanvas(pixels, size, size);
}

// Armas em primeira pessoa, desenhadas de frente para a mira.
export function weaponPixels(weapon) {
  const p = createPainter();
  const steel = [104, 110, 126];
  const glove = [92, 72, 58];
  if (weapon === 'pistol') {
    p.ball(32, 60, 12, 12, glove); p.rect(27, 34, 11, 24, steel); p.rect(29, 28, 7, 8, [70, 74, 88]);
    p.rect(31, 25, 3, 4, [255, 150, 60], true); p.rect(28, 44, 9, 2, [40, 42, 52]); p.rect(28, 48, 9, 2, [40, 42, 52]);
    p.ball(24, 58, 5, 7, glove, 0.08); p.ball(41, 58, 5, 7, glove, 0.04);
  } else if (weapon === 'shotgun') {
    p.ball(20, 58, 9, 8, glove); p.ball(45, 62, 9, 8, glove);
    p.rect(26, 18, 6, 42, steel); p.rect(33, 18, 6, 42, steel); p.rect(27, 16, 4, 3, [16, 16, 22]); p.rect(34, 16, 4, 3, [16, 16, 22]);
    p.rect(24, 40, 17, 14, [140, 84, 44]); for (let i = 0; i < 4; i++) p.rect(24, 42 + i * 3, 17, 1, [84, 48, 28]);
    p.ball(21, 50, 5, 6, glove, 0.1); p.rect(31, 13, 3, 5, [255, 190, 70], true);
  } else {
    p.ball(18, 60, 9, 8, glove); p.ball(47, 62, 9, 8, glove);
    p.rect(20, 34, 25, 30, [74, 80, 104]); p.rect(24, 22, 17, 16, [96, 104, 134]); p.rect(27, 14, 11, 10, [60, 64, 84]);
    p.rect(30, 12, 5, 12, [80, 210, 255], true); for (let i = 0; i < 4; i++) p.rect(24, 40 + i * 5, 17, 2, [80, 210, 255], true);
    p.ball(19, 54, 5, 6, glove, 0.1);
  }
  p.outline();
  const data = new Uint8Array(CELL * CELL * 4);
  p.px.forEach((v, i) => { if (v) data.set([...v.color, v.glow ? 128 : 255], i * 4); });
  return { data, size: CELL };
}
