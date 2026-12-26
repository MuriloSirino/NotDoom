import { createPlatform } from './platform.js';

// Roda assim que chega, antes do resto do jogo: pede o progresso e já escuta pausa e mudo,
// para nada se perder enquanto os outros arquivos ainda estão baixando.
export const platform = createPlatform(window.Playloop);
export const early = { paused: false, muted: false };
platform.onPause(() => { early.paused = true; });
platform.onResume(() => { early.paused = false; });
platform.onMuteChange((value) => { early.muted = value; });
export const firstLoad = platform.load();
