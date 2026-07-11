import * as THREE from 'three';

// Shader cartoon: carta com borda de tinta irregular (wobble tipo mão-livre),
// cantos arredondados via SDF, grão de papel e leve posterização.
// Frente/verso decididos por gl_FrontFacing num único material DoubleSide.

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uBend;   // 0..1 durante o flip: curva a carta como papel
  uniform float uSeed;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // curl de papel durante o flip
    float curl = sin(uv.x * 3.14159) * uBend * 0.22;
    pos.z += curl;

    // respiro sutil (carta "viva")
    pos.z += sin(uTime * 1.4 + uSeed * 6.28 + uv.y * 2.0) * 0.008;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uFront;
  uniform sampler2D uBack;
  uniform float uTime;
  uniform float uSeed;
  uniform float uHover;    // 0..1 realce de hover
  uniform float uPulse;    // 0..1 anel de celebração no match
  uniform vec2  uAspect;   // (largura, altura) da carta

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // SDF retângulo arredondado
  float sdRoundRect(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    // espaço da carta em unidades reais (mantém cantos redondos sem distorção)
    vec2 p = (vUv - 0.5) * uAspect;
    vec2 halfSize = uAspect * 0.5;

    // wobble mão-livre na borda: desloca o SDF com ruído de baixa frequência
    float wob = (noise(vUv * 9.0 + uSeed * 37.0) - 0.5) * 0.035;
    float d = sdRoundRect(p, halfSize - 0.05, 0.16) + wob;

    // fora da carta: transparente
    float aa = fwidth(d) * 1.5;
    float inside = 1.0 - smoothstep(0.0, aa, d);
    if (inside < 0.01) discard;

    // contorno de tinta preta, espessura irregular (banda -inkW < d < 0)
    float inkW = 0.035 + (noise(vUv * 14.0 + uSeed * 11.0) - 0.5) * 0.02;
    float ink = smoothstep(-inkW - aa, -inkW + aa, d);

    // linha interna fina (double stroke, cara de rascunho editorial)
    float d2 = d + 0.085;
    float ink2 = smoothstep(-0.028 - aa, -0.028 + aa, d2)
               * (1.0 - smoothstep(-0.008 - aa, -0.008 + aa, d2));

    // frente ou verso
    vec2 uvFace = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);
    vec4 tex = gl_FrontFacing ? texture2D(uFront, uvFace)
                              : texture2D(uBack, uvFace);
    vec3 col = tex.rgb;

    // posterização leve → cores mais chapadas, cara de cartoon
    vec3 quant = floor(col * 7.0 + 0.5) / 7.0;
    col = mix(col, quant, 0.55);

    // grão de papel
    float grain = hash(vUv * vec2(700.0, 900.0) + uSeed);
    col *= 0.965 + grain * 0.05;

    // hover: leve brilho quente
    col = mix(col, col * 1.08 + vec3(0.04, 0.03, 0.0), uHover);

    // pulso de match: anel dourado que expande do centro
    if (uPulse > 0.001) {
      float dist = length(p);
      float onda = exp(-pow((dist - uPulse * 1.7) * 7.0, 2.0));
      col += vec3(0.45, 0.35, 0.1) * onda * (1.0 - uPulse);
    }

    // aplica tintas
    col = mix(col, vec3(0.07, 0.07, 0.07), max(ink, ink2 * 0.85));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createCardMaterial(frontTexture, backTexture, cardW, cardH) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFront:  { value: frontTexture },
      uBack:   { value: backTexture },
      uTime:   { value: 0 },
      uBend:   { value: 0 },
      uHover:  { value: 0 },
      uPulse:  { value: 0 },
      uSeed:   { value: Math.random() },
      uAspect: { value: new THREE.Vector2(cardW, cardH) }
    },
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    transparent: true
  });
}
