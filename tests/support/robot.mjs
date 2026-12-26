import { wrapAngle } from '../../js/sim/combat.js';

// Jogador automático: atira em quem vê e, sem ninguém à vista, segue a seta do objetivo.
// Com rush, nunca para de correr até o objetivo e arrasta os inimigos atrás de si.
export function robotInput(game, { rush = false } = {}) {
  const { player, enemies } = game.state;
  let target = null;
  let best = 14;
  for (const e of enemies) {
    if (e.mode === 'dead' || (e.type === 'guardian' && e.mode === 'sleep')) continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < best && game.world.lineOfSight(player.x, player.y, e.x, e.y)) { best = d; target = e; }
  }
  const input = { forward: 0, strafe: 0, turn: 0, fire: false, nextWeapon: false };
  if (target) {
    input.turn = wrapAngle(Math.atan2(target.y - player.y, target.x - player.x) - player.angle);
    input.fire = true;
    const goal = rush && game.objective();
    if (goal) {
      const side = Math.atan2(goal.y - player.y, goal.x - player.x) - (player.angle + input.turn);
      input.forward = Math.cos(side);
      input.strafe = Math.sin(side);
    }
    return input;
  }
  const goal = game.objective();
  if (goal) {
    const angle = Math.atan2(goal.y - player.y, goal.x - player.x);
    input.turn = wrapAngle(angle - player.angle);
    input.forward = 1;
  }
  return input;
}
