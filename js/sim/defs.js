export const PLAYER = { r: 0.25, speed: 5, maxHp: 100, maxArmor: 100 };

export const WEAPONS = {
  pistol: { name: 'Pistola', damage: 12, interval: 0.28, pellets: 1, spread: 0.01, ammo: null },
  shotgun: { name: 'Escopeta', damage: 11, interval: 0.75, pellets: 8, spread: 0.11, ammo: 'shells' },
  plasma: { name: 'Plasma', damage: 16, interval: 0.1, pellets: 1, spread: 0.02, projectile: 14, ammo: 'cells' },
};
export const WEAPON_ORDER = ['pistol', 'shotgun', 'plasma'];
export const AMMO_MAX = { shells: 60, cells: 240 };

// range: distância em que começa a atacar; windup: aviso antes do dano; rest: pausa depois.
export const ENEMIES = {
  crawler: { name: 'Rastejante', hp: 30, speed: 3.6, damage: 8, points: 10, r: 0.3, range: 1.1, windup: 0.35, rest: 0.6, melee: true },
  spitter: { name: 'Cuspidor', hp: 45, speed: 2.2, damage: 10, points: 20, r: 0.32, range: 9, keep: 5, windup: 0.5, rest: 1.6, shot: { kind: 'acid', speed: 6, count: 1 } },
  watcher: { name: 'Vigia', hp: 60, speed: 2.6, damage: 8, points: 30, r: 0.34, range: 10, keep: 4, windup: 0.6, rest: 1.8, shot: { kind: 'bolt', speed: 6.5, count: 3, gap: 0.16 } },
  brute: { name: 'Bruto', hp: 180, speed: 1.5, damage: 25, points: 50, r: 0.42, range: 1.5, windup: 0.6, rest: 0.9, melee: true },
  guardian: { name: 'O Guardião', hp: 1800, speed: 2.4, damage: 22, points: 500, r: 0.6, range: 12, windup: 0.8, rest: 1.1, boss: true },
};

export const ITEMS = {
  health: { amount: 25 }, armor: { amount: 25 }, shells: { amount: 8 }, cells: { amount: 40 },
  shotgun: { ammo: 'shells', amount: 16 }, plasma: { ammo: 'cells', amount: 80 },
};

export const POINTS = { key: 200, secret: 100 };
export const MAX_ACTIVE = 24;
export const WAVE_ACTIVE = 8;
export const COLOR_NAMES = { red: 'vermelha', blue: 'azul', yellow: 'amarela' };

export const STORY = {
  start: 'Setor Zero. Todos sumiram. Você não está sozinho.',
  red: 'Chave vermelha. Algo ouviu você.',
  blue: 'Chave azul. O laboratório acordou.',
  yellow: 'Chave amarela. O elevador tem energia.',
  boss: 'O Guardião não deixa ninguém sair.',
  end: 'Luz do dia. Você escapou.',
};
