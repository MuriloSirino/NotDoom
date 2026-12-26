# Setor Zero: design do jogo

Itens com 💡 são propostas de quem escreveu, ainda não ditas pelo dono do projeto.

## Intenção

Um jogo de tiro em primeira pessoa no estilo dos DOOM antigos, com gráficos um pouco mais modernos, para o Playloop. Ação pura, num mapa grande de labirinto com portas e chaves, jogado no celular deitado, com progresso salvo para a pessoa voltar e continuar.

**Objetivos**
- Atirar ser gostoso no toque desde os primeiros segundos.
- Nunca perder o progresso salvo.
- Rodar fluido em celular intermediário. 💡 Alvo: 60 quadros por segundo, mínimo aceitável 30.

**Fora do escopo:** multijogador, vários mapas, loja, ranking próprio, edição de controles.

**Seria um fracasso se:** a pessoa vagasse perdida sem inimigos; os botões atrapalhassem a visão ou a mira; o jogo travasse nas ondas; usasse nome, arte, som ou mapa do DOOM.

## Restrições do Playloop

- `index.html` e `playloop.json` na raiz; repositório público; nada é compilado lá.
- Limites: 5 MB no total, 4 MB por arquivo, 100 arquivos. **Nossa meta: menos de 4 MB no repositório inteiro.**
- `playloop.js` é carregado antes do jogo e fornecido pelo app; o da raiz é de mentira, só para testes.
- Sem armazenamento do navegador, cookies ou recursos externos: o progresso usa só `Playloop.save()` e `Playloop.load()`.
- `Playloop.ready()` em até 8 segundos.
- Funciona só com toque. O app pode girar a tela a qualquer momento.
- Cantos de cima livres, em pé e deitado: 64 × 104 px à esquerda, 64 × 64 px à direita.

## Caminhos considerados

| Caminho | Troca |
|---|---|
| A. Clássico puro (imagem de 1993) | Mais leve, mas quase nada moderno |
| **B. Mundo 3D com inimigos em sprite (escolhido pelo dono)** | Cara de DOOM com luz atual e muitos inimigos; inimigos são imagens planas |
| C. Tudo em 3D | Mais moderno, porém mais pesado, menos inimigos e menos cara de DOOM |

Como B será feito: JavaScript puro em módulos e Three.js compactado dentro do repositório (0,76 MB medidos). Texturas, sprites e sons são originais e gerados por código ao abrir. 💡

## História 💡

Você acorda sozinho no Setor Zero, uma base subterrânea tomada por criaturas. Precisa de três chaves para ligar o elevador e fugir. Frases curtas (até 60 caracteres) aparecem no início, ao pegar cada chave, antes do chefe e no final. Nunca param a ação.

## Mapa 💡

Um mapa contínuo em grade de 64 × 64 blocos, com chão num único nível. Primeira partida completa: 20 a 30 minutos.

```
                 [ REATOR ]
                 chave amarela
                      |
                 porta azul
                      |
[ LABORATÓRIO ]--[ CENTRAL ]--[ DEPÓSITO ]
 chave azul     porta     início   chave vermelha
                vermelha    |
                      porta amarela
                            |
                   [ ELEVADOR: chefe ]
```

- Ordem: Depósito (aberto) → chave vermelha → Laboratório → chave azul → Reator → chave amarela → Elevador.
- Cada área é um labirinto de 5 a 7 arenas ligadas por corredores curtos, com ao menos dois caminhos entre as arenas principais.
- Pegar uma chave fecha a arena e solta uma onda. Vencer a onda abre um atalho de volta à Central.
- Cada área tem cor e textura próprias e dois segredos com itens.
- Portas comuns abrem ao encostar. As coloridas exigem a chave e, sem ela, mostram "Precisa da chave vermelha" (a cor vem escrita, não só colorida).
- Uma seta discreta no topo aponta o caminho até o objetivo. Um minimapa revela o que já foi visitado; tocar nele pausa e abre o mapa inteiro.

## Combate 💡

Vida de 0 a 100 e armadura de 0 a 100, que absorve metade do dano. Itens de vida, armadura e munição ficam no mapa, e inimigos também os soltam.

| Arma | Onde | Papel | Munição |
|---|---|---|---|
| Pistola | início | sempre disponível | infinita |
| Escopeta | primeira arena do Depósito | forte de perto, acerta vários | cartuchos |
| Rifle de plasma | Laboratório | rápido, ilumina o corredor | células |

| Inimigo | Comportamento | Aparece em |
|---|---|---|
| Rastejante | corre e morde, em bando | Depósito |
| Cuspidor | mantém distância e lança ácido desviável | Depósito |
| Bruto | lento, resistente, dano alto de perto | Laboratório |
| Vigia | flutua e dispara rajadas | Reator |
| O Guardião | chefe: alterna investida, leque de tiros e chamada de rastejantes | Elevador |

- Até 24 inimigos ativos ao mesmo tempo; os demais da onda entram conforme outros morrem.
- Inimigos acordam ao ver o jogador ou ouvir tiros próximos, e contornam paredes.
- Todo ataque tem aviso visual antes de acertar.
- A ajuda de mira puxa levemente para o inimigo perto do centro e corrige tiros próximos. Não mira através de paredes. Não existe mira vertical.
- Impacto: clarão, tremor leve, recuo da arma, inimigo piscando e respingo de gosma colorida, sem sangue realista.
- Dificuldade única.

## Tela e controles

```
+--------------------------------------------------+
|(app)            ^ objetivo                  (app)|
|(app)                              [minimapa]     |
|                                                  |
|                       +                   [arma] |
|                                                  |
|   ( andar )                             ( TIRO ) |
| VIDA 100  ARM 50       /arma\        MUNIÇÃO 24  |
+--------------------------------------------------+
```

- **Andar:** alavanca que surge onde o polegar esquerdo tocar, na metade esquerda.
- **Olhar:** arrastar em qualquer ponto da metade direita.
- **Atirar:** segurar o botão TIRO. Arrastar a partir dele também gira a visão, para mirar atirando com um só polegar. 💡
- **Arma:** tocar troca para a próxima com munição. 💡
- Cada dedo é acompanhado separadamente: andar, olhar e atirar funcionam juntos. Toque cancelado, pausa ou giro solta tudo.
- Botões de pelo menos 56 px, respeitando o recorte da tela e os cantos do app.
- Menu e pausa oferecem sensibilidade do olhar (3 níveis) e o botão de recomeçar, com confirmação. 💡
- Teclado e mouse funcionam apenas como extra, para testes. 💡

**Aviso de girar:** sempre que a altura for maior que a largura, uma animação de celular girando cobre a tela com "Vire o celular para jogar". O jogo fica pausado. O app cuida da rotação mesmo com a trava do aparelho ligada, então não há contorno. Ao voltar a ficar deitado durante uma partida, aparece "Toque para continuar", para ninguém voltar já apanhando. 💡

## Visual e som 💡

- Texturas pixeladas de baixa resolução em cenário 3D, com luzes coloridas fixas pré-calculadas, névoa e poucas luzes móveis (tiros, plasma, explosões).
- Sprites sempre virados para o jogador, com quadros de andar, atacar, levar dano e morrer.
- A qualidade se ajusta sozinha: se ficar abaixo de 45 quadros por segundo por 2 segundos, cai a resolução, depois as luzes móveis.
- Efeitos e música em ciclo sintetizados na hora, sem arquivos de áudio. A música fica mais intensa nas ondas.
- O som só começa após o primeiro toque e obedece ao botão de mudo do app.

## Partida, pontuação e save

- **Menu:** "Jogar", ou "Continuar" quando há save.
- **Partida:** vai do primeiro toque que move, olha ou atira até a morte ou a vitória. Nesse primeiro toque chama `Playloop.start()`; no fim, `Playloop.complete()`. Cada volta do ponto salvo é uma nova partida.
- **Pontos:** 💡 Rastejante 10, Cuspidor 20, Vigia 30, Bruto 50, Guardião 500, segredo 100, chave 200. `Playloop.score(n)` a cada mudança, com o total da campanha. Ao morrer, o total volta ao do último ponto salvo.
- **Quando salva:** 💡 ao vencer a onda de uma chave, abrir porta colorida, pegar arma e entrar pela primeira vez numa arena principal. Durante uma onda não salva.
- **O que salva:** versão do formato, posição segura e direção, vida, armadura, armas, munição, chaves, portas, inimigos mortos, itens pegos, segredos, mapa revelado, pontos, tempo e sensibilidade.
- **Morrer:** volta ao último ponto com pelo menos 50 de vida e munição mínima. 💡 Inimigos mortos depois dele reaparecem.
- **Vencer:** mostra tempo, pontos e segredos. "Jogar de novo" começa do zero, mantendo a sensibilidade.
- **Carregar:** `load()` é repetido com pequenas esperas enquanto falhar; `ready()` só vem depois do sucesso. Se nunca funcionar, o app mostra seu próprio erro, o que é melhor que apagar o save.
- **Gravar:** uma gravação por vez, sempre ficando com a mais recente. Falhas são repetidas sem parar o jogo.
- **Save ilegível ou de versão mais nova:** avisa e pergunta antes de recomeçar; nunca sobrescreve sozinho.
- **Pausa:** `onPause` para tempo, inimigos, animação e som; `onResume` retoma. Se a tela também estiver em pé, só continua quando ambos permitirem.

## Ficha do Playloop 💡

- `name`: "Setor Zero" (10 caracteres)
- `tagline`: "Ache as chaves. Fuja vivo." (26 caracteres)
- `color`: "#E0431B"
- `image`: `capa.png`, quadrada, feita com a arte do próprio jogo

## Como saber que está pronto

- O mapa é verificado por teste: toda chave, porta, item e saída é alcançável na ordem certa, sem ficar preso.
- Testes cobrem save e retomada, falhas de `load`/`save`, colisão, dano e regras de portas.
- Em navegador com toque simulado: andar, olhar e atirar juntos; girar no meio da ação; pausar; silenciar; morrer; continuar; vencer.
- Nenhum pedido a outro site, `ready()` bem antes de 8 segundos, menos de 4 MB e de 100 arquivos.
- A fluidez real e a sensação do toque precisam ser conferidas pelo dono num celular; o ambiente de desenvolvimento não mede isso.

## Livre para quem programar

Organização dos arquivos, desenho exato das arenas, números de dano e velocidade, técnica de busca de caminho e desenho dos sprites, desde que respeitem o que está acima.
