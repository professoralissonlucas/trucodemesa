# Truco da Mesa

Jogo de Truco Paulista feito com HTML, CSS e JavaScript puro. Você e seu parceiro (controlado pelo computador) jogam contra uma dupla de adversários também controlados pelo computador.

## Como jogar

Abra `index.html` em um navegador moderno ou acesse a versão publicada no GitHub Pages. Não precisa de instalação nem de internet (exceto para carregar as fontes).

## Publicar no GitHub Pages

1. Envie `index.html`, `styles.css` e `app.js` para a raiz de um repositório.
2. Em **Settings → Pages**, escolha a branch `main` e a pasta `/ (root)`.

## Regras implementadas

- Baralho de 40 cartas (sem 8, 9 e 10), 3 cartas por jogador e vira.
- Distribuição e turnos no sentido anti-horário; o carteador roda a cada mão.
- Cartas comuns: 3, 2, A, K, J, Q, 7, 6, 5, 4 (mesmo valor empata). Manilha é a carta seguinte à vira; desempate por naipe: ♣ > ♥ > ♠ > ♦.
- Empate na primeira rodada: vence quem ganhar a segunda. Empate na segunda ou terceira: vence quem ganhou a primeira. Três empates: ninguém pontua.
- Duplas nos assentos 0/2 e 1/3; melhor de três rodadas por mão; partida até 12 pontos.
- Apostas: 1, 3 (Truco), 6, 9 e 12 — aceitar, correr ou aumentar. A dupla que fez o último pedido não pode pedir o próximo.

## Teste automático

No console do navegador, execute `testarFluxoTurnos(300)` para simular 300 partidas e verificar turnos, apostas e pontuação.
