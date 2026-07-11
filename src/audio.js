// WebAudio: música em loop + SFX. Inicializa no 1º gesto (autoplay policy).
// Arquivos ausentes não quebram o jogo (catch silencioso → jogo mudo).

const ARQUIVOS = {
  musica: '/sounds/musica.m4a',
  flip: '/sounds/flip.mp3',
  match: '/sounds/match.mp3',
  erro: '/sounds/erro.mp3',
  vitoria: '/sounds/vitoria.mp3',
  swap: '/sounds/swap.mp3'
};

const GANHOS = { musica: 0.14, flip: 0.35, match: 0.4, erro: 0.3, vitoria: 0.5, swap: 0.35 };

let ctx = null;
const buffers = {};
let musicaSrc = null;
let musicaGain = null;
let mudo = localStorage.getItem('memoria-mudo') === '1';

async function carregar(nome) {
  try {
    const res = await fetch(ARQUIVOS[nome]);
    if (!res.ok) return;
    buffers[nome] = await ctx.decodeAudioData(await res.arrayBuffer());
  } catch { /* sem som, sem drama */ }
}

export async function initAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  await Promise.all(Object.keys(ARQUIVOS).map(carregar));
  tocarMusica();
}

export function tocarMusica() {
  if (!ctx || !buffers.musica || musicaSrc) return;
  musicaGain = ctx.createGain();
  musicaGain.gain.value = mudo ? 0 : GANHOS.musica;
  musicaGain.connect(ctx.destination);
  musicaSrc = ctx.createBufferSource();
  musicaSrc.buffer = buffers.musica;
  musicaSrc.loop = true;
  musicaSrc.connect(musicaGain);
  musicaSrc.start();
}

export function sfx(nome) {
  if (!ctx || !buffers[nome] || mudo) return;
  const g = ctx.createGain();
  g.gain.value = GANHOS[nome] ?? 0.3;
  g.connect(ctx.destination);
  const src = ctx.createBufferSource();
  src.buffer = buffers[nome];
  src.connect(g);
  src.start();
}

export function toggleMudo() {
  mudo = !mudo;
  localStorage.setItem('memoria-mudo', mudo ? '1' : '0');
  if (musicaGain) musicaGain.gain.value = mudo ? 0 : GANHOS.musica;
  return mudo;
}

export function estaMudo() {
  return mudo;
}
