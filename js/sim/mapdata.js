// Mapa declarado como retângulos escavados numa grade cheia de parede.
// Retângulos: [x, y, largura, altura]. Áreas: 0 central, 1 depósito, 2 laboratório, 3 reator, 4 elevador.

export const START = { x: 30.5, y: 34.5, angle: 0 };

// pop: inimigos já presentes; loot: itens espalhados; pillars: blocos de cobertura.
export const ARENAS = [
  { id: 'central', area: 0, rect: [27, 27, 12, 12], main: true, pop: { crawler: 3 },
    pillars: [[30, 30, 2, 2], [35, 30, 2, 2]], loot: ['health', 'shells', 'shells', 'armor'] },

  { id: 'd1', area: 1, rect: [43, 33, 9, 11], main: true, pop: { crawler: 5 },
    pillars: [[47, 40, 1, 2]], items: [['shotgun', 46.5, 36.5]], loot: ['health', 'shells'] },
  { id: 'd2', area: 1, rect: [55, 33, 8, 11], main: false, pop: { crawler: 4, spitter: 1 },
    pillars: [[58, 38, 2, 1]], loot: ['shells', 'armor', 'health'] },
  { id: 'd3', area: 1, rect: [43, 19, 9, 10], main: true, pop: { crawler: 6, spitter: 2 },
    pillars: [[45, 22, 1, 1], [49, 25, 1, 1]], loot: ['shells', 'shells', 'health'] },
  { id: 'd4', area: 1, rect: [55, 18, 8, 11], main: false, pop: { crawler: 5, spitter: 3 },
    pillars: [[58, 22, 2, 2]], loot: ['shells', 'health', 'armor'] },
  { id: 'd6', area: 1, rect: [54, 2, 9, 12], main: true, pop: { crawler: 7, spitter: 2 },
    pillars: [[57, 5, 1, 2], [59, 9, 1, 2]], loot: ['shells', 'shells', 'health', 'armor'] },
  { id: 'd5', area: 1, rect: [43, 2, 8, 12], main: true, pop: {},
    pillars: [[45, 4, 1, 1], [48, 4, 1, 1], [45, 11, 1, 1], [48, 11, 1, 1]],
    items: [['key_red', 46.5, 7.5]], loot: ['health', 'health', 'shells', 'shells', 'shells'],
    wave: { key: 'red', shortcut: 'sc_red', spawns: { crawler: 8, spitter: 4 } } },

  { id: 'l1', area: 2, rect: [14, 27, 9, 10], main: true, pop: { crawler: 6, spitter: 2 },
    pillars: [[17, 30, 1, 1], [17, 34, 1, 1]], items: [['plasma', 19.5, 31.5]], loot: ['cells', 'health'] },
  { id: 'l2', area: 2, rect: [2, 25, 8, 12], main: true, pop: { crawler: 6, brute: 1, spitter: 1 },
    pillars: [[5, 29, 2, 2]], loot: ['cells', 'shells', 'health', 'armor'] },
  { id: 'l4', area: 2, rect: [14, 40, 9, 9], main: false, pop: { crawler: 6, spitter: 2 },
    pillars: [[17, 43, 1, 1], [19, 45, 1, 1]], loot: ['cells', 'shells', 'health'] },
  { id: 'l3', area: 2, rect: [2, 40, 9, 9], main: true, pop: { spitter: 4, brute: 1 },
    pillars: [[5, 43, 1, 2]], loot: ['shells', 'cells', 'health'] },
  { id: 'l5', area: 2, rect: [2, 52, 9, 10], main: true, pop: { crawler: 7, brute: 1, spitter: 1 },
    pillars: [[5, 56, 1, 2]], loot: ['cells', 'shells', 'health', 'armor'] },
  { id: 'l6', area: 2, rect: [14, 52, 8, 10], main: true, pop: {},
    pillars: [[16, 54, 1, 1], [19, 54, 1, 1], [16, 59, 1, 1], [19, 59, 1, 1]],
    items: [['key_blue', 17.5, 56.5]], loot: ['health', 'health', 'cells', 'cells', 'shells'],
    wave: { key: 'blue', shortcut: 'sc_blue', spawns: { crawler: 9, spitter: 5, brute: 2 } } },

  { id: 'r1', area: 3, rect: [27, 11, 12, 10], main: true, pop: { crawler: 7, watcher: 2 },
    pillars: [[30, 14, 1, 3], [35, 14, 1, 3]], loot: ['cells', 'shells', 'health'] },
  { id: 'r2', area: 3, rect: [27, 1, 11, 7], main: false, pop: { watcher: 3, spitter: 4 },
    pillars: [[30, 4, 1, 1], [34, 4, 1, 1]], loot: ['cells', 'health', 'armor'] },
  { id: 'r3', area: 3, rect: [15, 11, 9, 9], main: true, pop: { crawler: 7, watcher: 1, brute: 1 },
    pillars: [[19, 15, 1, 1]], loot: ['cells', 'shells', 'health'] },
  { id: 'r4', area: 3, rect: [14, 1, 9, 7], main: true, pop: { watcher: 3, spitter: 3 },
    pillars: [[17, 4, 1, 1]], loot: ['cells', 'cells', 'health', 'armor'] },
  { id: 'r5', area: 3, rect: [2, 1, 8, 8], main: true, pop: { crawler: 6, watcher: 2, brute: 1 },
    pillars: [[5, 5, 2, 1]], loot: ['cells', 'shells', 'health', 'health'] },
  { id: 'r6', area: 3, rect: [2, 12, 9, 9], main: true, pop: {},
    pillars: [[4, 14, 1, 1], [8, 14, 1, 1], [4, 18, 1, 1], [8, 18, 1, 1]],
    items: [['key_yellow', 6.5, 16.5]], loot: ['health', 'health', 'cells', 'cells', 'shells', 'armor'],
    wave: { key: 'yellow', shortcut: 'sc_yellow', spawns: { crawler: 11, spitter: 4, watcher: 3, brute: 2 } } },

  { id: 'e1', area: 4, rect: [27, 47, 14, 14], main: true, boss: true, pop: {},
    enemies: [['guardian', 33.5, 57.5]],
    pillars: [[30, 50, 2, 2], [36, 50, 2, 2], [30, 56, 2, 2], [36, 56, 2, 2]],
    loot: ['health', 'health', 'health', 'armor', 'armor', 'cells', 'cells', 'cells', 'shells', 'shells', 'shells'] },
];

// Corredores: rect + área + porta opcional [tipo, x, y, id?]. O resto da linha da porta vira parede.
export const LINKS = [
  { area: 0, rect: [39, 34, 4, 2], door: ['common', 40, 34] },
  { area: 1, rect: [52, 37, 3, 2], door: ['common', 53, 37] },
  { area: 1, rect: [46, 29, 2, 4], door: ['common', 46, 30] },
  { area: 1, rect: [58, 29, 2, 4], door: ['common', 58, 31] },
  { area: 1, rect: [52, 23, 3, 2], door: ['common', 53, 23] },
  { area: 1, rect: [59, 14, 2, 4], door: ['common', 59, 16] },
  { area: 1, rect: [51, 4, 3, 2], door: ['arena', 51, 4], arena: 'd5' },
  { area: 1, rect: [51, 10, 3, 2], door: ['arena', 51, 10], arena: 'd5' },
  { area: 1, rect: [42, 8, 1, 2], door: ['shortcut', 42, 8, 'sc_red'] },
  { area: 1, rect: [40, 8, 2, 22] },
  { area: 1, rect: [39, 28, 1, 2] },

  { area: 0, rect: [23, 31, 4, 2], door: ['red', 25, 31] },
  { area: 2, rect: [10, 29, 4, 2], door: ['common', 12, 29] },
  { area: 2, rect: [4, 37, 2, 3], door: ['common', 4, 38] },
  { area: 2, rect: [20, 37, 2, 3], door: ['common', 20, 38] },
  { area: 2, rect: [11, 43, 3, 2], door: ['common', 12, 43] },
  { area: 2, rect: [3, 49, 2, 3], door: ['common', 3, 50] },
  { area: 2, rect: [11, 54, 3, 2], door: ['arena', 13, 54], arena: 'l6' },
  { area: 2, rect: [11, 58, 3, 2], door: ['arena', 13, 58], arena: 'l6' },
  { area: 2, rect: [22, 55, 2, 2], door: ['shortcut', 22, 55, 'sc_blue'] },
  { area: 2, rect: [24, 37, 2, 20] },
  { area: 2, rect: [26, 37, 1, 2] },

  { area: 0, rect: [31, 21, 2, 6], door: ['blue', 31, 24] },
  { area: 3, rect: [34, 8, 2, 3], door: ['common', 34, 9] },
  { area: 3, rect: [24, 14, 3, 2], door: ['common', 25, 14] },
  { area: 3, rect: [23, 3, 4, 2], door: ['common', 25, 3] },
  { area: 3, rect: [18, 8, 2, 3], door: ['common', 18, 9] },
  { area: 3, rect: [10, 3, 4, 2], door: ['common', 12, 3] },
  { area: 3, rect: [3, 9, 2, 3], door: ['arena', 3, 11], arena: 'r6' },
  { area: 3, rect: [7, 9, 2, 3], door: ['arena', 7, 11], arena: 'r6' },
  { area: 3, rect: [5, 21, 2, 1], door: ['shortcut', 5, 21, 'sc_yellow'] },
  { area: 3, rect: [5, 22, 25, 2] },
  { area: 3, rect: [28, 24, 2, 3] },

  { area: 4, rect: [32, 39, 2, 8], door: ['yellow', 32, 41] },
  { area: 4, rect: [32, 46, 2, 1], door: ['arena', 32, 46], arena: 'e1' },
];

// Nichos escondidos: porta disfarçada, retângulo do nicho e prêmio.
export const SECRETS = [
  { area: 1, door: [58, 44], rect: [58, 45, 2, 2], loot: ['armor', 'health', 'shells'] },
  { area: 1, door: [55, 14], rect: [55, 15, 2, 2], loot: ['shells', 'shells', 'health'] },
  { area: 2, door: [8, 49], rect: [8, 50, 2, 1], loot: ['armor'] },
  { area: 2, door: [17, 37], rect: [17, 38, 2, 1], loot: ['cells'] },
  { area: 3, door: [14, 16], rect: [12, 16, 2, 2], loot: ['cells', 'cells', 'armor'] },
  { area: 3, door: [10, 7], rect: [11, 7, 2, 2], loot: ['health', 'health', 'cells'] },
];
