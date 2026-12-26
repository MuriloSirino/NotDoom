const LOAD_TIMEOUT = 2500;
const SAVE_TIMEOUT = 8000;
const RETRY = [250, 500, 1000, 2000];

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const retryDelay = (attempt) => RETRY[Math.min(attempt, RETRY.length - 1)];

function withTimeout(call, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('sem resposta')), ms);
    const finish = (fn) => (value) => { clearTimeout(timer); fn(value); };
    Promise.resolve().then(call).then(finish(resolve), finish(reject));
  });
}

// Única parte do jogo que conversa com o Playloop.
export function createPlatform(sdk) {
  let loaded = false;
  let readySent = false;
  let playing = false;
  let lastScore = null;
  let pending = null;
  let writing = false;

  async function drain() {
    if (writing) return;
    writing = true;
    let attempt = 0;
    while (pending) {
      const data = pending;
      pending = null;
      try {
        await withTimeout(() => sdk.save(data), SAVE_TIMEOUT);
        attempt = 0;
      } catch {
        // Se algo mais novo já chegou, a versão que falhou é descartada.
        await wait(retryDelay(attempt++));
        pending ??= data;
      }
    }
    writing = false;
  }

  return {
    // Nunca desiste: começar do zero por engano apagaria o progresso da pessoa.
    async load() {
      for (let attempt = 0; ; attempt++) {
        try {
          const data = await withTimeout(() => sdk.load(), LOAD_TIMEOUT);
          loaded = true;
          return data ?? null;
        } catch {
          await wait(retryDelay(attempt));
        }
      }
    },
    ready() { if (loaded && !readySent) { readySent = true; sdk.ready(); } },
    start() { if (!playing) { playing = true; lastScore = null; sdk.start(); } },
    complete() { if (playing) { playing = false; sdk.complete(); } },
    score(n) { if (n !== lastScore) { lastScore = n; sdk.score(n); } },
    save(data) { pending = JSON.parse(JSON.stringify(data)); drain(); },
    onPause(fn) { sdk.onPause(fn); },
    onResume(fn) { sdk.onResume(fn); },
    onMuteChange(fn) { sdk.onMuteChange(fn); },
  };
}
