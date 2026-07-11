import * as THREE from 'three';
import { ANIMALS } from './animals.js';
import { createCardMaterial } from './cardShader.js';
import { loadAnimalTextures, loadBackTexture } from './textures.js';
import { createGame, stars, MODES } from './game.js';
import { getTop, saveScore, qualifies, formatTempo } from './ranking.js';
import { initAudio, sfx, toggleMudo, estaMudo } from './audio.js';
import { inkTransition, makeSpriteTextures, Particles, easeOutCubic, easeOutBack } from './fx.js';

// ---------- constantes ----------
const CARD_W = 1.575;
const CARD_H = 2.1;
const VIEW_H = 10;
const NOMES_MODO = { zen: '🧸 ZEN', tempo: '⏱️ CONTRA-RELÓGIO', extremo: '🔥 EXTREMO' };

// ---------- three ----------
const container = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#F4EEDC');

let aspect = window.innerWidth / window.innerHeight;
const camera = new THREE.OrthographicCamera(
  -VIEW_H * aspect / 2, VIEW_H * aspect / 2, VIEW_H / 2, -VIEW_H / 2, 0.1, 100
);
camera.position.z = 10;

const viewW = () => VIEW_H * aspect;
const portrait = () => aspect < 0.85;

// pontinhos decorativos
{
  const dotGeo = new THREE.CircleGeometry(0.045, 16);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (let i = 0; i < 14; i++) {
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.position.set((Math.random() - 0.5) * VIEW_H * 2.2, (Math.random() - 0.5) * VIEW_H * 0.95, -1);
    dot.scale.setScalar(0.5 + Math.random());
    scene.add(dot);
  }
}

const particles = new Particles(scene, makeSpriteTextures());

// ---------- tweens ----------
const anims = [];
// owner: cancela tween de posição anterior do mesmo mesh (evita dois voos brigando)
function tween(dur, apply, { ease = easeOutCubic, done, delay = 0, owner = null } = {}) {
  if (owner) {
    for (let i = anims.length - 1; i >= 0; i--) {
      if (anims[i].owner === owner) anims.splice(i, 1);
    }
  }
  anims.push({ t: -delay, dur, apply, ease, done, owner });
}

// ---------- texturas ----------
let backTexture = null;
const texCache = new Map();
const animalById = Object.fromEntries(ANIMALS.map(a => [a.id, a]));

async function garantirTexturas(ids) {
  if (!backTexture) backTexture = await loadBackTexture();
  await Promise.all(ids.map(async id => {
    if (!texCache.has(id)) texCache.set(id, await loadAnimalTextures(animalById[id]));
  }));
}

// ---------- telas ----------
const el = id => document.getElementById(id);
const TELAS = ['splash', 'menu', 'dificuldade', 'ranking', 'fim', 'iniciais'];
function mostrarTela(nome) {
  for (const t of TELAS) el(t).classList.toggle('hidden', t !== nome);
  el('hud').classList.toggle('hidden', nome !== null);
}

// ---------- fundo do menu: cartas flutuando ----------
const menuCards = [];
function criarFundoMenu() {
  if (menuCards.length || !backTexture) return;
  const geo = new THREE.PlaneGeometry(CARD_W, CARD_H, 8, 8);
  for (let i = 0; i < 9; i++) {
    const mat = createCardMaterial(backTexture, backTexture, CARD_W, CARD_H);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((Math.random() - 0.5) * viewW() * 0.95, (Math.random() - 0.5) * VIEW_H * 0.9, -0.5);
    m.rotation.z = (Math.random() - 0.5) * 0.7;
    m.scale.setScalar(0.5 + Math.random() * 0.45);
    m.userData.drift = {
      vy: 0.08 + Math.random() * 0.15,
      vr: (Math.random() - 0.5) * 0.12,
      fase: Math.random() * Math.PI * 2
    };
    menuCards.push(m);
    scene.add(m);
  }
}
function fundoMenuVisivel(v) {
  for (const m of menuCards) m.visible = v;
}

// ---------- layout responsivo ----------
function layoutBoard(nCards) {
  const W = viewW();
  const isP = portrait();
  const margemTopo = 1.3;

  // área do tabuleiro e da coluna/faixa FOUND
  const board = isP
    ? { x0: -W / 2 + 0.25, x1: W / 2 - 0.25, y0: -VIEW_H / 2 + VIEW_H * 0.17, y1: VIEW_H / 2 - margemTopo }
    : { x0: -W / 2 + 0.35, x1: W * 0.30, y0: -VIEW_H / 2 + 0.35, y1: VIEW_H / 2 - margemTopo };

  const availW = board.x1 - board.x0;
  const availH = board.y1 - board.y0;
  const gap = 0.18;

  let melhor = { scale: 0, cols: 1 };
  for (let cols = 1; cols <= nCards; cols++) {
    const rows = Math.ceil(nCards / cols);
    const s = Math.min(
      availW / (cols * (CARD_W + gap)),
      availH / (rows * (CARD_H + gap))
    );
    if (s > melhor.scale) melhor = { scale: s, cols };
  }
  const { cols } = melhor;
  const scale = Math.min(melhor.scale, 1.15);
  const rows = Math.ceil(nCards / cols);
  const cw = CARD_W * scale + gap;
  const ch = CARD_H * scale + gap;
  const cx = (board.x0 + board.x1) / 2;
  const cy = (board.y0 + board.y1) / 2;

  const positions = [];
  for (let i = 0; i < nCards; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    positions.push({
      x: cx + (col - (cols - 1) / 2) * cw,
      y: cy - (row - (rows - 1) / 2) * ch
    });
  }

  // slots FOUND
  const nPairs = nCards / 2;
  const found = [];
  if (isP) {
    const fy = -VIEW_H / 2 + VIEW_H * 0.085;
    const fs = Math.min(0.34, (W - 0.5) / (nPairs * (CARD_W * 2 + 0.25)));
    for (let i = 0; i < nPairs; i++) {
      found.push({
        x: (i - (nPairs - 1) / 2) * (CARD_W * 2 * fs + 0.22),
        y: fy,
        scale: fs
      });
    }
  } else {
    const fx = W * 0.335;
    const colunas = nPairs > 6 ? 2 : 1;
    const fs = Math.min(0.42, (VIEW_H - 2.6) / (Math.ceil(nPairs / colunas) * (CARD_H + 0.5)));
    const pw = CARD_W * 2 * fs + 0.3;
    for (let i = 0; i < nPairs; i++) {
      const c = i % colunas;
      const r = Math.floor(i / colunas);
      found.push({
        x: fx + (c - (colunas - 1) / 2) * pw,
        y: VIEW_H / 2 - 1.9 - r * (CARD_H * fs + 0.32),
        scale: fs
      });
    }
  }

  return { positions, scale, found };
}

// ---------- sessão de jogo ----------
let sessao = null; // { game, mode, pairs, meshes, layout, foundCount }

function limparSessao() {
  if (!sessao) return;
  for (const m of sessao.meshes) {
    scene.remove(m);
    m.material.dispose();
  }
  sessao = null;
  el('toast').classList.add('hidden');
}

const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H, 24, 24);

async function iniciarPartida(mode, pairs) {
  limparSessao();
  const game = createGame({ animalIds: ANIMALS.map(a => a.id), pairs, mode });
  await garantirTexturas([...new Set(game.state.cards.map(c => c.animal))]);

  const layout = layoutBoard(game.state.cards.length);
  const meshes = game.state.cards.map((card, i) => {
    const tex = texCache.get(card.animal)[card.side];
    const mat = createCardMaterial(tex, backTexture, CARD_W, CARD_H);
    const m = new THREE.Mesh(cardGeo, mat);
    const p = layout.positions[card.pos];
    m.position.set(p.x, p.y + VIEW_H * 1.2, 0);
    m.rotation.y = Math.PI;
    m.rotation.z = (Math.random() - 0.5) * 0.06;
    m.scale.setScalar(layout.scale);
    m.userData.idx = i;
    scene.add(m);

    // cascata de entrada com bounce
    tween(0.65, t => { m.position.y = p.y + VIEW_H * 1.2 * (1 - t); },
      { ease: easeOutBack, delay: i * 0.045, owner: m, done: i % 3 === 0 ? () => sfx('flip') : undefined });
    return m;
  });

  // zoom suave da câmera
  camera.zoom = 1.08;
  camera.updateProjectionMatrix();
  tween(0.9, t => { camera.zoom = 1.08 - 0.08 * t; camera.updateProjectionMatrix(); });

  sessao = { game, mode, pairs, meshes, layout, foundCount: 0 };
  el('hud-modo').textContent = NOMES_MODO[mode];
  el('hud-timer').textContent = mode === MODES.ZEN ? '' : '00:00.00';
  mostrarTela(null);
}

function reposicionar() {
  if (!sessao) return;
  const layout = layoutBoard(sessao.game.state.cards.length);
  sessao.layout = layout;
  sessao.game.state.cards.forEach((card, i) => {
    const m = sessao.meshes[i];
    if (card.matched) return; // pares achados são re-locados pelo slot found
    const p = layout.positions[card.pos];
    const from = m.position.clone();
    tween(0.4, t => {
      m.position.x = from.x + (p.x - from.x) * t;
      m.position.y = from.y + (p.y - from.y) * t;
    }, { owner: m });
    m.scale.setScalar(layout.scale);
  });
  // re-loca pares achados
  let slot = 0;
  const porPar = new Map();
  sessao.game.state.cards.forEach((c, i) => {
    if (!c.matched) return;
    if (!porPar.has(c.animal)) porPar.set(c.animal, []);
    porPar.get(c.animal).push(i);
  });
  for (const [, [i1, i2]] of porPar) {
    const f = layout.found[slot++];
    const a = sessao.game.state.cards[i1].side === 'A' ? i1 : i2;
    const b = a === i1 ? i2 : i1;
    posicionarPar(a, b, f, 0.3);
  }
}

function posicionarPar(idxA, idxB, f, dur = 0.7) {
  [[idxA, -1], [idxB, 1]].forEach(([idx, dir]) => {
    const m = sessao.meshes[idx];
    const from = m.position.clone();
    const fromS = m.scale.x;
    const fromR = m.rotation.z;
    const tx = f.x + dir * CARD_W * f.scale / 2;
    tween(dur, t => {
      m.position.x = from.x + (tx - from.x) * t;
      m.position.y = from.y + (f.y - from.y) * t;
      m.position.z = Math.sin(t * Math.PI) * 0.6 + 0.02 * dir;
      m.scale.setScalar(fromS + (f.scale - fromS) * t);
      m.rotation.z = fromR * (1 - t);
    }, { owner: m });
  });
}

// ---------- animações de carta ----------
function animFlip(idx, paraFrente, done) {
  const m = sessao.meshes[idx];
  const from = m.rotation.y;
  const to = paraFrente ? 0 : Math.PI;
  tween(0.45, t => {
    m.rotation.y = from + (to - from) * t;
    m.material.uniforms.uBend.value = Math.sin(t * Math.PI);
    m.position.z = Math.sin(t * Math.PI) * 0.8;
  }, { done });
}

function animPulse(idx) {
  const u = sessao.meshes[idx].material.uniforms.uPulse;
  tween(0.7, t => { u.value = t; }, { done: () => { u.value = 0; } });
}

function animSwap(iA, iB) {
  const mA = sessao.meshes[iA];
  const mB = sessao.meshes[iB];
  const pA = mA.position.clone();
  const pB = mB.position.clone();
  sfx('swap');
  [[mA, pA, pB], [mB, pB, pA]].forEach(([m, de, para], k) => {
    tween(0.75, t => {
      m.position.x = de.x + (para.x - de.x) * t;
      m.position.y = de.y + (para.y - de.y) * t + Math.sin(t * Math.PI) * (k ? -0.9 : 0.9);
      m.position.z = Math.sin(t * Math.PI) * 0.5;
      m.rotation.z = Math.sin(t * Math.PI * 2) * 0.15;
    }, { owner: m });
  });
}

// ---------- toast ----------
let toastTimer = null;
function showToast(title, text, ms) {
  el('toast-title').textContent = title;
  el('toast-text').textContent = text;
  el('toast').classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el('toast').classList.add('hidden'), ms);
}

// ---------- fluxo de eventos do jogo ----------
function processarEventos(events) {
  for (const ev of events) {
    if (ev.type === 'reveal') {
      sfx('flip');
      animFlip(ev.card, true);
    }
    if (ev.type === 'match') onMatch(ev);
    if (ev.type === 'mismatch') {
      setTimeout(() => {
        sfx('erro');
        const evR = sessao?.game.resolveMismatch() ?? [];
        for (const e of evR) {
          if (e.type === 'hide') {
            animFlip(e.a, false);
            animFlip(e.b, false);
          }
          if (e.type === 'swap') setTimeout(() => sessao && animSwap(e.a, e.b), 500);
        }
      }, sessao.mode === MODES.ZEN ? 1200 : 900);
    }
    if (ev.type === 'win') setTimeout(() => onWin(ev), 900);
  }
}

function onMatch(ev) {
  const { game, layout, mode } = sessao;
  const f = layout.found[sessao.foundCount++];
  const animal = animalById[ev.animal];
  sfx('match');
  animPulse(ev.a);
  animPulse(ev.b);

  const meio = sessao.meshes[ev.a].position.clone().add(sessao.meshes[ev.b].position).multiplyScalar(0.5);
  meio.z = 2;
  particles.burst(meio, { n: mode === MODES.ZEN ? 26 : 14 });

  const idxA = game.state.cards[ev.a].side === 'A' ? ev.a : ev.b;
  const idxB = idxA === ev.a ? ev.b : ev.a;
  setTimeout(() => sessao && posicionarPar(idxA, idxB, f), 550);

  showToast(`⭐ ${animal.nome}!`, animal.curiosidade, mode === MODES.ZEN ? 6000 : 3200);
}

function onWin(ev) {
  if (!sessao) return;
  const { mode, pairs } = sessao;
  sfx('vitoria');
  particles.rain(viewW(), VIEW_H, { n: portrait() ? 80 : 140 });

  // mosaico: pares achados se espalham pelo centro
  const nP = sessao.layout.found.length;
  const colunas = Math.ceil(Math.sqrt(nP));
  const ms = portrait() ? 0.5 : 0.62;
  const pw = CARD_W * 2 * ms + 0.4;
  const ph = CARD_H * ms + 0.4;
  let slot = 0;
  const porPar = new Map();
  sessao.game.state.cards.forEach((c, i) => {
    if (!porPar.has(c.animal)) porPar.set(c.animal, []);
    porPar.get(c.animal).push(i);
  });
  for (const [, [i1, i2]] of porPar) {
    const col = slot % colunas;
    const row = Math.floor(slot / colunas);
    slot++;
    const f = {
      x: (col - (colunas - 1) / 2) * pw,
      y: (Math.ceil(nP / colunas) - 1) / 2 * ph - row * ph - 0.3,
      scale: ms
    };
    const a = sessao.game.state.cards[i1].side === 'A' ? i1 : i2;
    posicionarPar(a, a === i1 ? i2 : i1, f, 0.9);
  }

  const tempoMs = ev.tempoMs;
  setTimeout(() => {
    if (!sessao) return;
    if (mode !== MODES.ZEN && qualifies(localStorage, mode, pairs, tempoMs)) {
      prepararIniciais(mode, pairs, tempoMs, ev.moves);
    } else {
      mostrarFim(mode, pairs, tempoMs, ev.moves);
    }
  }, 2100);
}

function mostrarFim(mode, pairs, tempoMs, moves) {
  const estrelasEl = el('fim-estrelas');
  if (mode === MODES.ZEN) {
    const n = stars(moves, pairs);
    estrelasEl.innerHTML = [1, 2, 3].map(i => `<span class="${i <= n ? '' : 'off'}">⭐</span>`).join('');
    estrelasEl.classList.remove('hidden');
    estrelasEl.classList.add('anima');
    el('fim-titulo').textContent = n === 3 ? '🎉 Incrível!' : n === 2 ? '🎉 Muito bem!' : '🎉 Você conseguiu!';
    el('fim-info').textContent = `Você encontrou os ${pairs} casais de animais!`;
  } else {
    estrelasEl.classList.add('hidden');
    estrelasEl.classList.remove('anima');
    el('fim-titulo').textContent = '🎉 Parabéns!';
    el('fim-info').textContent = `Tempo: ${formatTempo(tempoMs)} · ${moves} jogadas`;
  }
  mostrarTela('fim');
}

// ---------- iniciais arcade ----------
let iniciaisCtx = null;
function prepararIniciais(mode, pairs, tempoMs, moves) {
  iniciaisCtx = { mode, pairs, tempoMs, moves, letras: [] };
  el('iniciais-info').textContent = `${NOMES_MODO[mode]} · ${pairs} casais · ${formatTempo(tempoMs)}`;
  atualizarIniciais();
  mostrarTela('iniciais');
}

function atualizarIniciais() {
  const spans = el('iniciais-display').children;
  for (let i = 0; i < 3; i++) {
    spans[i].textContent = iniciaisCtx.letras[i] ?? 'A';
    spans[i].classList.toggle('cursor', i === iniciaisCtx.letras.length);
  }
}

{
  const teclado = el('teclado');
  for (const l of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const b = document.createElement('button');
    b.textContent = l;
    b.addEventListener('click', () => {
      if (iniciaisCtx.letras.length < 3) {
        iniciaisCtx.letras.push(l);
        sfx('flip');
        atualizarIniciais();
      }
    });
    teclado.appendChild(b);
  }
  el('btn-apagar').addEventListener('click', () => {
    iniciaisCtx.letras.pop();
    atualizarIniciais();
  });
  el('btn-salvar').addEventListener('click', () => {
    const { mode, pairs, tempoMs, moves } = iniciaisCtx;
    const { rank } = saveScore(localStorage, mode, pairs, {
      iniciais: iniciaisCtx.letras.join(''),
      tempoMs,
      jogadas: moves
    });
    sfx('match');
    abrirRanking(mode, pairs, rank);
  });
}

// ---------- ranking ----------
const RANK_TABS = [
  [MODES.TEMPO, 4], [MODES.TEMPO, 6], [MODES.TEMPO, 9],
  [MODES.EXTREMO, 4], [MODES.EXTREMO, 6], [MODES.EXTREMO, 9]
];

function abrirRanking(mode = MODES.TEMPO, pairs = 4, destaqueRank = null) {
  const tabs = el('ranking-tabs');
  tabs.innerHTML = '';
  for (const [m, p] of RANK_TABS) {
    const b = document.createElement('button');
    b.textContent = `${m === MODES.TEMPO ? '⏱' : '🔥'} ${p}`;
    b.classList.toggle('ativa', m === mode && p === pairs);
    b.addEventListener('click', () => abrirRanking(m, p, null));
    tabs.appendChild(b);
  }
  const lista = el('ranking-lista');
  const top = getTop(localStorage, mode, pairs);
  lista.innerHTML = top.length
    ? top.map((e, i) =>
      `<li class="${destaqueRank === i + 1 ? 'destaque' : ''}">
        <span class="pos">${i + 1}º</span>
        <span class="ini">${e.iniciais}</span>
        <span class="jog">${e.jogadas} jogadas</span>
        <span class="tempo">${formatTempo(e.tempoMs)}</span>
      </li>`).join('')
    : '<li class="vazio">Ninguém jogou ainda — seja o primeiro! 🏁</li>';
  mostrarTela('ranking');
}

// ---------- navegação ----------
let modoEscolhido = null;
let ultimaPartida = null;

el('splash').addEventListener('click', async () => {
  initAudio();
  el('btn-som').textContent = estaMudo() ? '🔇' : '🔊';
  if (!backTexture) backTexture = await loadBackTexture();
  criarFundoMenu();
  const cortina = await inkTransition({ cover: true, dur: 600 });
  mostrarTela('menu');
  fundoMenuVisivel(true);
  cortina.remove();
  inkTransition({ cover: false, dur: 600 });
}, { once: true });

document.querySelectorAll('.modo-card').forEach(b => {
  b.addEventListener('click', () => {
    modoEscolhido = b.dataset.mode;
    el('dif-titulo').textContent = `${NOMES_MODO[modoEscolhido]} — quantos casais?`;
    mostrarTela('dificuldade');
  });
});

document.querySelectorAll('#dificuldade .buttons button').forEach(b => {
  b.addEventListener('click', async () => {
    const pairs = +b.dataset.pairs;
    ultimaPartida = { mode: modoEscolhido, pairs };
    const cortina = await inkTransition({ cover: true, dur: 550 });
    fundoMenuVisivel(false);
    await iniciarPartida(modoEscolhido, pairs);
    cortina.remove();
    inkTransition({ cover: false, dur: 550 });
  });
});

document.querySelectorAll('.btn-voltar').forEach(b => {
  b.addEventListener('click', () => mostrarTela(b.dataset.voltar));
});

el('btn-ranking').addEventListener('click', () => abrirRanking());
el('btn-som').addEventListener('click', () => {
  el('btn-som').textContent = toggleMudo() ? '🔇' : '🔊';
});

el('btn-sair').addEventListener('click', () => {
  limparSessao();
  fundoMenuVisivel(true);
  mostrarTela('menu');
});

el('btn-denovo').addEventListener('click', async () => {
  const { mode, pairs } = ultimaPartida;
  const cortina = await inkTransition({ cover: true, dur: 550 });
  await iniciarPartida(mode, pairs);
  cortina.remove();
  inkTransition({ cover: false, dur: 550 });
});

el('btn-menu').addEventListener('click', () => {
  limparSessao();
  fundoMenuVisivel(true);
  mostrarTela('menu');
});

// esconde imagem da splash se ainda não existe (asset em geração)
el('splash-img').addEventListener('error', () => {
  el('splash-img').style.display = 'none';
});

// ---------- input do tabuleiro ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hovered = null;
const temHover = window.matchMedia('(hover: hover)').matches;

function pick(e) {
  if (!sessao) return null;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(sessao.meshes)[0];
  return hit ? hit.object.userData.idx : null;
}

renderer.domElement.addEventListener('pointerdown', e => {
  const idx = pick(e);
  if (idx === null) return;
  processarEventos(sessao.game.flip(idx));
});

if (temHover) {
  renderer.domElement.addEventListener('pointermove', e => {
    const idx = pick(e);
    const c = idx !== null ? sessao?.game.state.cards[idx] : null;
    hovered = c && !c.matched && !c.revealed ? idx : null;
    renderer.domElement.style.cursor = hovered !== null ? 'pointer' : 'default';
  });
}

// ---------- resize ----------
window.addEventListener('resize', () => {
  aspect = window.innerWidth / window.innerHeight;
  camera.left = -VIEW_H * aspect / 2;
  camera.right = VIEW_H * aspect / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  reposicionar();
});

// hook de e2e: só existe com ?test=1 na URL
if (new URLSearchParams(location.search).has('test')) {
  window.__test = {
    get sessao() { return sessao; },
    flip: i => processarEventos(sessao.game.flip(i))
  };
}

// ---------- loop ----------
const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    a.t += dt;
    if (a.t < 0) continue; // delay
    const k = Math.min(a.t / a.dur, 1);
    a.apply(a.ease(k));
    if (k >= 1) {
      anims.splice(i, 1);
      a.done?.();
    }
  }

  particles.update(dt);

  for (const m of menuCards) {
    if (!m.visible) continue;
    const d = m.userData.drift;
    m.position.y += d.vy * dt;
    m.rotation.z += d.vr * dt;
    m.material.uniforms.uTime.value = t;
    if (m.position.y > VIEW_H / 2 + CARD_H) {
      m.position.y = -VIEW_H / 2 - CARD_H;
      m.position.x = (Math.random() - 0.5) * viewW() * 0.95;
    }
  }

  if (sessao) {
    for (let i = 0; i < sessao.meshes.length; i++) {
      const m = sessao.meshes[i];
      m.material.uniforms.uTime.value = t;
      const alvo = i === hovered ? 1 : 0;
      const u = m.material.uniforms.uHover;
      u.value += (alvo - u.value) * Math.min(dt * 10, 1);
    }
    if (sessao.mode !== MODES.ZEN) {
      el('hud-timer').textContent = formatTempo(sessao.game.elapsed());
    }
  }

  renderer.render(scene, camera);
}
loop();
mostrarTela('splash');
