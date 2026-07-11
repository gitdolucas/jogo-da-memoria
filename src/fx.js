import * as THREE from 'three';

// Efeitos visuais: easings, cortina de tinta, partículas (burst/confete).

// ---------- easings ----------
export const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
export const easeOutBack = t => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

// ---------- cortina de tinta (DOM canvas overlay, noise threshold) ----------
// cover=true: tinta cobre a tela (0→1); cover=false: tinta revela (1→0).
export function inkTransition({ cover, dur = 700, color = '#111311' } = {}) {
  return new Promise(resolve => {
    const cv = document.createElement('canvas');
    cv.className = 'ink-curtain';
    const W = cv.width = Math.ceil(window.innerWidth / 4);
    const H = cv.height = Math.ceil(window.innerHeight / 4);
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d');

    // campo de ruído fixo
    const noise = new Float32Array(W * H);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random();
    // suaviza (2 passadas de box blur na horizontal/vertical p/ manchas orgânicas)
    const tmp = new Float32Array(W * H);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let s = 0, n = 0;
        for (let dx = -3; dx <= 3; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < W) { s += noise[y * W + xx]; n++; }
        }
        tmp[y * W + x] = s / n;
      }
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
        let s = 0, n = 0;
        for (let dy = -3; dy <= 3; dy++) {
          const yy = y + dy;
          if (yy >= 0 && yy < H) { s += tmp[yy * W + x]; n++; }
        }
        noise[y * W + x] = s / n;
      }
    }

    const img = ctx.createImageData(W, H);
    const rgb = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
    const t0 = performance.now();

    function frame(t) {
      let k = Math.min((t - t0) / dur, 1);
      const prog = cover ? easeInOut(k) : 1 - easeInOut(k);
      // threshold com borda suave
      for (let i = 0; i < noise.length; i++) {
        const v = noise[i];
        const a = Math.max(0, Math.min(1, (prog * 1.3 - v) * 8));
        const o = i * 4;
        img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2];
        img.data[o + 3] = a * 255;
      }
      ctx.putImageData(img, 0, 0);
      if (k < 1) requestAnimationFrame(frame);
      else {
        if (!cover) cv.remove();
        resolve(cv); // no cover, quem chamou remove depois de trocar a tela
      }
    }
    requestAnimationFrame(frame);
  });
}

// ---------- sprites de partícula (pegada/pena/estrela → CanvasTexture) ----------
function spriteTexture(draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  draw(ctx);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeSpriteTextures() {
  const estrela = spriteTexture(ctx => {
    ctx.translate(32, 32);
    ctx.fillStyle = '#FFD95A';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 12 : 26;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  const pegada = spriteTexture(ctx => {
    ctx.fillStyle = '#1D4E63';
    ctx.beginPath();
    ctx.ellipse(32, 40, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y] of [[18, 22], [28, 14], [40, 14], [48, 22]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, 5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const bolinha = spriteTexture(ctx => {
    ctx.fillStyle = '#ECA7C4';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(32, 32, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  return { estrela, pegada, bolinha };
}

// ---------- sistema de partículas ----------
export class Particles {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.pool = [];
    this.ativas = [];
  }

  _get(tex) {
    let s = this.pool.pop();
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    }
    s.material.map = tex;
    s.material.opacity = 1;
    s.material.rotation = Math.random() * Math.PI * 2;
    this.scene.add(s);
    return s;
  }

  // explosão radial num ponto (match)
  burst(pos, { n = 14, kinds = ['estrela', 'bolinha'], speed = 3.5, life = 0.8 } = {}) {
    for (let i = 0; i < n; i++) {
      const s = this._get(this.textures[kinds[i % kinds.length]]);
      s.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.ativas.push({
        s, t: 0, life: life * (0.7 + Math.random() * 0.6),
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: -4,
        vr: (Math.random() - 0.5) * 6,
        size: 0.28 + Math.random() * 0.22
      });
      s.scale.setScalar(0.01);
    }
  }

  // chuva de confete (vitória)
  rain(viewW, viewH, { n = 120, dur = 2.4 } = {}) {
    for (let i = 0; i < n; i++) {
      const kinds = ['estrela', 'pegada', 'bolinha'];
      const s = this._get(this.textures[kinds[i % 3]]);
      s.position.set((Math.random() - 0.5) * viewW, viewH / 2 + 0.5 + Math.random() * viewH, 3);
      this.ativas.push({
        s, t: 0, life: dur * (0.6 + Math.random() * 0.5),
        vx: (Math.random() - 0.5) * 1.2, vy: -(2.2 + Math.random() * 2.5), g: -1.5,
        vr: (Math.random() - 0.5) * 4,
        size: 0.3 + Math.random() * 0.3
      });
      s.scale.setScalar(0.01);
    }
  }

  update(dt) {
    for (let i = this.ativas.length - 1; i >= 0; i--) {
      const p = this.ativas[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) {
        this.scene.remove(p.s);
        this.pool.push(p.s);
        this.ativas.splice(i, 1);
        continue;
      }
      p.vy += p.g * dt;
      p.s.position.x += p.vx * dt;
      p.s.position.y += p.vy * dt;
      p.s.material.rotation += p.vr * dt;
      const pop = Math.min(k * 6, 1);           // aparece com pop
      p.s.material.opacity = 1 - Math.max(0, (k - 0.7) / 0.3);
      p.s.scale.setScalar(p.size * pop);
    }
  }
}
