const SLOW = 1 / 45;

// 0 completo, 1 resolução menor, 2 também com menos luzes.
// Se nem o nível 2 ajudar (aparelho limitado a 30 quadros, por exemplo), volta ao completo de vez.
export function createQuality() {
  let level = 0;
  let slowFor = 0;
  let average = 1 / 60;
  let original = 0;
  let settled = false;
  return {
    sample(dt) {
      if (dt > 0.25 || settled) return level; // engasgo isolado ou volta de pausa
      average += (dt - average) * 0.2;
      slowFor = average > SLOW ? slowFor + dt : 0;
      if (slowFor < 2) return level;
      slowFor = 0;
      if (level === 0) original = average;
      if (level < 2) level++;
      else {
        settled = true;
        if (average > original * 0.9) level = 0;
      }
      return level;
    },
  };
}
