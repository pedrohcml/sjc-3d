// Superfícies realistas do personagem e dos veículos: rugosidade, metal e grão (couro, tecido, plástico, borracha…) por vértice, com reflexo do ambiente.
import * as THREE from './three.js';
import { NOISE, TOONS } from './materials.js';

/** [rugosidade, metal, grão] de cada superfície. */
export const SUP = {
  liso: [0.32, 0, 0], brilho: [0.12, 0, 0], cromo: [0.07, 1, 0], metal: [0.3, 1, 0], escovado: [0.34, 1, 4], espelho: [0.015, 1, 0], couro: [0.5, 0, 1], tecido: [0.92, 0, 2], plast: [0.62, 0, 3], carbono: [0.22, 0, 5], pele: [0.55, 0, 6], cabelo: [0.42, 0, 7],
  camurca: [0.95, 0, 8], borracha: [0.86, 0, 9], carpete: [1, 0, 10], perfurado: [0.52, 0, 11], jeans: [0.95, 0, 12], tinta: [0.3, 0, 0], fundido: [0.55, 0.85, 3],
};
const cz = new THREE.Color();
/** Palpite pela cor: espelho azulado, cinza neutro claro = metal, escuro = plástico, o resto = pintura fosca. */
export const palpite = (cor, pint) => { if (cor === 0xb9d3e2 || cor === 0xa9c3d2) return SUP.espelho; cz.set(cor).convertLinearToSRGB(); const M = Math.max(cz.r, cz.g, cz.b), s = M ? (M - Math.min(cz.r, cz.g, cz.b)) / M : 0; return s < 0.09 && M > 0.5 && M < 0.9 ? (M > 0.8 ? SUP.cromo : SUP.metal) : pint ? SUP.tinta : M < 0.36 ? SUP.plast : SUP.liso; };

// alturas que se repetem: R couro (células), G trama, B grão fino, A fios
const N = 512, GRAO = (() => {
  const D = new Uint8Array(N * N * 4), r = (x, y, s = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); }, m = (a, n) => ((a % n) + n) % n;
  const ruido = (x, y, n, s) => { const u = x * n, v = y * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b), q = (p, w) => r(m(p, n), m(w, n), s); return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, C = 26, p = u * C, q = v * C, i = Math.floor(p), j = Math.floor(q); let a = 9, b = 9; for (let k = -1; k < 2; k++) for (let l = -1; l < 2; l++) { const X = i + k, Y = j + l, d = Math.hypot(X + 0.15 + 0.7 * r(m(X, C), m(Y, C)) - p, Y + 0.15 + 0.7 * r(m(X, C), m(Y, C), 3) - q); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    const T = 32, tx = u * T, ty = v * T, cima = (Math.floor(tx) + Math.floor(ty)) % 2, fx = Math.sin((tx % 1) * Math.PI), fy = Math.sin((ty % 1) * Math.PI), o = (y * N + x) * 4;
    D[o] = 255 * Math.min(1, (b - a) * 2.6) ** 0.7; D[o + 1] = 255 * (cima ? fx * (0.45 + 0.55 * fy) : fy * (0.45 + 0.55 * fx)); D[o + 2] = 255 * (0.6 * ruido(u, v, 96, 1) + 0.4 * ruido(u, v, 200, 2)); D[o + 3] = 255 * (0.6 * ruido(u + 0.012 * Math.sin(v * 12.566), v * 0.03, 96, 5) + 0.4 * ruido(u, v * 0.06, 230, 6));
  }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
})();

const TODOS = new Set(), AMB = { fora: null, garagem: null, atual: null };
const PARTES = `uniform sampler2D grao; varying vec3 vSup, vPl, vNl;
vec2 uvG() { vec3 a = abs(vNl); return a.x > a.y && a.x > a.z ? vPl.zy : a.y > a.z ? vPl.xz : vPl.xy; }
vec4 fichaG(float k) {                                               // canal, repetições por metro, relevo em metros
  return k < 1.5 ? vec4(0.0, 17.0, 0.00022, 0.0) : k < 2.5 ? vec4(1.0, 26.0, 0.0003, 0.0) : k < 3.5 ? vec4(2.0, 12.0, 0.0003, 0.0) : k < 4.5 ? vec4(3.0, 5.0, 0.00008, 0.0) : k < 5.5 ? vec4(2.0, 9.0, 0.0, 0.0) : k < 6.5 ? vec4(2.0, 14.0, 0.00012, 0.0) : k < 7.5 ? vec4(3.0, 3.2, 0.0016, 0.0) : k < 8.5 ? vec4(2.0, 26.0, 0.0002, 0.0) : k < 9.5 ? vec4(2.0, 9.0, 0.0003, 0.0) : k < 10.5 ? vec4(2.0, 9.0, 0.0018, 0.0) : k < 11.5 ? vec4(0.0, 17.0, 0.00016, 0.0) : vec4(1.0, 24.0, 0.00035, 0.0); }
float altG(vec2 p, float c) { vec4 t = texture2D(grao, p); return c < 0.5 ? t.r : c < 1.5 ? t.g : c < 2.5 ? t.b : t.a; }
`;
/** Material físico. `sup` fixo vale para a malha toda; sem ele, vem do atributo `sup` de cada vértice. `dentro` = força da luz própria de cabine; `nome` separa os programas quando `extra` traz números próprios; `vidro` = só reflexo e um tom de leve. */
export function fisico({ sup, dentro, vidro, verniz, extra, nome = '', ...o } = {}) {
  const m = verniz ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.035, ...o }) : new THREE.MeshStandardMaterial(o); m.envMap = AMB.atual;
  m.userData.dentro = !!dentro; if (vidro) { m.transparent = true; m.depthWrite = false; m.premultipliedAlpha = true; }
  const u = { value: new THREE.Vector3(...(sup || [0.5, 0, 0])) };
  m.onBeforeCompile = s => {
    s.uniforms.grao = { value: GRAO }; if (sup) s.uniforms.supU = u;
    s.vertexShader = `${sup ? 'uniform vec3 supU;' : 'attribute vec3 sup;'} varying vec3 vSup, vPl, vNl;\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvSup = ${sup ? 'supU' : 'sup'}; vPl = position; vNl = normal;`);
    let f = PARTES + s.fragmentShader;
    f = f.replace('#include <color_fragment>', `#include <color_fragment>
float kG = floor(vSup.z + 0.5), relG = 0.0; vec4 fG = fichaG(kG); vec2 pG = uvG() * fG.y;
if (kG > 6.5 && kG < 7.5) pG = vec2(atan(vPl.x, vPl.z - 0.01) * 0.09, vPl.y) * fG.y;
if (kG > 0.5) { relG = altG(pG, fG.x); float s = kG > 6.5 && kG < 7.5 ? 0.75 : kG > 9.5 && kG < 10.5 ? 0.6 : kG > 1.5 && kG < 2.5 ? 0.3 : kG > 11.5 ? 0.45 : kG > 7.5 && kG < 8.5 ? 0.35 : 0.2; diffuseColor.rgb *= 1.0 - s + s * 1.6 * relG; }
if (kG > 4.5 && kG < 5.5) { vec2 q = uvG() * 250.0; float t = mod(floor(q.x) + floor(q.y), 4.0) < 2.0 ? 1.0 : 0.0; diffuseColor.rgb = mix(vec3(0.02), vec3(0.012 + 0.05 * t), 1.0 - smoothstep(0.3, 1.2, max(fwidth(q.x), fwidth(q.y)))); }
if (kG > 10.5 && kG < 11.5) { vec2 q = fract(uvG() * 140.0) - 0.5; float w = fwidth(length(q)); diffuseColor.rgb *= mix(1.0, 0.25, (1.0 - smoothstep(0.17 - w, 0.17 + w, length(q))) * (1.0 - smoothstep(0.25, 0.8, w))); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSup.x + (kG > 0.5 ? (0.5 - relG) * 0.18 : 0.0), 0.02, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSup.y;')
      .replace('#include <normal_fragment_maps>', `if (fG.z > 0.0 && kG > 0.5) { vec2 dx = dFdx(pG), dy = dFdy(pG); vec2 dH = vec2(altG(pG + dx, fG.x) - relG, altG(pG + dy, fG.x) - relG) * fG.z;
  vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), R1 = cross(sY, normal), R2 = cross(normal, sX); float det = dot(sX, R1) * faceDirection; if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2)); }`)
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', ''))        // a luz difusa do céu já vem da HemisphereLight
      .replace('#include <aomap_fragment>', dentro ? 'reflectedLight.directDiffuse *= 0.42; reflectedLight.directSpecular *= 0.3; reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(dot(reflectedLight.indirectSpecular, vec3(0.333))), 0.75) * mix(0.4, 1.3, metalnessFactor); reflectedLight.indirectDiffuse = material.diffuseColor * ' + dentro.toFixed(2) + ' * vec3(1.07, 1.0, 0.9) * (0.62 + 0.45 * smoothstep(-0.7, 0.8, vNl.y));'
        : 'float baixoG = mix(0.5, 1.0, smoothstep(-1.0, 0.2, vNl.y)); reflectedLight.indirectDiffuse *= baixoG; if (kG > 5.5 && kG < 6.5) reflectedLight.indirectDiffuse += material.diffuseColor * vec3(0.1, 0.03, 0.015);');
    if (vidro) f = f.replace('#include <opaque_fragment>', 'outgoingLight = totalDiffuse * opacity + totalSpecular; diffuseColor.a = clamp(opacity + 0.6 * dot(totalSpecular, vec3(0.333)), 0.0, 0.92);\n#include <opaque_fragment>').replace('#include <premultiplied_alpha_fragment>', '');
    s.fragmentShader = f; extra?.(s);
  };
  const chave = 'fisico' + [!!sup, dentro || 0, !!vidro, extra || '', nome].join(); m.customProgramCacheKey = () => chave; return registra(m);
}
export const registra = m => { TODOS.add(m); TOONS.add(m); m.envMap = AMB.atual; m.addEventListener('dispose', () => { TODOS.delete(m); TOONS.delete(m); }); return m; };

/** Gera os dois ambientes refletidos (rua e garagem). */
export function criaAmbientes(renderer) {
  const p = new THREE.PMREMGenerator(renderer), faz = c => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 d; ${NOISE}\nfloat fb(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.3) * 0.28 + vnoise(p * 5.1) * 0.17; }\nvoid main() { vec3 v = normalize(d), c; ${c} gl_FragColor = vec4(c, 1.0); }` }))); return p.fromScene(s, 0, 0.1, 100).texture; };
  AMB.fora = faz(`float a = atan(v.x, v.z) * 6.0, linha = 0.05 + 0.11 * vnoise(vec2(floor(a * 2.2) * 1.7, 3.0)) * step(0.45, vnoise(vec2(a * 0.6, 9.0))) + 0.05 * vnoise(vec2(a * 5.0, 1.0));
    vec2 q = v.xz / (max(v.y, 0.0) + 0.16); c = mix(vec3(0.95, 1.05, 1.15), vec3(0.16, 0.36, 0.78), pow(clamp(v.y, 0.0, 1.0), 0.55)); c = mix(c, vec3(1.75), smoothstep(0.5, 0.72, fb(q * 1.4)) * smoothstep(0.02, 0.25, v.y));
    c = mix(mix(vec3(0.1, 0.13, 0.07), vec3(0.42, 0.4, 0.37), vnoise(vec2(a * 1.3, 5.0))), c, smoothstep(linha - 0.012, linha + 0.012, v.y)); c = mix(vec3(0.2, 0.2, 0.21) * (0.75 + 0.5 * smoothstep(-0.5, 0.0, v.y)), c, smoothstep(-0.015, 0.01, v.y));`);
  AMB.garagem = faz(`vec3 p = v * min(min(8.0 / max(abs(v.x), 1e-3), 14.0 / max(abs(v.z), 1e-3)), v.y > 0.0 ? 2.6 / max(v.y, 1e-3) : 1.0 / max(-v.y, 1e-3)); c = vec3(0.16, 0.17, 0.19);
    if (p.y > 2.55) { c = vec3(0.07); vec2 g = vec2(abs(fract(p.x / 2.6) - 0.5) * 2.6, abs(fract(p.z / 4.0) - 0.5) * 4.0); c += vec3(5.5, 5.7, 6.0) * step(1.18, g.x) * step(g.y, 1.7); } else if (p.y < -0.95) c = vec3(0.24, 0.25, 0.27); else c *= p.y > 0.2 ? 0.7 : 1.5;`);
  usaAmbiente(false);
}
export function usaAmbiente(naGaragem) { const t = naGaragem ? AMB.garagem : AMB.fora; if (t === AMB.atual) return; AMB.atual = t; for (const m of TODOS) m.envMap = t; }

/** Caixa de quinas arredondadas: é a quina que pega o brilho e tira a cara de bloco. */
export function bloco(w, h, d, ...seg) {
  const k = Math.min(w, h, d); if (seg.length || k < 0.007) return new THREE.BoxGeometry(w, h, d, ...seg); const r = Math.min(k * 0.28, 0.014), g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position.array, n = g.attributes.normal.array, H = [w / 2, h / 2, d / 2];
  for (let i = 0; i < p.length; i += 3) { const v = [0, 1, 2].map(a => { const q = Math.abs(p[i + a]) > H[a] - 1e-5 ? 1 : 0; return [Math.sign(p[i + a]) * (q ? H[a] : H[a] - r), q]; }), e = v.map(([x], a) => Math.sign(x) * (H[a] - r)); if (v[0][1] + v[1][1] + v[2][1] > 1) { const D = v.map(([x], a) => v[a][1] ? Math.sign(x) : 0), l = Math.hypot(...D); D.forEach((q, a) => { p[i + a] = (v[a][1] ? e[a] + q / l * r : v[a][0]); n[i + a] = q / l; }); } else v.forEach(([x], a) => { p[i + a] = x; }); }
  return g;
}
/** Placa de cantos redondos (largura, altura, espessura, raio) com a beira boleada. */
export function placa(w, h, d, r = 0.02) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4); const b = Math.min(d * 0.42, r * 0.7, 0.012), C = [], K = 5; for (let q = 0; q < 4; q++) for (let i = 0; i <= K; i++) { const a = (q + i / K) * Math.PI / 2; C.push([(q === 0 || q === 3 ? 1 : -1) * (w / 2 - r), (q < 2 ? 1 : -1) * (h / 2 - r), Math.cos(a), Math.sin(a)]); }
  const A = [[0, -d / 2, 0, -1, 1], [b, -d / 2, 0, -1], [b * 0.3, -d / 2 + b * 0.3, 0.707, -0.707], [0, -d / 2 + b, 1, 0], [0, d / 2 - b, 1, 0], [b * 0.3, d / 2 - b * 0.3, 0.707, 0.707], [b, d / 2, 0, 1], [0, d / 2, 0, 1, 1]], p = [], n = [], I = [], m = C.length;
  for (const [i, z, no, nz, centro] of A) for (const [x, y, c, s] of C) { p.push(centro ? 0 : x + c * (r - i), centro ? 0 : y + s * (r - i), z); n.push(c * no, s * no, nz); }
  for (let j = 0; j < A.length - 1; j++) for (let i = 0; i < m; i++) { const a = j * m + i, q = j * m + (i + 1) % m; I.push(a, q, a + m, q, q + m, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(I); return g;
}
