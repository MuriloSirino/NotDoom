# Setor Zero

Jogo de tiro em primeira pessoa para o Playloop, inspirado nos clássicos dos anos 90. Você acorda numa base subterrânea tomada por criaturas: ache três chaves, vença o Guardião e fuja.

## Controles

| Toque | Ação |
|---|---|
| Polegar esquerdo | andar |
| Polegar direito | olhar em volta |
| TIRO | segurar atira; arrastar a partir dele também mira |
| Botão acima do TIRO | trocar de arma |
| Minimapa | abrir o mapa inteiro |

No computador: WASD anda, setas ou Q/E giram, espaço atira, Tab troca de arma.

## Importar no Playloop

O jogo já está pronto, sem etapa de compilação. Em `/admin`, importe este repositório público a partir da branch que contém o `index.html` na raiz.

## Testar no computador

Precisa do Node 22. O `playloop.js` da raiz é de mentira, só para testes, e guarda o save só enquanto a página está aberta.

```bash
npm run serve
```

Depois abra http://localhost:8080.

Testes da simulação e, com Playwright instalado, os do navegador:

```bash
npm test
```

```bash
npm run e2e
```

## Organização

- `js/sim/`: regras do jogo, sem tela nem som. O mapa fica em `mapdata.js` e os números de armas e inimigos em `defs.js`.
- `js/start.js`: pede o progresso enquanto o resto do jogo baixa.
- `js/render/`: imagem 3D em WebGL 2, sem bibliotecas, com texturas e criaturas desenhadas por código.
- `js/platform.js`: única parte que fala com o Playloop.

Toda a arte, o som e o mapa são originais.
