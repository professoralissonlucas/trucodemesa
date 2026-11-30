const SUITS = [
  { symbol: "♣", power: 4 },
  { symbol: "♥", power: 3 },
  { symbol: "♠", power: 2 },
  { symbol: "♦", power: 1 }
];
const RANKS = [
  { label: "4", strength: 1 }, { label: "5", strength: 2 }, { label: "6", strength: 3 },
  { label: "7", strength: 4 }, { label: "Q", strength: 5 }, { label: "J", strength: 6 },
  { label: "K", strength: 7 }, { label: "A", strength: 8 }, { label: "2", strength: 9 },
  { label: "3", strength: 10 }
];
const COMMON_STRENGTH = new Map(RANKS.map((rank) => [rank.label, rank.strength]));
const BETS = [1, 3, 6, 9, 12];
const MY_SEAT = 0;
const $ = (selector) => document.querySelector(selector);
const lobby = $("#lobby");
const gameView = $("#game");
let game = null;
let aiTimer = null;
let reactionTimer = null;

function shuffledDeck() {
  const deck = RANKS.flatMap((rank) => SUITS.map((suit) => ({ rank: rank.label, suit: suit.symbol })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
function cardValue(card, vira) {
  if (!card || !vira || !COMMON_STRENGTH.has(card.rank) || !COMMON_STRENGTH.has(vira.rank)) {
    throw new TypeError("Carta ou vira inválida.");
  }
  const suit = SUITS.find((entry) => entry.symbol === card.suit);
  if (!suit) throw new TypeError("Naipe da carta inválido.");
  const viraIndex = RANKS.findIndex((rank) => rank.label === vira.rank);
  const manilhaRank = RANKS[(viraIndex + 1) % RANKS.length].label;
  // Cartas comuns empatam por valor; só manilhas usam a força do naipe.
  return card.rank === manilhaRank ? 10 + suit.power : COMMON_STRENGTH.get(card.rank);
}
function calcularForcaCarta(carta, cartaVira) {
  return cardValue(carta, cartaVira);
}
function nextSeat(seat) { return (seat + 3) % 4; }
function teamOf(seat) { return seat % 2 === 0 ? 0 : 1; }
function dealHand(scores = [0, 0], dealer = 0, players = null) {
  const deck = shuffledDeck();
  const hands = Array.from({ length: 4 }, () => []);
  for (let round = 0; round < 3; round++) {
    for (let offset = 1; offset <= 4; offset++) {
      const seat = (dealer - offset + 4) % 4;
      hands[seat].push(deck.pop());
    }
  }
  const vira = deck.pop();
  return {
    players: players || [{ name: "Você" }, { name: "Nando" }, { name: "Parceiro" }, { name: "Bia" }],
    scores: [...scores], dealer, hands, vira, turn: nextSeat(dealer), trick: 0, trickResults: [],
    played: [], lastTrick: [], stake: 1, phase: "playing", raiseTo: null, caller: null, responder: null,
    lastRaiseTeam: null, lastMessage: "A mão começou. Boa sorte!",
    handWinner: null, handNo: 1
  };
}
function nextBet(stake) { return BETS[BETS.indexOf(stake) + 1] || null; }
// Quem responde a uma aposta: na dupla do jogador humano, sempre o humano; na outra dupla, o próximo da mesa.
function responderFor(callerSeat) {
  return teamOf(callerSeat) === teamOf(MY_SEAT) ? nextSeat(callerSeat) : MY_SEAT;
}
function canPlayCard(state, seat, cardIndex) {
  return state?.phase === "playing" && state.turn === seat &&
    Number.isInteger(cardIndex) && state.hands?.[seat]?.[cardIndex] !== undefined;
}
function canRaise(state, seat) {
  return state.phase === "playing" && state.turn === seat && nextBet(state.stake) !== null &&
    (state.lastRaiseTeam === null || state.lastRaiseTeam === undefined || teamOf(seat) !== state.lastRaiseTeam);
}
function canCounterRaise(state, seat) {
  return state.phase === "raise" && seat === state.responder &&
    teamOf(seat) !== teamOf(state.caller) && nextBet(state.raiseTo) !== null;
}
function avaliarRodada(jogadasDaMesa, cartaVira) {
  if (!Array.isArray(jogadasDaMesa) || jogadasDaMesa.length === 0) {
    throw new TypeError("A rodada precisa conter ao menos uma jogada.");
  }
  const ranked = jogadasDaMesa.map((item) => {
    if (!Number.isInteger(item?.seat) || item.seat < 0 || item.seat > 3) {
      throw new TypeError("Cada jogada precisa ter um assento válido entre 0 e 3.");
    }
    return { team: teamOf(item.seat), strength: calcularForcaCarta(item.card, cartaVira) };
  });
  const strongest = Math.max(...ranked.map((item) => item.strength));
  const winningTeams = new Set(ranked.filter((item) => item.strength === strongest).map((item) => item.team));
  return winningTeams.size > 1 ? "EMPATE" : winningTeams.values().next().value;
}
function verificarVencedorDaMao(historicoRodadas) {
  if (!Array.isArray(historicoRodadas) || historicoRodadas.length > 3) {
    throw new TypeError("O histórico deve conter até três resultados de rodada.");
  }
  for (const result of historicoRodadas) {
    if (result !== 0 && result !== 1 && result !== "EMPATE" && result !== null) {
      throw new TypeError("Cada rodada deve ser vencida pelo time 0, pelo time 1 ou terminar em empate.");
    }
  }
  const [first, second, third] = historicoRodadas.map((result) => result === null ? "EMPATE" : result);
  if (first === undefined || second === undefined) return null;
  if (first === "EMPATE") {
    if (second !== "EMPATE") return second;
    return third === undefined ? null : third;
  }
  if (second === first || second === "EMPATE") return first;
  if (third === undefined) return null;
  return third === "EMPATE" ? first : third;
}
function teamLabel(team) { return team === teamOf(MY_SEAT) ? "sua dupla" : "dupla adversária"; }
function resolveTrick(state) {
  const completedTrick = state.played;
  const winner = avaliarRodada(completedTrick, state.vira);
  const topValue = Math.max(...completedTrick.map((item) => cardValue(item.card, state.vira)));
  state.lastTrick = completedTrick.map((item) => ({ ...item }));
  state.played = [];
  state.trickResults.push(winner);
  state.lastMessage = winner === "EMPATE" ? "Rodada empatada!" : `Rodada da ${teamLabel(winner)}!`;
  const handWinner = verificarVencedorDaMao(state.trickResults);
  if (handWinner !== null) {
    state.handWinner = handWinner;
    state.phase = "hand-end";
    if (handWinner === "EMPATE") {
      state.lastMessage = "Mão empatada! Ninguém pontuou.";
    } else {
      state.scores[handWinner] = Math.min(12, state.scores[handWinner] + state.stake);
      state.lastMessage = `Mão da ${teamLabel(handWinner)}! +${state.stake} ponto${state.stake > 1 ? "s" : ""}.`;
      if (state.scores[handWinner] >= 12) state.phase = "match-end";
    }
    return;
  }
  state.trick++;
  const winningPlay = winner === "EMPATE"
    ? null
    : completedTrick.find((item) => teamOf(item.seat) === winner && cardValue(item.card, state.vira) === topValue);
  state.turn = winningPlay?.seat ?? completedTrick[0].seat;
}
function playCard(state, seat, cardIndex) {
  if (!canPlayCard(state, seat, cardIndex)) return false;
  state.lastTrick = [];
  const [card] = state.hands[seat].splice(cardIndex, 1);
  state.played.push({ seat, card });
  state.lastMessage = `${state.players[seat].name} jogou ${card.rank}${card.suit}.`;
  state.turn = nextSeat(seat);
  if (state.played.length === 4) resolveTrick(state);
  return true;
}
function betName(amount) { return amount === 3 ? "TRUCO" : amount; }
function callRaise(state, seat) {
  if (!canRaise(state, seat)) return false;
  const amount = nextBet(state.stake);
  state.phase = "raise";
  state.raiseTo = amount;
  state.caller = seat;
  state.responder = responderFor(seat);
  state.lastRaiseTeam = teamOf(seat);
  state.lastMessage = `${state.players[seat].name} pediu ${betName(amount)}!`;
  return true;
}
function counterRaise(state, seat) {
  if (!canCounterRaise(state, seat)) return false;
  state.stake = state.raiseTo;
  state.raiseTo = nextBet(state.stake);
  state.caller = seat;
  state.responder = responderFor(seat);
  state.lastRaiseTeam = teamOf(seat);
  state.lastMessage = `${state.players[seat].name} aumentou para ${state.raiseTo}!`;
  return true;
}
function answerRaise(state, accept) {
  if (state.phase !== "raise") return false;
  if (accept) {
    state.stake = state.raiseTo;
    state.phase = "playing";
    state.lastMessage = `${state.players[state.responder].name} aceitou! A mão vale ${state.stake}.`;
  } else {
    const winningTeam = teamOf(state.caller);
    const previousStake = state.stake;
    state.scores[winningTeam] = Math.min(12, state.scores[winningTeam] + previousStake);
    state.handWinner = winningTeam;
    state.phase = state.scores[winningTeam] >= 12 ? "match-end" : "hand-end";
    state.lastMessage = `${state.players[state.responder].name} correu! ${previousStake} ponto${previousStake > 1 ? "s" : ""} para a ${teamLabel(winningTeam)}.`;
  }
  state.raiseTo = null;
  state.caller = null;
  state.responder = null;
  return true;
}

/* ---------- Interface ---------- */
function suitColor(symbol) { return symbol === "♥" || symbol === "♦" ? "card-red" : ""; }
function createCardElement(card, className = "") {
  const element = document.createElement("div");
  element.className = `playing-card ${className} ${suitColor(card.suit)}`;
  element.innerHTML = `<span class="card-rank">${card.rank}</span><span class="card-suit">${card.suit}</span>`;
  return element;
}
function render() {
  if (!game) return;
  const myTeam = teamOf(MY_SEAT);
  const otherTeam = 1 - myTeam;
  $("#score-us").textContent = game.scores[myTeam];
  $("#score-them").textContent = game.scores[otherTeam];
  $("#hand-value").textContent = `VALE ${game.stake} PONTO${game.stake === 1 ? "" : "S"}`;
  const viraCard = createCardElement(game.vira, "vira-card");
  viraCard.id = "vira-card";
  $("#vira-card").replaceWith(viraCard);
  $("#team-us-names").textContent = `${game.players[myTeam].name} & ${game.players[myTeam + 2].name}`;
  $("#team-them-names").textContent = `${game.players[otherTeam].name} & ${game.players[otherTeam + 2].name}`;
  const activeSeat = game.phase === "raise" ? game.responder : game.phase === "playing" ? game.turn : null;
  for (let position = 0; position < 4; position++) {
    const seat = (MY_SEAT + position) % 4;
    const player = $(`#player-${position}`);
    player.querySelector(".player-name").textContent = game.players[seat].name;
    player.querySelector(".avatar").textContent = game.players[seat].name.trim().charAt(0).toUpperCase() || "?";
    player.classList.toggle("is-active", activeSeat === seat);
  }
  const playedCards = $("#played-cards");
  playedCards.replaceChildren();
  const visibleTrick = game.played.length ? game.played : game.lastTrick || [];
  visibleTrick.forEach(({ seat, card }) => {
    const position = (seat - MY_SEAT + 4) % 4;
    playedCards.append(createCardElement(card, `played-card seat-${position}`));
  });
  const handCards = $("#hand-cards");
  handCards.replaceChildren();
  (game.hands[MY_SEAT] || []).forEach((card, index) => {
    const cardButton = document.createElement("button");
    cardButton.className = `hand-card ${suitColor(card.suit)}`;
    cardButton.type = "button";
    cardButton.disabled = !canPlayCard(game, MY_SEAT, index);
    cardButton.setAttribute("aria-label", `Jogar ${card.rank} de ${card.suit}`);
    cardButton.innerHTML = `<span class="card-rank">${card.rank}</span><span class="card-suit">${card.suit}</span>`;
    cardButton.addEventListener("click", () => submitAction({ type: "play", index }));
    handCards.append(cardButton);
  });
  const dots = $(".round-dots").querySelectorAll("i");
  dots.forEach((dot, index) => {
    dot.className = "";
    const result = game.trickResults[index];
    if (result === "EMPATE" || result === null) dot.classList.add("tie");
    else if (result !== undefined) dot.classList.add(result === myTeam ? "won" : "lost");
  });
  $("#table-message").textContent = game.lastMessage;
  $("#turn-hint").textContent =
    game.phase === "playing" && game.turn === MY_SEAT ? "Sua vez"
      : game.phase === "raise" && game.responder === MY_SEAT ? "Responda a aposta"
        : game.phase === "playing" || game.phase === "raise" ? "Aguarde..." : "";
  renderActions();
  scheduleBotTurn();
}
function addActionButton(label, action, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `action-button ${className}`;
  button.textContent = label;
  button.addEventListener("click", action);
  $("#action-buttons").append(button);
}
function renderActions() {
  $("#action-buttons").replaceChildren();
  const prompt = $("#action-prompt");
  if (game.phase === "match-end") {
    prompt.textContent = game.scores[teamOf(MY_SEAT)] >= 12 ? "Vitória! Essa dupla é boa mesmo." : "Fim de jogo. Na próxima dá vocês.";
    addActionButton("Jogar outra partida", startPractice, "primary");
    return;
  }
  if (game.phase === "hand-end") {
    prompt.textContent = game.handWinner === "EMPATE"
      ? "Mão empatada. Ninguém pontuou."
      : game.handWinner === teamOf(MY_SEAT) ? "Boa! Vocês levaram a mão." : "A mão ficou com a outra dupla.";
    addActionButton("Próxima mão", () => submitAction({ type: "next-hand" }), "primary");
    return;
  }
  if (game.phase === "raise") {
    if (game.responder === MY_SEAT) {
      prompt.textContent = `${game.players[game.caller].name} pediu ${betName(game.raiseTo)}. O que você faz?`;
      addActionButton("Aceitar", () => submitAction({ type: "answer", accept: true }), "primary");
      addActionButton("Correr", () => submitAction({ type: "answer", accept: false }), "danger");
      if (canCounterRaise(game, MY_SEAT)) {
        addActionButton(`Pedir ${nextBet(game.raiseTo)}`, () => submitAction({ type: "re-raise" }));
      }
    } else prompt.textContent = `${game.players[game.responder].name} decide se aceita...`;
    return;
  }
  prompt.textContent = game.turn === MY_SEAT ? "Sua vez: escolha uma carta" : `Vez de ${game.players[game.turn].name}...`;
  if (canRaise(game, MY_SEAT)) {
    const amount = nextBet(game.stake);
    addActionButton(`Pedir ${betName(amount)}`, () => submitAction({ type: "raise" }), "danger");
  }
}
function cleanName() { return $("#nickname").value.trim().slice(0, 18); }
function startPractice() {
  clearTimeout(aiTimer);
  const players = [{ name: cleanName() || "Você" }, { name: "Nando" }, { name: "Parceiro" }, { name: "Bia" }];
  game = dealHand([0, 0], (MY_SEAT + 1) % 4, players);
  lobby.classList.add("is-hidden");
  gameView.classList.remove("is-hidden");
  $("#mode-label").textContent = "TREINO";
  $("#room-label").textContent = "";
  render();
}
function submitAction(action) {
  if (!game) return;
  if (action.type === "play") playCard(game, MY_SEAT, action.index);
  if (action.type === "raise") callRaise(game, MY_SEAT);
  if (action.type === "answer" && game.responder === MY_SEAT) answerRaise(game, action.accept);
  if (action.type === "re-raise") counterRaise(game, MY_SEAT);
  if (action.type === "next-hand") {
    if (game.phase !== "hand-end") return;
    const next = dealHand(game.scores, nextSeat(game.dealer), game.players);
    next.handNo = game.handNo + 1;
    game = next;
  }
  render();
}
function exitGame() {
  clearTimeout(aiTimer);
  clearTimeout(reactionTimer);
  game = null;
  $("#reaction-feed").textContent = "";
  lobby.classList.remove("is-hidden");
  gameView.classList.add("is-hidden");
}

/* ---------- Máquina (bots) ---------- */
function handStrength(state, seat) {
  return state.hands[seat].map((card) => cardValue(card, state.vira)).sort((a, b) => b - a);
}
function botWantsToAccept(state, seat) {
  const values = handStrength(state, seat);
  const manilhas = values.filter((v) => v > 10).length;
  const good = values.filter((v) => v >= 9).length;
  const wonTricks = state.trickResults.filter((r) => r === teamOf(seat)).length;
  let chance = 0.25 + manilhas * 0.3 + good * 0.15 + wonTricks * 0.2;
  if (state.raiseTo >= 9) chance -= 0.15;
  return Math.random() < chance;
}
function botWantsToCounter(state, seat) {
  const values = handStrength(state, seat);
  return values.filter((v) => v >= 12).length >= 1 && values.filter((v) => v > 10).length >= 2 && Math.random() < 0.5;
}
function botWantsToRaise(state, seat) {
  const values = handStrength(state, seat);
  const manilhas = values.filter((v) => v > 10).length;
  const wonTricks = state.trickResults.filter((r) => r === teamOf(seat)).length;
  if (manilhas >= 2 || (manilhas >= 1 && wonTricks >= 1)) return Math.random() < 0.45;
  return Math.random() < 0.04; // blefe
}
function botChooseCard(state, seat) {
  const hand = state.hands[seat].map((card, index) => ({ index, value: cardValue(card, state.vira) }))
    .sort((a, b) => a.value - b.value);
  const lowest = hand[0];
  const highest = hand[hand.length - 1];
  if (state.played.length === 0) return highest.index;
  const best = Math.max(...state.played.map((item) => cardValue(item.card, state.vira)));
  const winningNow = avaliarRodada(state.played, state.vira);
  if (winningNow === teamOf(seat)) return lowest.index;
  const beats = hand.find((item) => item.value > best);
  if (beats) return beats.index;
  // Sem carta para vencer: tenta empatar (vale a pena se a dupla já ganhou a primeira).
  const ties = hand.find((item) => item.value === best);
  if (ties && state.trickResults[0] === teamOf(seat)) return ties.index;
  return lowest.index;
}
function scheduleBotTurn() {
  clearTimeout(aiTimer);
  if (!game) return;
  let seat;
  if (game.phase === "raise") seat = game.responder;
  else if (game.phase === "playing") seat = game.turn;
  else return;
  if (seat === MY_SEAT) return;
  aiTimer = setTimeout(() => {
    if (!game) return;
    if (game.phase === "raise") {
      if (canCounterRaise(game, seat) && botWantsToCounter(game, seat)) counterRaise(game, seat);
      else answerRaise(game, botWantsToAccept(game, seat));
    } else if (game.phase === "playing" && game.turn === seat) {
      if (canRaise(game, seat) && botWantsToRaise(game, seat)) callRaise(game, seat);
      else playCard(game, seat, botChooseCard(game, seat));
    }
    render();
  }, 650 + Math.random() * 500);
}

/* ---------- Eventos ---------- */
$("#practice-game").addEventListener("click", startPractice);
$("#nickname").addEventListener("keydown", (event) => { if (event.key === "Enter") startPractice(); });
$("#leave-game").addEventListener("click", exitGame);
function showReaction(message) {
  clearTimeout(reactionTimer);
  $("#reaction-feed").textContent = message;
  reactionTimer = setTimeout(() => { $("#reaction-feed").textContent = ""; }, 2200);
}
document.querySelectorAll("[data-reaction]").forEach((button) => button.addEventListener("click", () => {
  showReaction(`${game?.players?.[MY_SEAT]?.name || "Você"}: ${button.dataset.reaction}`);
}));

/* ---------- Teste automático (rode no console: testarFluxoTurnos(300)) ---------- */
function testarFluxoTurnos(partidas = 100) {
  if (!Number.isInteger(partidas) || partidas < 1 || partidas > 10000) {
    throw new RangeError("Informe de 1 a 10000 partidas para a simulação.");
  }
  const assert = (condition, message) => {
    if (!condition) throw new Error(`[TESTE TURNO] ${message}`);
  };
  let jogadas = 0, rodadas = 0, empates = 0, maosEmpatadas = 0, pedidosDeTruco = 0, respostasDeAposta = 0;

  for (let partida = 0; partida < partidas; partida++) {
    let state = dealHand([0, 0], partida % 4);
    let steps = 0;
    while (state.phase !== "match-end") {
      assert(++steps <= 1000, `partida ${partida + 1} excedeu 1000 ações sem terminar`);
      if (state.phase === "hand-end") {
        if (state.handWinner === "EMPATE") maosEmpatadas++;
        const next = dealHand(state.scores, nextSeat(state.dealer), state.players);
        next.handNo = state.handNo + 1;
        state = next;
        continue;
      }
      if (state.phase === "raise") {
        assert(teamOf(state.responder) !== teamOf(state.caller), "aposta respondida pela própria dupla");
        if (canCounterRaise(state, state.responder) && Math.random() < 0.15) {
          assert(counterRaise(state, state.responder), "contra-truco válido foi recusado");
          pedidosDeTruco++;
        } else {
          answerRaise(state, Math.random() < 0.82);
          respostasDeAposta++;
        }
        continue;
      }
      assert(state.phase === "playing", `fase de jogo inválida: ${state.phase}`);
      const playedSeats = state.played.map((item) => item.seat);
      assert(!playedSeats.includes(state.turn), "a vez voltou a um jogador que já jogou na rodada");
      const seat = state.turn;
      assert(state.hands[seat].length > 0, `jogador ${seat} está sem carta na sua vez`);
      if (canRaise(state, seat) && Math.random() < 0.06) {
        assert(callRaise(state, seat), "pedido de truco válido foi recusado");
        pedidosDeTruco++;
        continue;
      }
      const previousCount = state.played.length;
      assert(playCard(state, seat, botChooseCard(state, seat)), `jogador ${seat} não conseguiu jogar a carta`);
      jogadas++;
      if (previousCount === 3) {
        rodadas++;
        assert(state.played.length === 0, "mesa não foi limpa após resolver a rodada");
        if (state.trickResults[state.trickResults.length - 1] === "EMPATE") empates++;
      }
    }
  }
  const result = { ok: true, partidas, jogadas, rodadas, empates, maosEmpatadas, pedidosDeTruco, respostasDeAposta };
  console.log("[TESTE TURNO] Simulação concluída:", result);
  return result;
}
window.testarFluxoTurnos = testarFluxoTurnos;
