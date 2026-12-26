const LOAD_TIMEOUT = 2500;
const SAVE_TIMEOUT = 8000;
const RETRY = [250, 500, 1000, 2000];

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const retryDelay = (attempt) => RETRY[Math.min(attempt, RETRY.length - 1)];

// Única parte do jogo que conversa com o Playloop.
export function createPlatform(sdk) {
  let loaded = false;
  let readySent = false;
  let playing = false;
  let lastScore = null;
  let pending = null;
  let newest = null;
  let writing = false;

  // Resolve com true se gravou, false se falhou ou demorou demais.
  function write(data) {
    return new Promise((resolve) => {
      let late = false;
      const timer = setTimeout(() => { late = true; resolve(false); }, SAVE_TIMEOUT);
      const finish = (ok) => () => {
        clearTimeout(timer);
        resolve(ok);
        // Terminou depois de desistirmos: pode ter ficado por cima de algo mais novo.
        if (late) { pending ??= newest; drain(); }
      };
      Promise.resolve().then(() => sdk.save(data)).then(finish(true), finish(false));
    });
  }

  async function drain() {
    if (writing) return;
    writing = true;
    let attempt = 0;
    while (pending) {
      const data = pending;
      pending = null;
      if (await write(data)) { attempt = 0; continue; }
      // Se algo mais novo já chegou, a versão que falhou é descartada.
      await wait(retryDelay(attempt++));
      pending ??= data;
    }
    writing = false;
  }

  return {
    // Nunca desiste: começar do zero por engano apagaria o progresso da pessoa.
    // Uma tentativa lenta continua valendo: a primeira resposta boa, de qualquer uma, é usada.
    load() {
      return new Promise((resolve) => {
        let done = false;
        const attempt = (n) => {
          if (done) return;
          let moved = false;
          const next = () => {
            if (moved) return;
            moved = true;
            clearTimeout(timer);
            setTimeout(() => attempt(n + 1), retryDelay(n));
          };
          const timer = setTimeout(next, LOAD_TIMEOUT);
          Promise.resolve().then(() => sdk.load()).then((data) => {
            clearTimeout(timer);
            if (done) return;
            done = true;
            loaded = true;
            resolve(data ?? null);
          }, next);
        };
        attempt(0);
      });
    },
    ready() { if (loaded && !readySent) { readySent = true; sdk.ready(); } },
    start() { if (!playing) { playing = true; lastScore = null; sdk.start(); } },
    complete() { if (playing) { playing = false; sdk.complete(); } },
    score(n) { if (n !== lastScore) { lastScore = n; sdk.score(n); } },
    save(data) { newest = JSON.parse(JSON.stringify(data)); pending = newest; drain(); },
    onPause(fn) { sdk.onPause(fn); },
    onResume(fn) { sdk.onResume(fn); },
    onMuteChange(fn) { sdk.onMuteChange(fn); },
  };
}
