import { describe, it, expect } from 'vitest';
import { buildDeck, validateDeck, createGame, stars, shuffle, MODES, SWAP_APOS_ERROS } from '../src/game.js';
import { saveScore, getTop, qualifies, sanitizeIniciais, loadRanking, TOP } from '../src/ranking.js';

const ANIMAIS = ['pato', 'ganso', 'egua', 'cachorro', 'jararaca', 'coral', 'armadeira', 'aranha-lobo', 'galinha'];
const DIFICULDADES = [4, 6, 9];
const TODOS_MODOS = Object.values(MODES);

// rng determinístico (mulberry32)
function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Solver com memória: joga qualquer partida até o fim.
// Retorna nº de jogadas; lança se passar do teto (deadlock).
function solve(game, rng) {
  const vistos = new Map(); // animal -> Set(idx) já vistos e fechados
  const teto = game.state.pairs * 60;
  let jogadas = 0;

  const fechadas = () => game.state.cards
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !c.matched && !c.revealed);

  const lembra = i => {
    const c = game.state.cards[i];
    if (c.matched) { vistos.delete(c.animal); return; }
    const s = vistos.get(c.animal) ?? new Set();
    s.add(i);
    vistos.set(c.animal, s);
  };

  while (!game.won) {
    if (++jogadas > teto) throw new Error('deadlock: jogo não termina');

    const abertas = fechadas();
    // invariante: nunca deadlock — sempre há par possível entre as fechadas
    expect(abertas.length).toBeGreaterThanOrEqual(2);

    // par conhecido?
    let par = null;
    for (const [, s] of vistos) {
      const validos = [...s].filter(i => !game.state.cards[i].matched && !game.state.cards[i].revealed);
      if (validos.length >= 2) { par = validos.slice(0, 2); break; }
    }

    let i1, i2;
    if (par) {
      [i1, i2] = par;
    } else {
      const embaralhadas = shuffle(abertas.map(x => x.i), rng);
      i1 = embaralhadas[0];
      i2 = embaralhadas[1];
    }

    const ev1 = game.flip(i1);
    expect(ev1.some(e => e.type === 'reveal')).toBe(true);
    const ev2 = game.flip(i2);
    lembra(i1); lembra(i2);

    if (ev2.some(e => e.type === 'mismatch')) {
      const evR = game.resolveMismatch();
      // swap invalida memória das posições trocadas? pos muda, índice não —
      // memória é por índice, segue válida. Mas confere invariantes do swap:
      for (const e of evR.filter(e => e.type === 'swap')) {
        const ca = game.state.cards[e.a], cb = game.state.cards[e.b];
        expect(ca.matched || ca.revealed).toBe(false);
        expect(cb.matched || cb.revealed).toBe(false);
      }
    }
  }
  return game.state.moves;
}

describe('baralho', () => {
  it('sempre válido: 2 cartas por animal (A+B), posições únicas', () => {
    for (const pairs of DIFICULDADES) {
      for (let seed = 0; seed < 100; seed++) {
        const deck = buildDeck(ANIMAIS, pairs, seededRng(seed));
        expect(deck).toHaveLength(pairs * 2);
        expect(validateDeck(deck)).toBe(true);
      }
    }
  });

  it('embaralho preserva o multiset', () => {
    const rng = seededRng(7);
    const orig = [1, 2, 2, 3, 3, 3];
    expect([...shuffle(orig, rng)].sort()).toEqual([...orig].sort());
  });

  it('deck inválido é detectado', () => {
    const deck = buildDeck(ANIMAIS, 4, seededRng(1));
    deck[0].animal = deck[2].animal; // corrompe
    expect(validateDeck(deck)).toBe(false);
  });
});

describe('terminabilidade: todo jogo iniciado pode ser finalizado', () => {
  for (const mode of TODOS_MODOS) {
    for (const pairs of DIFICULDADES) {
      it(`${mode} × ${pairs} casais — 60 seeds sem deadlock`, () => {
        for (let seed = 0; seed < 60; seed++) {
          const rng = seededRng(seed * 31 + pairs);
          const game = createGame({ animalIds: ANIMAIS, pairs, mode, rng, now: () => seed });
          const jogadas = solve(game, rng);
          expect(game.won).toBe(true);
          expect(game.state.matchedPairs).toBe(pairs);
          expect(jogadas).toBeGreaterThanOrEqual(pairs);
          expect(Number.isFinite(jogadas)).toBe(true);
        }
      });
    }
  }
});

describe('regras', () => {
  function jogoFixo(mode = MODES.TEMPO) {
    // rng constante 0 → sem embaralho real, determinístico
    return createGame({ animalIds: ANIMAIS.slice(0, 4), pairs: 4, mode, rng: () => 0, now: () => 1000 });
  }

  function acharPar(game) {
    const cards = game.state.cards;
    for (let i = 0; i < cards.length; i++)
      for (let j = i + 1; j < cards.length; j++)
        if (cards[i].animal === cards[j].animal && !cards[i].matched) return [i, j];
    return null;
  }

  function acharNaoPar(game) {
    const cards = game.state.cards;
    for (let i = 0; i < cards.length; i++)
      for (let j = i + 1; j < cards.length; j++)
        if (cards[i].animal !== cards[j].animal && !cards[i].matched && !cards[j].matched) return [i, j];
    return null;
  }

  it('match trava as duas; clique em carta casada é no-op', () => {
    const g = jogoFixo();
    const [a, b] = acharPar(g);
    g.flip(a);
    const ev = g.flip(b);
    expect(ev.some(e => e.type === 'match')).toBe(true);
    expect(g.state.cards[a].matched).toBe(true);
    expect(g.flip(a)).toEqual([]);
  });

  it('mismatch fecha as duas após resolve; lock impede 3ª carta', () => {
    const g = jogoFixo();
    const [a, b] = acharNaoPar(g);
    g.flip(a);
    g.flip(b);
    expect(g.locked).toBe(true);
    // 3ª carta durante resolução: no-op
    const outra = g.state.cards.findIndex((c, i) => i !== a && i !== b);
    expect(g.flip(outra)).toEqual([]);
    const ev = g.resolveMismatch();
    expect(ev.some(e => e.type === 'hide')).toBe(true);
    expect(g.state.cards[a].revealed).toBe(false);
    expect(g.state.cards[b].revealed).toBe(false);
    expect(g.locked).toBe(false);
  });

  it('carta já revelada é no-op (não conta jogada dupla)', () => {
    const g = jogoFixo();
    g.flip(0);
    expect(g.flip(0)).toEqual([]);
    expect(g.state.moves).toBe(0); // jogada só fecha no 2º flip
  });
});

describe('modo extremo', () => {
  it(`swap dispara a cada ${SWAP_APOS_ERROS} erros seguidos, só troca pos de fechadas, ids intactos`, () => {
    for (let seed = 0; seed < 40; seed++) {
      const rng = seededRng(seed);
      const g = createGame({ animalIds: ANIMAIS, pairs: 6, mode: MODES.EXTREMO, rng, now: () => 0 });
      const antes = g.state.cards.map(c => `${c.animal}:${c.side}`).sort();

      let erros = 0, swaps = 0;
      // força erros até disparar swap
      while (erros < SWAP_APOS_ERROS) {
        const [a, b] = (() => {
          const livres = g.state.cards.map((c, i) => i).filter(i => !g.state.cards[i].matched && !g.state.cards[i].revealed);
          for (const i of livres) for (const j of livres)
            if (i !== j && g.state.cards[i].animal !== g.state.cards[j].animal) return [i, j];
          return [null, null];
        })();
        if (a === null) break;
        g.flip(a);
        const ev = g.flip(b);
        if (ev.some(e => e.type === 'mismatch')) {
          erros++;
          const evR = g.resolveMismatch();
          swaps += evR.filter(e => e.type === 'swap').length;
        }
      }
      expect(swaps).toBe(1);
      // multiset de cartas intacto (swap só muda pos)
      const depois = g.state.cards.map(c => `${c.animal}:${c.side}`).sort();
      expect(depois).toEqual(antes);
      // posições continuam únicas
      expect(new Set(g.state.cards.map(c => c.pos)).size).toBe(g.state.cards.length);
      expect(validateDeck(g.state.cards)).toBe(true);
    }
  });

  it('zen e tempo nunca fazem swap', () => {
    for (const mode of [MODES.ZEN, MODES.TEMPO]) {
      const rng = seededRng(3);
      const g = createGame({ animalIds: ANIMAIS, pairs: 4, mode, rng, now: () => 0 });
      let swaps = 0;
      for (let k = 0; k < 10; k++) {
        const livres = g.state.cards.map((c, i) => i).filter(i => !g.state.cards[i].matched && !g.state.cards[i].revealed);
        let par = null;
        for (const i of livres) for (const j of livres)
          if (i !== j && g.state.cards[i].animal !== g.state.cards[j].animal) { par = [i, j]; break; }
        if (!par) break;
        g.flip(par[0]);
        if (g.flip(par[1]).some(e => e.type === 'mismatch')) {
          swaps += g.resolveMismatch().filter(e => e.type === 'swap').length;
        }
      }
      expect(swaps).toBe(0);
    }
  });
});

describe('timer e estrelas', () => {
  it('timer inicia no 1º flip e para no último match', () => {
    let t = 0;
    const g = createGame({ animalIds: ANIMAIS.slice(0, 4), pairs: 4, mode: MODES.TEMPO, rng: () => 0, now: () => t });
    expect(g.elapsed()).toBe(0);

    // completa a 1ª jogada com um par conhecido (deixa o estado limpo p/ o solver)
    const cards = g.state.cards;
    let par = null;
    for (let i = 0; i < cards.length && !par; i++)
      for (let j = i + 1; j < cards.length; j++)
        if (cards[i].animal === cards[j].animal) { par = [i, j]; break; }

    t = 100;
    g.flip(par[0]);               // start = 100
    t = 500;
    expect(g.elapsed()).toBe(400);
    g.flip(par[1]);               // match, estado limpo

    const rng = seededRng(1);
    t = 9000;
    solve(g, rng);
    const fim = g.elapsed();
    t = 99999;
    expect(g.elapsed()).toBe(fim); // congelou no win
  });

  it('estrelas 1–3 coerentes', () => {
    expect(stars(4, 4)).toBe(3);     // perfeito
    expect(stars(7, 4)).toBe(2);
    expect(stars(30, 4)).toBe(1);
    for (let m = 4; m < 100; m++) {
      const s = stars(m, 9);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(3);
    }
  });
});

describe('ranking', () => {
  function mockStorage() {
    const m = new Map();
    return {
      getItem: k => m.get(k) ?? null,
      setItem: (k, v) => m.set(k, String(v))
    };
  }

  it('ordena por tempo, corta top-5, persiste e rehidrata', () => {
    const st = mockStorage();
    for (let i = 0; i < 8; i++) {
      saveScore(st, 'tempo', 6, { iniciais: 'AB' + i, tempoMs: 1000 * (8 - i), jogadas: 10 });
    }
    const top = getTop(st, 'tempo', 6);
    expect(top).toHaveLength(TOP);
    const tempos = top.map(e => e.tempoMs);
    expect(tempos).toEqual([...tempos].sort((a, b) => a - b));
    // rehidrata de string crua
    expect(loadRanking(st)).toEqual(JSON.parse(st.getItem('memoria-ranking-v1')));
  });

  it('rank retornado e qualifies coerentes', () => {
    const st = mockStorage();
    for (let i = 0; i < 5; i++) saveScore(st, 'extremo', 9, { iniciais: 'AAA', tempoMs: (i + 1) * 1000, jogadas: 9 });
    expect(qualifies(st, 'extremo', 9, 500)).toBe(true);
    expect(qualifies(st, 'extremo', 9, 99999)).toBe(false);
    const { rank } = saveScore(st, 'extremo', 9, { iniciais: 'ZZZ', tempoMs: 500, jogadas: 9 });
    expect(rank).toBe(1);
  });

  it('iniciais sanitizadas: 3 letras A-Z', () => {
    expect(sanitizeIniciais('lu!2c')).toBe('LUC');
    expect(sanitizeIniciais('a')).toBe('AAA');
    expect(sanitizeIniciais('')).toBe('AAA');
    expect(sanitizeIniciais('ABCDEF')).toBe('ABC');
  });

  it('storage corrompido não explode', () => {
    const st = mockStorage();
    st.setItem('memoria-ranking-v1', '{nope');
    expect(loadRanking(st)).toEqual({});
    expect(getTop(st, 'tempo', 4)).toEqual([]);
  });
});
