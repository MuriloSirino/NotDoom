// Cantos de cima reservados para os botões do Playloop.
export const APP_LEFT = { w: 64, h: 104 };
export const APP_RIGHT = { w: 64, h: 64 };

export function computeLayout(w, h, insets) {
  const { top, right, bottom, left } = insets;
  const scale = Math.max(1, Math.min(1.35, h / 400));
  const px = (n) => Math.round(n * scale);
  const gap = 10;
  const maxX = w - right - 14;
  const maxY = h - bottom - 12;
  const fireSize = px(96);
  const fire = { x: maxX - fireSize, y: maxY - fireSize, w: fireSize, h: fireSize };
  const weaponSize = px(62);
  const weapon = { x: maxX - weaponSize - px(12), y: fire.y - weaponSize - gap, w: weaponSize, h: weaponSize };
  const mapSize = px(76);
  const map = { x: w - right - APP_RIGHT.w - gap - mapSize, y: top + 8, w: mapSize, h: mapSize };
  const pause = { x: map.x - gap - 56, y: top + 8, w: 56, h: 56 };
  const objectiveSize = 44;
  const objective = { x: Math.min(w / 2 - objectiveSize / 2, pause.x - gap - objectiveSize), y: top + 8, w: objectiveSize, h: objectiveSize };
  const bars = { x: left + 14, y: maxY - 34, w: fire.x - gap - left - 14, h: 34 };
  return { w, h, portrait: h > w, fire, weapon, map, pause, objective, bars };
}
