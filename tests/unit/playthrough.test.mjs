import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../js/sim/game.js';
import { robotInput } from '../support/robot.mjs';

for (const seed of [1, 2, 3]) {
  test(`campanha pode ser vencida seguindo a seta (semente ${seed})`, () => {
    const g = createGame({ seed });
    const keys = [];
    for (let i = 0; i < 30 * 60 * 60 && g.state.phase === 'play'; i++) {
      g.state.player.hp = 100;
      g.step(1 / 60, robotInput(g));
      for (const e of g.drainEvents()) if (e.type === 'wave' && e.key) keys.push(e.key);
    }
    const { player, time, wave } = g.state;
    assert.equal(g.state.phase, 'won', `parou em ${player.x.toFixed(1)},${player.y.toFixed(1)} aos ${time.toFixed(0)}s, onda ${wave?.arenaId}`);
    assert.deepEqual(keys, ['red', 'blue', 'yellow']);
  });
}
