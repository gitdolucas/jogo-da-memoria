// Ranking local top-5 por modo+dificuldade (localStorage injetável p/ teste).

const KEY = 'memoria-ranking-v1';
export const TOP = 5;

export function sanitizeIniciais(s) {
  const limpo = String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  return limpo.padEnd(3, 'A');
}

export function loadRanking(storage = globalThis.localStorage) {
  try {
    return JSON.parse(storage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

export function getTop(storage, mode, pairs) {
  const all = loadRanking(storage);
  return all[mode]?.[pairs] ?? [];
}

// Insere score; retorna { list, rank } — rank = posição (1-based) ou null se fora do top.
export function saveScore(storage, mode, pairs, { iniciais, tempoMs, jogadas }) {
  const all = loadRanking(storage);
  const entry = {
    iniciais: sanitizeIniciais(iniciais),
    tempoMs: Math.max(0, Math.round(tempoMs)),
    jogadas: Math.max(0, Math.round(jogadas)),
    data: new Date().toISOString().slice(0, 10)
  };
  const list = [...(all[mode]?.[pairs] ?? []), entry]
    .sort((a, b) => a.tempoMs - b.tempoMs || a.jogadas - b.jogadas)
    .slice(0, TOP);

  all[mode] = all[mode] ?? {};
  all[mode][pairs] = list;
  storage.setItem(KEY, JSON.stringify(all));

  const rank = list.indexOf(entry);
  return { list, rank: rank === -1 ? null : rank + 1 };
}

// true se o tempo entra no top-5 (pré-check antes de pedir iniciais)
export function qualifies(storage, mode, pairs, tempoMs) {
  const list = getTop(storage, mode, pairs);
  return list.length < TOP || tempoMs < list[list.length - 1].tempoMs;
}

export function formatTempo(ms) {
  const s = Math.floor(ms / 1000);
  const cent = Math.floor((ms % 1000) / 10);
  const min = Math.floor(s / 60);
  return `${String(min).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.${String(cent).padStart(2, '0')}`;
}
