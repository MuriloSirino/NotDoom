const SLOW = 1 / 45;

// 0 completo, 1 resolução menor, 2 também com menos luzes. Nunca sobe, para não ficar oscilando.
export function createQuality() {
  let level = 0;
  let slowFor = 0;
  let average = 1 / 60;
  return {
    sample(dt) {
      if (dt > 0.25) return level; // engasgo isolado ou volta de pausa
      average += (dt - average) * 0.2;
      slowFor = average > SLOW ? slowFor + dt : 0;
      if (slowFor >= 2 && level < 2) { level++; slowFor = 0; }
      return level;
    },
  };
}
