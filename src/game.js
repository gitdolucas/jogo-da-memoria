// Lógica pura da partida — sem three.js, sem DOM (testável em Node).
// A UI consome os eventos retornados por flip()/resolveMismatch().

export const MODES = { ZEN: 'zen', TEMPO: 'tempo', EXTREMO: 'extremo' };
export const SWAP_APOS_ERROS = 3;

export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Baralho: 2 cartas (A e B) por animal, pos = casa no tabuleiro.
export function buildDeck(animalIds, pairs, rng = Math.random) {
  const chosen = shuffle(animalIds, rng).slice(0, pairs);
  const deck = [];
  for (const id of chosen) {
    deck.push({ animal: id, side: 'A' });
    deck.push({ animal: id, side: 'B' });
  }
  const shuffled = shuffle(deck, rng);
  shuffled.forEach((c, i) => {
    c.pos = i;
    c.revealed = false;
    c.matched = false;
  });
  return shuffled;
}

// true se todo animal aparece exatamente 2x, com lados A e B.
export function validateDeck(deck) {
  const porAnimal = new Map();
  for (const c of deck) {
    const lados = porAnimal.get(c.animal) ?? [];
    lados.push(c.side);
    porAnimal.set(c.animal, lados);
  }
  for (const lados of porAnimal.values()) {
    if (lados.length !== 2) return false;
    if (!lados.includes('A') || !lados.includes('B')) return false;
  }
  const posSet = new Set(deck.map(c => c.pos));
  return posSet.size === deck.length;
}

// estrelas Zen: mínimo teórico = pairs jogadas
export function stars(moves, pairs) {
  if (moves <= Math.ceil(pairs * 1.5)) return 3;
  if (moves <= Math.ceil(pairs * 2.5)) return 2;
  return 1;
}

export function createGame({ animalIds, pairs, mode = MODES.TEMPO, rng = Math.random, now = () => Date.now() }) {
  const cards = buildDeck(animalIds, pairs, rng);
  const state = {
    mode,
    pairs,
    cards,
    moves: 0,
    matchedPairs: 0,
    consecutiveErrors: 0,
    startedAt: null,
    endedAt: null
  };
  let first = null;        // índice da 1ª carta revelada da jogada
  let pending = null;      // [i, j] esperando resolveMismatch
  let swapArmed = false;   // extremo: swap agendado p/ depois do resolve

  const faceDownIdx = () =>
    cards.map((c, i) => i).filter(i => !cards[i].matched && !cards[i].revealed);

  function flip(i) {
    const c = cards[i];
    if (pending || state.endedAt || !c || c.matched || c.revealed) return [];

    if (state.startedAt === null) state.startedAt = now();
    c.revealed = true;
    const events = [{ type: 'reveal', card: i }];

    if (first === null) {
      first = i;
      return events;
    }

    const a = first;
    first = null;
    state.moves++;

    if (cards[a].animal === c.animal) {
      cards[a].matched = c.matched = true;
      state.matchedPairs++;
      state.consecutiveErrors = 0;
      events.push({ type: 'match', a, b: i, animal: c.animal });
      if (state.matchedPairs === state.pairs) {
        state.endedAt = now();
        events.push({ type: 'win', tempoMs: state.endedAt - state.startedAt, moves: state.moves });
      }
    } else {
      state.consecutiveErrors++;
      pending = [a, i];
      events.push({ type: 'mismatch', a, b: i });
      if (mode === MODES.EXTREMO && state.consecutiveErrors % SWAP_APOS_ERROS === 0) {
        swapArmed = true;
      }
    }
    return events;
  }

  // fecha o par errado; no extremo pode embaralhar 2 cartas fechadas
  function resolveMismatch() {
    if (!pending) return [];
    const [a, b] = pending;
    pending = null;
    cards[a].revealed = false;
    cards[b].revealed = false;
    const events = [{ type: 'hide', a, b }];

    if (swapArmed) {
      swapArmed = false;
      const candidatos = faceDownIdx();
      if (candidatos.length >= 2) {
        const i1 = candidatos[Math.floor(rng() * candidatos.length)];
        let i2 = i1;
        while (i2 === i1) i2 = candidatos[Math.floor(rng() * candidatos.length)];
        [cards[i1].pos, cards[i2].pos] = [cards[i2].pos, cards[i1].pos];
        events.push({ type: 'swap', a: i1, b: i2 });
      }
    }
    return events;
  }

  function elapsed(t = now()) {
    if (state.startedAt === null) return 0;
    return (state.endedAt ?? t) - state.startedAt;
  }

  return {
    state,
    flip,
    resolveMismatch,
    elapsed,
    get locked() { return pending !== null; },
    get won() { return state.endedAt !== null; }
  };
}
