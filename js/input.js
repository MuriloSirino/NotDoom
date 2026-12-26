const STICK_RADIUS = 56;
const DEAD_ZONE = 0.12;
const TURN_PER_PIXEL = [0.0045, 0.0065, 0.009];
const KEY_TURN = 2.8;

const contains = (r, x, y) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;

export function createInput() {
  const pointers = new Map();
  const keys = new Set();
  const stick = { active: false, ox: 0, oy: 0, x: 0, y: 0 };
  let layout = null;
  let perPixel = TURN_PER_PIXEL[1];
  let turn = 0;
  let firePulse = false;
  let weaponPulse = false;

  const hasRole = (role) => [...pointers.values()].some((p) => p.role === role);

  function down(id, x, y) {
    if (!layout) return;
    let role = 'look';
    if (contains(layout.fire, x, y)) { role = 'fire'; firePulse = true; }
    else if (contains(layout.weapon, x, y)) { role = 'weapon'; weaponPulse = true; }
    else if (x < layout.w / 2) role = hasRole('move') ? 'none' : 'move';
    pointers.set(id, { role, x, y });
    if (role === 'move') Object.assign(stick, { active: true, ox: x, oy: y, x: 0, y: 0 });
  }

  function move(id, x, y) {
    const p = pointers.get(id);
    if (!p) return;
    if (p.role === 'look' || p.role === 'fire') turn += (x - p.x) * perPixel;
    if (p.role === 'move') {
      const dx = (x - stick.ox) / STICK_RADIUS;
      const dy = (y - stick.oy) / STICK_RADIUS;
      const size = Math.hypot(dx, dy);
      const k = size < DEAD_ZONE ? 0 : 1 / Math.max(1, size);
      stick.x = dx * k;
      stick.y = dy * k;
    }
    p.x = x;
    p.y = y;
  }

  function up(id) {
    const p = pointers.get(id);
    pointers.delete(id);
    if (p?.role === 'move') Object.assign(stick, { active: false, x: 0, y: 0 });
  }

  function releaseAll() {
    pointers.clear();
    keys.clear();
    Object.assign(stick, { active: false, x: 0, y: 0 });
    turn = 0;
    firePulse = false;
    weaponPulse = false;
  }

  const axis = (positive, negative) => (positive.some((k) => keys.has(k)) ? 1 : 0) - (negative.some((k) => keys.has(k)) ? 1 : 0);

  function sample(dt = 1 / 60) {
    const clamp = (v) => Math.max(-1, Math.min(1, v)) + 0;
    const input = {
      forward: clamp((0 - stick.y) + axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'])),
      strafe: clamp(stick.x + axis(['KeyD'], ['KeyA'])),
      turn: turn + axis(['ArrowRight', 'KeyE'], ['ArrowLeft', 'KeyQ']) * KEY_TURN * dt,
      fire: firePulse || hasRole('fire') || keys.has('Space'),
      nextWeapon: weaponPulse,
    };
    turn = 0;
    firePulse = false;
    weaponPulse = false;
    return input;
  }

  return {
    down, move, up, releaseAll, sample, stick,
    get firing() { return hasRole('fire'); },
    key(code, pressed) { if (pressed) { if (code === 'Tab' && !keys.has(code)) weaponPulse = true; keys.add(code); } else keys.delete(code); },
    setLayout(l) { layout = l; },
    setSensitivity(level) { perPixel = TURN_PER_PIXEL[level]; },
  };
}

// toStage converte o ponto da tela para o desenho do jogo, que pode estar de lado.
export function bindInput(el, input, toStage = (x, y) => [x, y]) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* o ponteiro já pode ter sumido */ }
    input.down(e.pointerId, ...toStage(e.clientX, e.clientY));
  });
  el.addEventListener('pointermove', (e) => input.move(e.pointerId, ...toStage(e.clientX, e.clientY)));
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, (e) => input.up(e.pointerId));
  for (const type of ['touchstart', 'touchmove', 'contextmenu']) el.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  addEventListener('keydown', (e) => { if (e.code === 'Tab') e.preventDefault(); input.key(e.code, true); });
  addEventListener('keyup', (e) => input.key(e.code, false));
  addEventListener('blur', () => input.releaseAll());
}
