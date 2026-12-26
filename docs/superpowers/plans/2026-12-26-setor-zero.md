# Setor Zero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um jogo de tiro em primeira pessoa, por toque e em tela deitada, pronto para importar no Playloop.

**Architecture:** A simulação (mapa, combate, progresso) é JavaScript puro, sem DOM nem Three.js, e roda em testes no Node. A renderização, o som, o toque e a tela leem o estado e os eventos da simulação. `main.js` une tudo numa máquina de estados e só `platform.js` fala com o Playloop.

**Tech Stack:** Módulos ES sem compilação, Three.js 0.188.0 compactado em `vendor/`, Web Audio, `node --test`, Playwright já instalado no ambiente.

**Spec:** `docs/superpowers/specs/2026-12-26-setor-zero-design.md`

## Global Constraints

- `index.html` e `playloop.json` na raiz; `<script src="playloop.js"></script>` antes de `<script type="module" src="js/main.js"></script>`. O `playloop.js` da raiz é de mentira, só para testes; o app usa o verdadeiro.
- Repositório (fora `.git`) abaixo de 4 MB (4.000.000 bytes) e de 100 arquivos.
- Proibido: qualquer armazenamento do navegador, cookies, qualquer URL externa em tempo de execução.
- `Playloop.ready()` em até 8 s e somente depois de `load()` ter sucesso.
- Cantos de cima livres em qualquer orientação: 64 × 104 px à esquerda, 64 × 64 px à direita. Botões ≥ 56 px.
- Textos da tela em português; frases da história com até 60 caracteres.
- Nada do DOOM: nome, arte, som ou mapa. Gosma colorida, sem sangue realista.
- `js/sim/**` não importa DOM, Three.js nem `Playloop`, e usa só o gerador aleatório recebido.
- Unidades: 1 bloco = 1 unidade; ângulo em radianos, 0 = +x, positivo gira para +y; tempo em segundos; passo fixo de 1/60.
- Commits terminam com as linhas de atribuição definidas na sessão.

## Review Focus

1. Sobra um inimigo de onda preso ou inalcançável: a arena não pode ficar trancada para sempre (Tarefa 4).
2. Porta fechando com jogador ou inimigo no vão: ela espera o vão ficar livre, ninguém fica preso (Tarefa 2).
3. `load()` que nunca responde, em vez de falhar: tratar como falha após 2,5 s e repetir (Tarefa 5).
4. Celular pequeno (568 × 320) com recorte lateral: nenhum controle se sobrepõe nem invade os cantos do app (Tarefa 6).
5. O sistema descarta o contexto WebGL com o app em segundo plano: a imagem volta sem perder a partida (Tarefa 7).

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `index.html`, `style.css`, `playloop.json`, `capa.png` | página e ficha |
| `vendor/three.min.js`, `vendor/THREE-LICENSE.txt` | biblioteca |
| `js/sim/mapdata.js`, `js/sim/map.js` | mapa e consultas |
| `js/sim/world.js` | colisão, portas, visão, caminhos |
| `js/sim/defs.js` | números de armas, inimigos, itens e frases |
| `js/sim/game.js`, `js/sim/enemies.js`, `js/sim/combat.js` | simulação |
| `js/sim/snapshot.js` | estado para save e de volta |
| `js/platform.js` | Playloop, repetição e fila de gravação |
| `js/input.js`, `js/layout.js` | toque e posição dos controles |
| `js/render/{scene,textures,sprites,quality}.js` | imagem |
| `js/audio.js`, `js/hud.js`, `js/main.js` | som, tela, união |
| `tests/unit/*.test.mjs`, `tests/e2e/*.mjs`, `tests/support/*` | testes, servidor e Playloop falso |

---

### Task 1: Mapa e prova de que dá para terminar

**Files:** Create `package.json` (`"type":"module"`, script `test`: `node --test tests/unit/`), `js/sim/mapdata.js`, `js/sim/map.js`; Test `tests/unit/map.test.mjs`

**Interfaces — Produces:**
- `buildMap(): GameMap`, com `{size:64, cells:Uint8Array, areas:Uint8Array, start:{x,y,angle}, doors, arenas, items, enemies, secrets}`. `cells`: 0 livre, 1 parede, 2 porta. `areas`: 0 central, 1 depósito, 2 laboratório, 3 reator, 4 elevador.
- `Door {id, x, y, kind:'common'|'red'|'blue'|'yellow'|'shortcut'|'arena'|'secret'}`; `Arena {id, area, x, y, w, h, main:boolean, wave:null|{key, spawns:[{type,x,y}]}, doorIds, shortcutId}`; `Item {id, type, x, y}`; `Enemy {id, type, x, y}`; `Secret {id, x, y}`.
- `idx(x,y): number`; `reachable(map, openKinds:Set<string>): Set<number>` (busca em largura; paredes e portas de tipo não aberto bloqueiam).

- [ ] **Step 1: Testes que falham**

```js
const base = ['common','arena','secret'];
const reach = (...k) => reachable(map, new Set([...base, ...k]));
const key = c => { const i = map.items.find(i => i.type === 'key_'+c); return idx(i.x, i.y); };
test('chaves em ordem', () => {
  assert(reach().has(key('red')));    assert(!reach().has(key('blue')));
  assert(reach('red').has(key('blue'))); assert(!reach('red').has(key('yellow')));
  assert(reach('red','blue').has(key('yellow')));
  const boss = map.arenas.find(a => a.area === 4 && a.main);
  const c = idx(boss.x + 1, boss.y + 1);
  assert(!reach('red','blue').has(c)); assert(reach('red','blue','yellow').has(c));
});
test('tudo alcançável no fim', () => { /* cada item, inimigo, segredo e spawn de onda está em
  reach('red','blue','yellow','shortcut') e em cells === 0 */ });
test('conteúdo', () => { /* áreas 1..3: 5 a 7 arenas e 2 segredos cada; ids únicos por lista;
  escopeta na área 1, plasma na 2; borda 64x64 toda parede; 3 arenas com wave.key red, blue, yellow
  nas áreas 1, 2, 3; cada uma com shortcutId existente do tipo 'shortcut' */ });
test('atalhos não furam a ordem', () => { /* abrir 'shortcut' sem 'red' não alcança key_blue:
  o atalho de cada área liga só a arena da chave à Central */ });
```
O último teste abre um atalho por vez, conforme a onda daquela área é vencida. Implementar os comentários como asserções reais.

- [ ] **Step 2:** `npm test` → FAIL, módulo inexistente.
- [ ] **Step 3:** Implementar. `mapdata.js` declara retângulos escavados numa grade cheia, corredores, portas e entidades. Arenas de 7×7 a 14×14; corredores de 2 blocos de largura; vãos de porta de 1 bloco; ao menos dois caminhos entre arenas principais. Quantidade: 90 a 120 inimigos fixos mais as ondas de 12, 16 e 20.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add game map with progression proof`.

### Task 2: Movimento, portas, visão e caminhos

**Files:** Create `js/sim/world.js`; Test `tests/unit/world.test.mjs`

**Interfaces — Consumes:** Task 1. **Produces:** `createWorld(map): World` com
- `doorState: Map<id,{open:0..1, target:0|1, locked:boolean}>`; `isSolid(x,y): boolean` (porta é sólida com `open < 0.8`)
- `move(body:{x,y,r}, dx, dy): void`, desliza na parede e divide passos maiores que `r`
- `stepDoors(dt, bodies): void`, abre em 0,35 s; `requestOpen(id)`, `requestClose(id)`
- `raycast(x,y,angle,max): {dist, x, y}`; `lineOfSight(x0,y0,x1,y1): boolean`
- `flowField(tx,ty): Uint16Array` de distâncias e `nextStep(field,x,y): {x,y}|null`

- [ ] **Step 1: Testes que falham:** `desliza na parede` (movimento diagonal contra parede avança num eixo); `não atravessa com passo enorme` (dx=5 contra parede de 1 bloco); `porta fechada bloqueia visão e movimento, aberta libera`; `porta não fecha com corpo no vão` (após 2 s com corpo no bloco, `open === 1`; retirado o corpo, chega a 0); `caminho contorna parede` (seguir `nextStep` chega ao alvo); `não corta quina`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar: círculo contra grade, DDA para raios, busca em largura para o campo.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add world collision, doors and pathing`.

### Task 3: Armas, dano e itens

**Files:** Create `js/sim/defs.js`, `js/sim/combat.js`; Test `tests/unit/combat.test.mjs`

**Interfaces — Consumes:** `World`. **Produces:**
- `WEAPONS`: pistol `{damage:12, interval:.28, pellets:1, spread:.01, ammo:null}`; shotgun `{damage:11, interval:.75, pellets:8, spread:.11, ammo:'shells'}`; plasma `{damage:16, interval:.1, projectile:14, ammo:'cells'}`
- `ENEMIES` (hp, velocidade, dano, pontos): crawler 30/3.6/8/10; spitter 45/2.2/10/20; watcher 60/2.6/8/30; brute 180/1.5/25/50; guardian 1800/2.4/22/500
- `ITEMS`: health +25, armor +25, shells +8 (máx. 60), cells +40 (máx. 240), `key_*`, `shotgun`, `plasma`
- `damagePlayer(player, n)`, `aimAssist(player, enemies, world): number` (ângulo corrigido, máx. 4°), `fire(state, world, rng): void`, `applyItem(player, type): boolean` (false se já está cheio)
- Evento da simulação: `state.events.push({type, ...})`, tipos `shot, hit, kill, hurt, pickup, door, denied, wave, waveClear, secret, message, checkpoint, dead, won, projectile`

- [ ] **Step 1: Testes que falham:** armadura absorve metade (`100/100`, dano 20 → vida 90, armadura 90; com armadura 4 → vida 84, armadura 0); vida nunca negativa; pistola nunca gasta; escopeta gasta 1 e não atira com 0; troca automática para pistola sem munição; tiro não atravessa parede nem porta; ajuda puxa alvo a 3°, ignora a 15° e ignora atrás de parede; item cheio fica no chão.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add weapons, damage and pickups`.

### Task 4: Partida completa: inimigos, ondas, chefe e progresso

**Files:** Create `js/sim/enemies.js`, `js/sim/game.js`, `js/sim/snapshot.js`; Test `tests/unit/game.test.mjs`, `tests/unit/snapshot.test.mjs`, `tests/unit/playthrough.test.mjs`

**Interfaces — Consumes:** Tasks 1–3. **Produces:**
- `createGame({snapshot=null, seed=1}): Game`; `game.step(dt, input)`; `game.state {player:{x,y,angle,hp,armor,weapon,owned,ammo,keys}, enemies, projectiles, items, score, time, phase:'play'|'dead'|'won', wave, revealed, secrets, events}`; `game.objective(): {x,y,angle}` (próximo bloco do caminho); `game.world`
- `Input {forward:-1..1, strafe:-1..1, turn:radianos, fire:boolean, nextWeapon:boolean}`
- `toSnapshot(game): object` com `v:1`; `readSnapshot(raw): {ok:true, snapshot}|{ok:false, reason:'corrupt'|'newer'}`

- [ ] **Step 1: Testes que falham:**
  - inimigo dorme sem visão, acorda ao ver ou ao ouvir tiro a até 12 blocos; todo ataque passa por estado `windup` ≥ 0,35 s antes do dano;
  - no máximo 24 inimigos ativos, o resto entra depois; ondas não nascem a menos de 3 blocos do jogador;
  - pegar chave fecha a arena; vencer reabre, abre o atalho, dá 200 pontos e emite `checkpoint`;
  - inimigo de onda sem avançar nem ver o jogador por 10 s é movido para um spawn livre da arena;
  - porta vermelha sem chave emite `denied` com "Precisa da chave vermelha", uma vez a cada 2 s;
  - chefe alterna os três ataques; matá-lo leva a `phase:'won'`;
  - pontos 10/20/30/50/500, segredo 100;
  - `checkpoint` nos quatro casos da spec e nunca durante onda;
  - ida e volta por `JSON.stringify` preserva todos os campos da spec e fica < 100.000 bytes; voltar com hp 10 dá 50; `corrupt` para `null` interno, NaN, posição em parede e `v` ausente; `newer` para `v:2`;
  - `playthrough`: robô que segue `objective()`, com vida reposta, termina em `won` em até 30 min simulados, para 3 sementes.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Campo de caminho recalculado a cada 0,25 s. As frases ficam em `defs.js`: início "Setor Zero. Todos sumiram. Você não está sozinho."; vermelha "Chave vermelha. Algo ouviu você."; azul "Chave azul. O laboratório acordou."; amarela "Chave amarela. O elevador tem energia."; chefe "O Guardião não deixa ninguém sair."; final "Luz do dia. Você escapou."
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add enemies, waves, boss and snapshots`.

### Task 5: Ligação com o Playloop

**Files:** Create `js/platform.js`, `playloop.js`; Test `tests/unit/platform.test.mjs`

**Interfaces — Produces:** `createPlatform(sdk, {setTimeout, clearTimeout}={}): Platform` com `load(): Promise<object|null>`, `ready()`, `start()`, `score(n)` (só se mudou), `complete()`, `save(data)` (não espera), `onPause(fn)`, `onResume(fn)`, `onMuteChange(fn)`. O falso registra chamadas em `calls` e aceita falhas programadas.

- [ ] **Step 1: Testes que falham:** `load` falha 2 vezes e depois devolve o save; `load` sem resposta repete após 2,5 s; resposta atrasada não resolve duas vezes; `ready` nunca é chamado antes do `load` dar certo; três `save` durante um em andamento geram só mais um, com o último dado; `save` que falha repete, mas usa o dado mais novo; `start` e `complete` uma vez por partida.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Esperas de 250, 500, 1000 ms e então 2000 ms.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add resilient Playloop bridge`.

### Task 6: Toque e disposição na tela

**Files:** Create `js/layout.js`, `js/input.js`; Test `tests/unit/layout.test.mjs`, `tests/unit/input.test.mjs`

**Interfaces — Produces:**
- `computeLayout(w, h, insets:{top,right,bottom,left}): {portrait, fire, weapon, map, pause, bars, objective}` com retângulos `{x,y,w,h}`; `portrait = h > w`
- `createInput(): {down(id,x,y), move(id,x,y), up(id), releaseAll(), setLayout(l), setSensitivity(0|1|2), sample(): Input, stick}`; `bindInput(el, input)` liga Pointer Events, com `pointercancel` igual a `up`

- [ ] **Step 1: Testes que falham:** para 568×320, 667×375, 844×390, 932×430 e 1024×768, com recortes de 0 e 47 px: nada se sobrepõe, nada invade os cantos do app, `fire`, `weapon`, `map` e `pause` ≥ 56 px e dentro da área segura; três dedos (andar, olhar, atirar) ao mesmo tempo; arrastar desde TIRO gira e mantém `fire`; soltar um dedo não afeta os outros; `releaseAll` zera tudo; `turn` é consumido por `sample`; toque curto em TIRO entre dois quadros ainda dispara uma vez.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Alavanca de raio 56 px, zona morta 12%; giro 0,0045 / 0,0065 / 0,009 rad por px.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add touch controls and safe layout`.

### Task 7: Imagem

**Files:** Create `vendor/three.min.js`, `vendor/THREE-LICENSE.txt`, `js/render/textures.js`, `js/render/sprites.js`, `js/render/scene.js`, `js/render/quality.js`, `tests/support/serve.mjs`, `tests/e2e/render.mjs`; Test `tests/unit/quality.test.mjs`

**Interfaces — Consumes:** `Game`. **Produces:** `createRenderer(canvas, map): {resize(w,h), render(game, events, dt), setQuality(level)}`; `createQuality(): {sample(dt): 0|1|2}`; `drawSprite(type, frame): HTMLCanvasElement`. `serve.mjs` exporta `serve({port, root}): Promise<{url, close}>` e serve o Playloop falso em `/playloop.js`.

- [ ] **Step 1: Teste que falha:** `quality` desce um nível após 2 s abaixo de 45 quadros por segundo, não desce por um único engasgo e nunca sobe sozinho. `render.mjs` abre 844×390, exige zero erros no console e imagem não uniforme, e repete após `WEBGL_lose_context` perder e restaurar.
- [ ] **Step 2:** `npm test && node tests/e2e/render.mjs` → FAIL.
- [ ] **Step 3:** Gerar `three.min.js` com esbuild (`--bundle --minify --format=esm`) fora do repositório e copiar com a licença. Implementar: paredes unidas numa malha por área, luz fixa nas cores dos vértices, névoa, 4 luzes móveis reaproveitadas, sprites instanciados por tipo (64×64, quadros `walk0, walk1, attack, hurt, dead`), arma na frente, partículas, clarão, recuo e tremor. Níveis de qualidade: 0 resolução até 1,5× com 4 luzes; 1 resolução 1× com 4 luzes; 2 resolução 0,75× com 1 luz.
- [ ] **Step 4:** Rodar de novo → PASS. Olhar capturas das 5 áreas e de cada inimigo e corrigir o que estiver ilegível.
- [ ] **Step 5:** Commit `feat: add 3D renderer with generated art`.

### Task 8: Som

**Files:** Create `js/audio.js`; Test `tests/unit/audio.test.mjs`

**Interfaces — Produces:** `createAudio(AudioContextClass): {unlock(), play(eventType, {weapon, pan, distance}), setIntensity(0|1), setMuted(b), setPaused(b), update()}`

- [ ] **Step 1: Testes que falham (contexto falso):** nada é criado antes de `unlock`; mudo zera o volume geral e continua valendo se chamado antes de `unlock`; mudo e pausa são independentes; no máximo 16 vozes; sem `AudioContext` nada quebra.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar com osciladores e ruído; música em ciclo de 8 compassos a 118 bpm, com bateria e baixo extra na intensidade 1.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: add synthesized sound and music`.

### Task 9: Jogo completo na página

**Files:** Create `index.html`, `style.css`, `js/hud.js`, `js/main.js`; Test `tests/e2e/game.mjs`

**Interfaces — Consumes:** todas as anteriores. **Produces:** `createHud(root): {update(game, layout), message(text), show(screen, data), on(action, fn)}`, telas `menu, rotate, tap, pause, map, dead, won, badsave`; `window.__game` somente com `?debug` na URL, para testes.

- [ ] **Step 1: Testes que falham em `game.mjs` (toque real via CDP):**
  - em 390×844 mostra "Vire o celular para jogar" e o tempo não anda; em 844×390 mostra o menu;
  - carregar não chama `start`; o primeiro toque que age chama uma vez;
  - andar, olhar e atirar com três dedos mudam posição, ângulo e munição;
  - girar em plena partida pausa e, ao voltar, "Toque para continuar" retoma;
  - `onPause` com a tela em pé: só `onResume` não retoma;
  - pausa de 60 s não faz a simulação saltar (passo limitado a 0,1 s por quadro);
  - mudo pelo app silencia; morrer chama `complete`, e "Continuar" volta ao ponto salvo com o total de pontos dele;
  - recarregar a página mostra "Continuar" no mesmo ponto; save `v:2` mostra o aviso e não chama `save` até a pessoa confirmar;
  - vencer mostra tempo, pontos e segredos; "Jogar de novo" zera e mantém a sensibilidade;
  - nenhum pedido fora da origem e `ready` em menos de 8 s.
- [ ] **Step 2:** `node tests/e2e/game.mjs` → FAIL.
- [ ] **Step 3:** Implementar. O menu de pausa abre por um botão de 56 px ao lado do minimapa.
- [ ] **Step 4:** `npm test && node tests/e2e/game.mjs` → PASS. Conferir capturas em 568×320 e 844×390.
- [ ] **Step 5:** Commit `feat: assemble playable game`.

### Task 10: Pacote do Playloop e verificação final

**Files:** Create `playloop.json`, `capa.png`; Modify `README.md`; Test `tests/unit/package.test.mjs`

- [ ] **Step 1: Teste que falha:** `playloop.json` é exatamente `{"name":"Setor Zero","tagline":"Ache as chaves. Fuja vivo.","color":"#E0431B","image":"capa.png"}`; a capa é PNG quadrado; ordem dos dois scripts em `index.html`; com o `playloop.js` de mentira na raiz; arquivos versionados < 100 e < 4.000.000 bytes; `js/`, `index.html` e `style.css` sem os termos proibidos nem `http(s)://`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Criar a ficha; fazer a capa de 512×512 a partir do próprio jogo; README com como testar no computador e como importar em `/admin`.
- [ ] **Step 4:** `npm test && node tests/e2e/render.mjs && node tests/e2e/game.mjs` → tudo PASS.
- [ ] **Step 5:** Commit `feat: package Setor Zero for Playloop` e enviar a branch.
