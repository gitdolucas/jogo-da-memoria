import * as THREE from 'three';

// Carrega a cena-díptico gerada (IA), detecta calha central (faixa branca ou
// linha preta) e molduras desenhadas, corta as duas metades limpas (carta A/B)
// e carimba o ícone do casal no rodapé.

const TEX_W = 512;
const TEX_H = 683;
const CREAM = '#F4EEDC';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Falha ao carregar ${src}`));
    img.src = src;
  });
}

function iconToImage(iconMarkup) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 70">${iconMarkup}</svg>`;
  return loadImage('data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))));
}

function makeTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---- análise de pixels: calha central + molduras ----
function analyzeScene(img) {
  const W = img.width, H = img.height;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, W, H).data;

  const isWhite = i => data[i] > 238 && data[i + 1] > 238 && data[i + 2] > 232;
  const isDark = i => data[i] + data[i + 1] + data[i + 2] < 240;

  function colFrac(x, test) {
    let n = 0, tot = 0;
    for (let y = 0; y < H; y += 2) { if (test((y * W + x) * 4)) n++; tot++; }
    return n / tot;
  }
  function rowFrac(y, x0, x1, test) {
    let n = 0, tot = 0;
    for (let x = x0; x < x1; x += 2) { if (test((y * W + x) * 4)) n++; tot++; }
    return n / tot;
  }

  // calha: colunas quase todas brancas (faixa) ou quase todas pretas (linha)
  let g0 = -1, g1 = -1;
  for (let x = Math.floor(W * 0.38); x < W * 0.62; x++) {
    if (colFrac(x, isWhite) > 0.85 || colFrac(x, isDark) > 0.4) {
      if (g0 < 0) g0 = x;
      g1 = x;
    }
  }
  if (g0 < 0) { g0 = (W >> 1) - 2; g1 = (W >> 1) + 2; }

  // moldura desenhada dentro de uma metade: linhas verticais/horizontais cheias
  function frameCrop(x0, x1) {
    const pad = Math.round(W * 0.006);
    const scanX = Math.floor((x1 - x0) * 0.2);
    let nx0 = x0, nx1 = x1, foundV = false;
    for (let x = x0; x < x0 + scanX; x++)
      if (colFrac(x, isDark) > 0.35) { nx0 = x + pad; foundV = true; }
    for (let x = x1 - 1; x > x1 - scanX; x--)
      if (colFrac(x, isDark) > 0.35) { nx1 = x - pad; foundV = true; }

    let y0 = 0, y1 = H;
    if (foundV) { // só procura topo/rodapé se a moldura lateral existe
      const scanY = Math.floor(H * 0.2);
      for (let y = 0; y < scanY; y++)
        if (rowFrac(y, nx0, nx1, isDark) > 0.35) y0 = y + pad;
      for (let y = H - 1; y > H - scanY; y--)
        if (rowFrac(y, nx0, nx1, isDark) > 0.35) y1 = y - pad;
    }
    return { x0: nx0, x1: nx1, y0, y1 };
  }

  return { img, left: frameCrop(0, g0), right: frameCrop(g1 + 1, W) };
}

// desenha uma metade recortada na carta 3:4, encostada na borda de junção
function drawHalf(scene, iconImg, cor, side) {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  const r = side === 'A' ? scene.left : scene.right;
  const sw = r.x1 - r.x0;
  const sh = r.y1 - r.y0;

  // contain: nunca corta o desenho; sobra vira fundo creme
  const scale = Math.min(TEX_W / sw, TEX_H / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  // carta A encosta na direita (junção), carta B na esquerda
  const dx = side === 'A' ? TEX_W - dw : 0;
  const dy = (TEX_H - dh) / 2;
  ctx.drawImage(scene.img, r.x0, r.y0, sw, sh, dx, dy, dw, dh);

  // selo do ícone no rodapé
  const cx = TEX_W / 2;
  const cy = TEX_H - 62;
  ctx.beginPath();
  ctx.arc(cx, cy, 40, 0, Math.PI * 2);
  ctx.fillStyle = cor;
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#111';
  ctx.stroke();
  ctx.drawImage(iconImg, cx - 26, cy - 26, 52, 52);

  return makeTexture(canvas);
}

export async function loadAnimalTextures(animal) {
  const [img, iconImg] = await Promise.all([
    loadImage(`/cards/${animal.id}.png`),
    iconToImage(animal.icone)
  ]);
  const scene = analyzeScene(img);
  return {
    A: drawHalf(scene, iconImg, animal.cor, 'A'),
    B: drawHalf(scene, iconImg, animal.cor, 'B')
  };
}

export async function loadBackTexture() {
  const img = await loadImage('/cards/verso.png');
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, TEX_W, TEX_H);
  return makeTexture(canvas);
}
