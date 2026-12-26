// Materiais procedurais: fachadas (janelas, vitrines, grades, telhas) e asfalto com faixas.
import * as THREE from './three.js';

// luz de desenho animado: a transição claro/sombra é curta, em dois degraus macios
const RAMP = new THREE.DataTexture(Uint8Array.from({ length: 128 }, (_, i) => { const d = i / 63.5 - 1, e = (a, b) => { const t = Math.min(1, Math.max(0, (d - a) / (b - a))); return t * t * (3 - 2 * t); }; return 255 * (0.62 * e(0, 0.12) + 0.38 * e(0.38, 0.55)); }), 128, 1, THREE.RedFormat);
RAMP.minFilter = RAMP.magFilter = THREE.LinearFilter; RAMP.needsUpdate = true;
// classe: que tipo de superfície é, para os efeitos opcionais (fx.js); materiais da mesma classe dividem o mesmo objeto de #defines
const CLASSES = {}; export const classes = k => CLASSES[k] ||= k === 'agua' ? {} : { TOON: '' }, TOONS = new Set();
export const toon = ({ classe = 'geral', ...o } = {}) => { const m = new THREE.MeshToonMaterial({ gradientMap: RAMP, ...o }); m.defines = classes(classe); TOONS.add(m); m.addEventListener('dispose', () => TOONS.delete(m)); return m; };

// Qualidade por distância da câmera, em metros. near: tudo; near..mid: sem ruído nem miudezas; além de mid: cor chapada e janela
// simples, menos polígonos nas árvores, e somem pintura, detalhes e placas (world.js usa os mesmos raios). PageUp/PageDown no jogo.
export const LOD = { lodN: { value: +globalThis.localStorage?.lodRaio || 250 }, lodM: { value: 0 },
  set(v) { this.lodN.value = Math.min(1000, Math.max(100, v)); if (globalThis.localStorage) localStorage.lodRaio = this.lodN.value; this.lodM.value = this.lodN.value * 2.8; return this.lodN.value; } };
LOD.set(LOD.lodN.value);
export const useLod = s => { s.uniforms.lodN = LOD.lodN; s.uniforms.lodM = LOD.lodM; };

function inject(mat, decl, vert, frag) {
  mat.onBeforeCompile = (s) => {
    useLod(s);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 fac; attribute float kind;\n${decl.match(/varying [^;]+;/g).join(' ')}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float lodN, lodM;\n${decl}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`);
  };
  mat.customProgramCacheKey = () => frag;   // sem isso o three reusa o mesmo programa entre materiais
  return mat;
}

export const NOISE = `float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
const HASH = NOISE;

// peças da fachada, em metros e com borda suavizada pela distância (px = tamanho do pixel na parede)
const FACADE = `float px;
float bx(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return 1.0 - smoothstep(-px, px, max(d.x, d.y)); }
vec3 glassC(vec2 g, float r){                                             // vidro de desenho: degradê, brilho na diagonal, sombra em cima
  vec3 c = mix(vec3(0.2, 0.42, 0.6), vec3(0.52, 0.8, 0.94), clamp(g.y * 0.5 + 0.5, 0.0, 1.0));
  if (r > 0.82) c = mix(c, vec3(1.0, 0.86, 0.6), 0.45);
  float d = fract((g.x + g.y) * 0.3 + r); c += 0.2 * (step(0.4, d) - step(0.52, d) + step(0.57, d) - step(0.61, d));
  return c * (g.y > 0.72 ? 0.74 : 1.0); }
vec3 window(vec3 c, vec2 q, vec2 o, vec2 h, float r, bool shut){           // moldura, folhas, peitoril com sombra e venezianas
  c = mix(c, c * 0.74, bx(q, o + vec2(0.05, -h.y - 0.24), vec2(h.x + 0.16, 0.08)));
  if (shut) c = mix(c, vec3(0.36, 0.56, 0.46) * (0.82 + 0.18 * step(0.5, fract(q.y / 0.13))), bx(vec2(abs(q.x - o.x), q.y), vec2(h.x + 0.3, o.y), vec2(0.2, h.y + 0.05)));
  c = mix(c, vec3(0.99, 0.98, 0.95), bx(q, o, h + 0.09));
  c = mix(c, glassC((q - o) / h, r), bx(q, o, h));
  c = mix(c, vec3(0.99, 0.98, 0.95), bx(q, o, vec2(0.035, h.y)));
  return mix(c, vec3(0.99, 0.98, 0.95), bx(q, o - vec2(0.0, h.y + 0.13), vec2(h.x + 0.17, 0.06))); }
vec3 shopFront(vec3 c, vec2 q, float bw, float r, vec3 acc){                // vitrine ou porta de aço + toldo listrado
  float w = bw * 0.44;
  c = mix(c, vec3(0.97), bx(q, vec2(0.0, 1.15), vec2(w + 0.08, 1.2)));
  vec3 f = r > 0.55 ? vec3(0.74, 0.79, 0.83) * (0.84 + 0.16 * step(0.5, fract(q.y / 0.26))) : glassC(vec2(q.x / w, q.y - 1.15), r);
  c = mix(c, f, bx(q, vec2(0.0, 1.12), vec2(w, 1.1)));
  if (r <= 0.55) { c = mix(c, vec3(0.97), bx(vec2(abs(q.x), q.y), vec2(w * 0.36, 1.1), vec2(0.035, 1.1))); c = mix(c, acc * 0.8, bx(q, vec2(0.0, 0.16), vec2(w, 0.18))); }
  float s = q.x / 0.42, e = 2.2 - 0.07 * abs(sin(s * 3.1416));
  if (abs(q.x) < w + 0.12 && q.y > e && q.y < 2.62) c = mix(acc, vec3(1.0), step(0.5, fract(s * 0.5))) * (q.y < 2.32 ? 0.88 : 1.0);
  return c; }`;

export function buildingMaterial() {
  const m = inject(toon({ classe: 'parede', vertexColors: true }),
    `varying vec2 vFac; varying float vKind; varying vec2 vDim; ${HASH} ${FACADE}`,
    `vFac = fac; vKind = kind; vDim = dim;`,
    `{
      vec3 c = diffuseColor.rgb, base = c;
      int k = int(vKind + 0.5);
      vec2 m = vFac; float H = vDim.x, L = vDim.y;
      px = max(fwidth(m.x), fwidth(m.y)) * 0.7 + 0.004;
      float sdAll = floor(fract(vKind + 0.0001) * 1000.0 + 0.5), sd = mod(sdAll, 100.0);
      int tr = int(sdAll / 100.0);                                         // térreo/fachada (overrides.json)
      bool hi = vFogDepth < lodN;
      vec3 esp = mix(base * 0.72, mix(base, vec3(0.72, 0.88, 1.0), 0.32), smoothstep(0.0, 1.0, m.y / max(H, 1.0)));   // espelhado (7xx): céu refletido, nuvens largas
      if (tr == 7) esp = mix(esp, vec3(0.88, 0.94, 0.98), 0.22 * smoothstep(0.52, 0.72, vnoise(vec2(m.x * 0.05 + sd, m.y * 0.09 + m.x * 0.03))));
      if (k == 10) {
      } else if (vFogDepth > lodM && k != 9) {                             // longe: cor chapada + uma janela simples por vão
        if (k < 6 && k != 4 && (tr < 5 || tr == 7) && m.y < H && m.y > 0.0) {
          float bw = L / max(1.0, floor(L / 3.6 + 0.5)), fh = H / max(1.0, floor(H / 3.1 + 0.5));
          vec2 q = vec2(mod(m.x, bw) - bw * 0.5, mod(m.y, fh));
          if (tr == 2) c = mix(c, vec3(0.42, 0.68, 0.84), 0.7);
          else if (tr == 7) c = esp;
          else if (k != 3 && bw > 1.7) { c = mix(c, vec3(0.97), 0.8 * bx(q, vec2(0.0, 1.6), vec2(0.8, 0.68))); c = mix(c, vec3(0.38, 0.62, 0.78), bx(q, vec2(0.0, 1.6), vec2(0.7, 0.58))); }
        } else if (k == 7) c *= 0.9;
      } else if (k == 8) {                // muro de reboco: pilaretes, rufo e base escura
        c *= 0.95 + 0.1 * (hi ? vnoise(m * 0.8) : 0.5);
        c = mix(c, c * 0.86, bx(vec2(mod(m.x, 3.0) - 1.5, 0.0), vec2(0.0), vec2(0.13, 9.0)));
        c = mix(c, min(c * 1.18, vec3(1.0)), step(H - 0.14, m.y)); c = mix(c, c * 0.72, 1.0 - step(0.3, m.y));
      } else if (k == 9) {                // grade: mureta + barras verticais (o resto é vazado)
        if (m.y > 0.45 && fract(m.x / 0.13) > 0.22 && abs(m.y - H + 0.1) > 0.04) discard;
        if (m.y <= 0.45) c = vec3(0.86, 0.82, 0.74);
      } else if (k == 7) {                // telha cerâmica: canais arredondados e fiadas desencontradas no tom
        float row = m.y / 0.42, co = m.x / 0.3, fade = hi ? 1.0 - smoothstep(0.1, 0.35, px) : 0.0, w = abs(fract(co) - 0.5) * 2.0;
        c *= 0.92 + 0.16 * (hi ? vnoise(m * 0.5) : 0.5) + 0.1 * (h21(vec2(floor(co), floor(row))) - 0.5) * fade;
        c = mix(c, c * mix(1.12, 0.74, smoothstep(0.35, 0.95, w)), fade);
        c = mix(c, c * 0.7, fade * (1.0 - smoothstep(0.0, 0.2, fract(row))));
      } else if (k == 6) {                // laje: manchas e juntas
        c *= 0.93 + 0.14 * (hi ? vnoise(m * 0.35) : 0.5);
        c = mix(c, c * 0.86, 1.0 - smoothstep(0.03, 0.03 + px, min(abs(fract(m.x / 5.0) - 0.5), abs(fract(m.y / 5.0) - 0.5)) * 5.0));
      } else if (k == 11) {               // telha metálica
        c *= 0.95 + 0.1 * mix(step(0.5, fract(m.x / 0.9)), 0.5, smoothstep(0.2, 0.6, px)) ;
      } else {
        float bay = k == 1 ? 3.4 : k == 2 ? 4.0 : k == 3 ? 6.0 : 3.6, n = max(1.0, floor(L / bay + 0.5)), bw = L / n, ci = clamp(floor(m.x / bw), 0.0, n - 1.0);
        float nf = max(1.0, floor(H / 3.1 + 0.5)), fh = H / nf, fl = floor(m.y / fh);
        vec2 q = vec2(m.x - (ci + 0.5) * bw, m.y - fl * fh);                // metros: 0 = centro do vão / piso do andar
        float r = h21(vec2(ci + sd * 1.7, fl + sd * 0.31)), rb = h21(vec2(sd, floor(L * 3.0)));
        bool blank = bw < 1.7;                                               // pano estreito: parede cega
        c *= (0.965 + 0.07 * (hi ? vnoise(m * 0.45) : 0.5)) * mix(0.93, 1.03, clamp(m.y / max(H, 1.0), 0.0, 1.0));
        vec3 acc = sd < 25.0 ? vec3(0.27, 0.53, 0.8) : sd < 50.0 ? vec3(0.82, 0.42, 0.28) : sd < 75.0 ? vec3(0.45, 0.6, 0.62) : vec3(0.95, 0.64, 0.36);
        if (m.y > H) {                                                       // platibanda: friso
          c = mix(c, vec3(1.0), 0.3 * step(H + 0.12, m.y)); if (m.y < H + 0.12) c *= 0.82;
        } else if (tr == 5) {                                                // shopping: parede cega com as faixas de cada um
          if (sd < 1.5) { float a = m.y / H; c = mix(c, vec3(0.72, 0.6, 0.47), max(step(0.36, a) * step(a, 0.46), step(0.74, a) * step(a, 0.82))); c = mix(c, c * 0.72, 1.0 - step(0.09, a)); }
          else if (sd < 2.5) { c = mix(c, vec3(0.94, 0.69, 0.27), 1.0 - step(H * 0.36, m.y)); c = mix(c, vec3(1.0), bx(vec2(0.0, m.y), vec2(0.0, H * 0.36), vec2(1.0, 0.16))); }
          c = mix(c, c * 0.93, 1.0 - smoothstep(0.02, 0.03 + px, abs(fract(m.x / 8.0) - 0.5) * 8.0));   // junta das placas
        } else if (tr == 6) {                                                // torre de faixas: vidro escuro e branco por andar
          float up = fl - floor(nf * 0.5), bd = abs(m.x / L - 0.5) * 2.0;    // embaixo faixas inteiras; depois só nas beiradas, em degraus; em cima espelho
          vec2 v = vec2(fract(m.x / 1.25) * 2.0 - 1.0, q.y / fh * 2.0 - 1.0);
          vec3 vd = mix(vec3(0.13, 0.22, 0.32), glassC(vec2(m.x / L * 2.0 - 1.0, m.y / H * 2.4 - 1.4), 0.3), up < 0.0 ? 0.3 : 0.42) * mix(1.0, 0.82, (1.0 - smoothstep(0.03, 0.12, px)) * step(0.93, max(abs(v.x), abs(v.y))));
          bool fx = q.y < fh * 0.52 && fl > 1.5 && (up < 0.0 || (up < 5.0 && bd > 0.16 + 0.17 * up + 0.05 * step(0.5, r)));
          c = fx ? vec3(0.95) * (1.0 - 0.07 * (1.0 - smoothstep(0.03, 0.12, px)) * step(0.94, abs(v.x))) : vd;
        } else if (tr == 7) {                                                // torre espelhada: panos lisos, caixilho fino e escuro, uma ou outra folha aberta
          float ew = L / max(1.0, floor(L / 1.5 + 0.5)); vec2 g = vec2(fract(m.x / ew), fract(q.y / fh * 2.0)); float rp = h21(vec2(floor(m.x / ew) + sd, fl * 2.0 + floor(q.y / fh * 2.0)));
          c = esp * (0.95 + 0.1 * rp); if (rp > 0.985) c *= 0.55;
          float ln = 1.0 - bx(vec2((g.x - 0.5) * ew, (g.y - 0.5) * fh * 0.5), vec2(0.0), vec2(ew * 0.5 - 0.035, fh * 0.25 - 0.035));
          c = mix(c, base * 0.42, 0.75 * ln * (1.0 - smoothstep(0.12, 0.5, px)));
        } else if (tr == 2) {                                                // pele de vidro
          float gx = mod(m.x, 1.5) - 0.75; vec2 g = vec2(gx / 0.75, q.y / fh * 2.0 - 1.0);
          c = mix(base, glassC(g, h21(vec2(floor(m.x / 1.5), fl))), 0.75);
          c = mix(vec3(0.86, 0.9, 0.92), c, bx(vec2(gx, q.y), vec2(0.0, fh * 0.5), vec2(0.7, fh * 0.5 - 0.09)));
        } else if (k == 3) {                                                 // galpão: chapa ondulada, faixa de vidro no alto, portão
          c *= 0.93 + 0.09 * mix(step(0.5, fract(m.x / 0.5)), 0.5, smoothstep(0.15, 0.4, px));
          float hy = H - 1.3; vec2 w = vec2(q.x, m.y);
          if (H > 4.6) { c = mix(c, vec3(0.97), bx(w, vec2(0.0, hy), vec2(bw * 0.42 + 0.08, 0.5))); c = mix(c, glassC(vec2(fract(q.x) * 2.0 - 1.0, (m.y - hy) / 0.42), r), bx(w, vec2(0.0, hy), vec2(bw * 0.42, 0.42))); }
          if (mod(ci + sd, 3.0) < 1.0) { c = mix(c, vec3(0.95), bx(w, vec2(0.0, 1.75), vec2(2.0, 1.85))); c = mix(c, acc * (0.86 + 0.14 * step(0.5, fract(m.y / 0.4))), bx(w, vec2(0.0, 1.7), vec2(1.85, 1.75))); }
          c = mix(c, acc, 0.85 * bx(vec2(0.0, m.y), vec2(0.0, H - 0.35), vec2(1.0, 0.16)));
        } else if (k == 1) {                                                 // torre: colunas de sacada, janelas com persiana, laje marcada
          bool balc = n > 1.5 && mod(ci + sd, 3.0) > 0.5 && mod(ci + sd, 3.0) < 1.5, ground = m.y < fh;
          if (mod(sd, 3.0) < 1.0 && mod(ci + sd, 3.0) < 0.5) c = mix(c, acc, 0.85);
          if (ground && tr == 1) c = shopFront(c, q, bw, r, acc);
          else if (ground && tr != 3 && tr != 4) {                           // térreo: embasamento e portaria
            c = base * 0.8; c = mix(c, vec3(0.98), bx(q, vec2(0.0, 1.3), vec2(1.15, 1.1))); c = mix(c, glassC(vec2(q.x, (q.y - 1.3)), r), bx(q, vec2(0.0, 1.3), vec2(1.02, 1.0)));
            c = mix(c, vec3(0.98), bx(q, vec2(0.0, 1.3), vec2(0.04, 1.0)));
          } else if (balc) {                                                 // fundo da sacada: vão em sombra com porta de correr
            c = mix(c, c * 0.66, bx(q, vec2(0.0, fh * 0.5), vec2(bw * 0.43, fh * 0.5)));
            c = mix(c, vec3(0.97), bx(q, vec2(0.0, 1.15), vec2(1.12, 1.15))); c = mix(c, glassC(vec2(q.x, q.y - 1.1), r), bx(q, vec2(0.0, 1.12), vec2(1.02, 1.04)));
            c = mix(c, vec3(0.97), bx(q, vec2(0.0, 1.1), vec2(0.035, 1.05)));
            c = mix(c, acc * 1.05, smoothstep(0.12, 0.4, px) * bx(q, vec2(0.0, 0.5), vec2(bw * 0.43, 0.45)));   // de longe, o peitoril
          } else if (!blank) {
            c = window(c, q, vec2(0.0, 1.6), vec2(0.78, 0.6), r, false);
            if (hi && r > 0.45) c = mix(c, vec3(0.95, 0.93, 0.86) * (0.86 + 0.14 * step(0.5, fract(q.y / 0.14))), bx(q, vec2(0.0, 1.6 + 0.6 * (1.0 - r * 0.6)), vec2(0.74, 0.6 * r * 0.6)));   // persiana meio aberta
          }
          c = mix(c, min(base * 1.12, vec3(1.0)), bx(vec2(0.0, q.y), vec2(0.0), vec2(1.0, 0.09)));
        } else if (k != 4) {
          float door = floor(rb * n); bool shop = fl < 0.5 && (k == 2 || tr == 1);
          if (shop) c = shopFront(c, q, bw, r, acc);
          else if (k == 0 && fl < 0.5 && ci == door && !blank && tr != 3) {   // porta com batente, almofadas e maçaneta
            vec3 dc = rb < 0.3 ? vec3(0.56, 0.33, 0.18) : rb < 0.55 ? vec3(0.22, 0.45, 0.6) : rb < 0.8 ? vec3(0.72, 0.28, 0.2) : vec3(0.28, 0.5, 0.36);
            c = mix(c, vec3(0.98), bx(q, vec2(0.0, 1.05), vec2(0.6, 1.17))); c = mix(c, dc, bx(q, vec2(0.0, 1.05), vec2(0.49, 1.07)));
            if (hi) { c = mix(c, dc * 0.72, bx(vec2(abs(q.x), q.y), vec2(0.23, 0.55), vec2(0.15, 0.36))); c = mix(c, dc * 0.72, bx(vec2(abs(q.x), q.y), vec2(0.23, 1.5), vec2(0.15, 0.42)));
            c = mix(c, vec3(1.0, 0.82, 0.3), bx(q, vec2(0.38, 1.02), vec2(0.045, 0.045))); }
            c = mix(c, c * 0.72, bx(q, vec2(0.06, 2.22), vec2(0.8, 0.09))); c = mix(c, acc, bx(q, vec2(0.0, 2.34), vec2(0.82, 0.09)));   // marquise
          } else if (!blank) {
            c = window(c, q, vec2(0.0, 1.55), k == 0 ? vec2(0.62, 0.55) : vec2(min(bw * 0.36, 1.2), 0.68), r, k == 0 && rb > 0.55);
            if (k == 0 && rb <= 0.55 && rb > 0.25) c = mix(c, vec3(0.97), (1.0 - smoothstep(0.03, 0.12, px)) * bx(q, vec2(0.0, 1.55), vec2(0.6, 0.53)) * step(0.82, fract(q.x / 0.2)));   // grade branca
          }
          if (nf > 1.5) c = mix(c, min(base * 1.1, vec3(1.0)), bx(vec2(0.0, q.y), vec2(0.0), vec2(1.0, 0.07)) * step(0.5, fl + step(fh * 0.5, q.y)));
        }
        if (tr == 3 && m.y < fh && m.y < H) {                                 // portão de garagem
          c = mix(c, vec3(0.97), bx(q, vec2(0.0, 1.2), vec2(bw * 0.42 + 0.08, 1.28))); c = mix(c, vec3(0.78, 0.82, 0.85) * (0.84 + 0.16 * step(0.5, fract(q.y / 0.28))), bx(q, vec2(0.0, 1.2), vec2(bw * 0.42, 1.2)));
        }
        if (tr == 4 && m.y < fh && m.y < H) c = mix(vec3(0.22, 0.24, 0.3), base, 1.0 - bx(q, vec2(0.0, fh * 0.5), vec2(bw * 0.42, fh * 0.46)));   // pilotis
        if (m.y < 0.45 && !(k == 2 || tr == 1)) c = mix(c, base * 0.62, bx(vec2(0.0, m.y), vec2(0.0), vec2(1.0, 0.45)) * (k == 0 && fl < 0.5 && ci == floor(rb * n) && abs(q.x) < 0.6 && m.y > 0.0 ? 0.0 : 1.0));   // barrado
        c *= 1.0 - 0.16 * smoothstep(0.5, 0.0, H - m.y) * step(m.y, H);         // sombra do beiral
      }
      diffuseColor.rgb = c;
    }`), prev = m.onBeforeCompile;
  m.onBeforeCompile = s => { prev(s); s.vertexShader = s.vertexShader.replace('attribute float kind;', 'attribute float kind; attribute vec2 dim;'); };
  return m;
}

// dupla face sem verso preto: no verso a normal só inverte se não ficar apontando para baixo (face vista por trás continua iluminada)
export function upLit(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { prev && prev.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (!gl_FrontFacing && dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) < 0.0) normal = -normal;'); };
  return mat;
}

// aproxima da câmera só a profundidade (fração eps da distância) das faces deitadas: pista ganha do terreno e pintura ganha da
// pista sem polygonOffset, que puxava também as faces em pé (tampas e muros escondidos apareciam como riscos no asfalto)
export const pull = eps => `#include <project_vertex>
  if (normal.y > 0.3) { float zv = mvPosition.z * (1.0 - ${eps}); gl_Position.z = (projectionMatrix[2][2] * zv + projectionMatrix[3][2]) / -zv * gl_Position.w; }`;

export function roadMaterial(eps = '0.0015') {
  const m = inject(toon({ classe: 'pista', side: THREE.DoubleSide }),   // dupla face: talude/muro/aterro nunca ficam transparentes por trás
    `varying vec2 vFac; varying float vKind; varying float vW; ${HASH}`,
    `vFac = fac; vKind = kind; vW = width;`,
    `{
      int k = int(vKind + 0.5);
      // dupla face só no que fecha aterro (talude, piso do bico, face verde, tampa/cabeceira); o resto como sempre, sem verso
      // (muro e lateral coincidentes piscavam com o verso)
      if (!gl_FrontFacing && k != 24 && k != 25 && k != 26 && k != 27 && k != 28) discard;
      bool oneway = k >= 50 && k < 100;
      if (oneway) k -= 50;
      float x = vFac.x, a = vFac.y, wx = x * vW;
      // asfalto: tom azulado, manchas largas, remendos e a trilha mais clara dos pneus
      vec2 ap = vec2(wx, a);
      vec3 c = vec3(0.225, 0.235, 0.26) * (vFogDepth < lodN ? (0.93 + 0.14 * vnoise(ap * 0.22)) * (0.97 + 0.06 * h21(floor(ap * 3.0))) : 1.0);
      if (k <= 8 && vFogDepth < lodM) {
        vec2 pc = floor(ap / vec2(2.6, 7.0)); vec2 pf = fract(ap / vec2(2.6, 7.0));
        if (h21(pc + 7.0) > 0.965 && pf.x > 0.12 && pf.x < 0.88 && pf.y > 0.2 && pf.y < 0.7) c *= 0.84;
        c *= 1.0 + 0.05 * sin(wx * 3.59);
        if (k < 1 && vW > 8.0 && wx > vW - min(2.6, vW - 7.4)) c *= 1.14;      // acostamento
      }
      if (k >= 9 && k <= 14 && k != 13) c = vec3(0.62, 0.6, 0.56);          // calçadão/passeio
      if (k == 12 || k == 13) c = vec3(0.52, 0.44, 0.34);                   // trilha/terra
      if (k == 16) {                                                         // trilho: brita + 2 trilhos
        c = vec3(0.4, 0.37, 0.33) * (0.85 + 0.15 * h21(floor(vec2(wx, a) * 6.0)));
        if (fract(a / 0.6) < 0.3 && abs(x - 0.5) < 0.32) c = vec3(0.3, 0.24, 0.18);
        if (abs(abs(wx - vW * 0.5) - 0.72) < 0.05) c = vec3(0.55);
      }
      if (k == 20) {                                                         // calçada: placas de concreto + guia
        c = vec3(0.64, 0.62, 0.58) * (0.9 + 0.1 * h21(floor(vec2(wx, a) / 0.9)));
        if (fract(wx / 0.9) < 0.04 || fract(a / 0.9) < 0.04) c *= 0.82;
        if (x < 0.07) c = vec3(0.78, 0.77, 0.74);
      }
      if (k == 21) {                                                         // calçada contínua: placas em coordenadas do mundo
        c = vec3(0.64, 0.62, 0.58) * (0.9 + 0.1 * h21(floor(vFac / 0.9)));
        if (fract(vFac.x / 0.9) < 0.04 || fract(vFac.y / 0.9) < 0.04) c *= 0.82;
      }
      if (k == 29) {                                                         // piso de lote: concreto com juntas de 3 m e manchas
        c = vec3(0.57, 0.56, 0.53) * (0.92 + 0.1 * h21(floor(vFac / 3.0))) * (0.95 + 0.08 * vnoise(vFac * 0.35));
        if (fract(vFac.x / 3.0) < 0.018 || fract(vFac.y / 3.0) < 0.018) c *= 0.84;
      }
      if (k == 30) {                                                         // vaga: faixas brancas entre os carros e no fundo
        float lw = max(0.022, fwidth(a)), l1 = min(a, 1.0 - a), l2 = 1.0 - x, lf = max(0.021, fwidth(x));
        float t = max(1.0 - smoothstep(0.022, 0.022 + lw, l1), 1.0 - smoothstep(0.012, 0.012 + lf, l2));
        c = mix(c, vec3(0.88, 0.88, 0.85), t * min(1.0, 0.022 / fwidth(a) + 0.15) * 0.9);
      }
      if (k == 34) c = vec3(0.74, 0.44, 0.27) * (0.86 + 0.24 * vnoise(ap * 0.12)) * (0.96 + 0.08 * vnoise(ap * 1.3));   // terra laranja nivelada (terrenão da Cassiano Ricardo)
      if (k == 33) c = vec3(0.56, 0.545, 0.5) * (0.95 + 0.1 * vnoise(ap * 0.3));   // placa de concreto da Linha Verde
      if (k == 22 || k == 27) c = vec3(0.74, 0.73, 0.7);                   // 27: tampa/cabeceira de aterro (dupla face)
      if (k == 28 && fract((vFac.x + vFac.y) / 2.4) < 0.42) c = vec3(0.92, 0.92, 0.89);   // bico entre pistas: zebrado
      if (k == 26) c = vec3(0.2, 0.42, 0.28) * (0.88 + 0.12 * step(0.5, fract(vFac.x / 0.6)));   // face do viaduto pintada de verde, nervurada (Ricci)
      if (k == 24) c = vec3(0.2, 0.27, 0.09) * (0.9 + 0.1 * h21(floor(vec2(wx, a) * 0.5)));   // talude de grama
      if (k == 23) c = vec3(0.46, 0.5, 0.52);                               // gradil metálico de passarela                              // meio-fio / borda da calçada
      if (k == 11) {                                                         // ciclovia vermelha com bordas brancas
        c = vec3(0.55, 0.2, 0.17) * (0.92 + 0.08 * h21(floor(vec2(wx, a) * 3.0)));
        if (wx < 0.12 || wx > vW - 0.12) c = vec3(0.88);
      }
      if (k == 31) {                                                         // ciclovia cruzando a pista: vermelho no asfalto entre blocos brancos (Av. Guadalupe, R. dos Pedreiros)
        float e = min(wx, vW - wx);
        if (e > 0.5) c = vec3(0.62, 0.13, 0.12) * (0.94 + 0.08 * vnoise(ap * 1.5));
        else if (e < 0.42 && fract(a) < 0.5) c = vec3(0.92, 0.92, 0.89);
      }
      if (k == 35 || k == 36) {                                                         // ciclofaixa só de linhas no asfalto: branca e vermelha do lado dos carros, tracejado laranja no meio (R. Manoel Borba Gato)
        float e = k == 35 ? vW - wx : wx;                                    // 36: carros do outro lado, linha de fora amarela
        if (e < 0.14) c = k == 35 ? vec3(0.9, 0.9, 0.87) : vec3(0.86, 0.6, 0.2); else if (e < 0.34) c = vec3(0.7, 0.16, 0.15);
        else if (abs(wx - vW * 0.5) < 0.06 && fract(a / 5.0) < 0.36) c = vec3(0.86, 0.6, 0.2);
      }
      if (k == 32) {                                                         // ciclovia na calçada: concreto entre dois filetes vermelhos (R. Ana Maria Nardo Silva, R. João Miacci)
        c = vec3(0.6, 0.58, 0.54) * (0.92 + 0.08 * h21(floor(vec2(wx, a) / 1.25)));
        if (fract(a / 1.25) < 0.025) c *= 0.84;
        if (min(wx, vW - wx) < 0.2) c = vec3(0.62, 0.2, 0.17);
      }
      diffuseColor.rgb = c;
    }`);
  // atributo extra só no shader de ruas
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { prev(s); s.vertexShader = s.vertexShader.replace('attribute float kind;', 'attribute float kind; attribute float width;').replace('#include <project_vertex>', pull(eps)); };
  if (eps !== '0.0015') { const key = m.customProgramCacheKey; m.customProgramCacheKey = () => key() + eps; }
  return upLit(m);
}
