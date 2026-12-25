// Calçadão da Rua Sete de Setembro: Mercado Municipal, piso de losangos, luminárias, arcos, bancos e lixeiras.
// Medidas do Street View (maio e agosto de 2025) e do satélite de 2026. s = metros da R. Siqueira Campos para o sul, d = distância do eixo (oeste +, leste -).
// As lojas ficam em tools/vias/ss.py. Do Mercado, as faces norte e leste repetem os arcos das outras duas, que são as que as fotos mostram inteiras.
import * as THREE from './three.js';
import { toon } from './materials.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';

const { rua, local } = via([[-641.7, -2167.0], [-623.8, -2075.6], [-556.4, -1770.1]]);
const ri = i => { const v = Math.sin(i * 127.1) * 43758.55; return v - Math.floor(v); };
const SA = 0xe6a27c, SE = 0xd48e68, CRE = 0xf0ede6, PR = 0x232528, MET = 0x9a9ea0, BG = 0xb8a88c, VD = 0x2f6a44;
export const textura = (W, H, fn) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; fn(cv.getContext('2d')); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------------------------------------------------------------- piso: fita de fachada a fachada que acompanha o terreno
export const area = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };
const PISO = {
  bloquete: () => textura(640, 768, g => {                                                       // quadra do Mercado: blocos cinza com faixas mais escuras
    for (let y = 0; y < 48; y++) for (let x = -1; x < 21; x++) { const e = y % 2 ? 16 : 0, c = 128 + ri(x + y * 31) * 26 | 0, f = (y > 21 && y < 26) || Math.abs(x * 32 + e - 110) < 34 || Math.abs(x * 32 + e - 520) < 34 ? 32 : 0; g.fillStyle = `rgb(${c - f},${c - 3 - f},${c - 8 - f})`; g.fillRect(x * 32 + e, y * 16, 31, 15); g.fillStyle = 'rgba(60,58,54,.5)'; g.fillRect(x * 32 + e, y * 16 + 15, 32, 1); g.fillRect(x * 32 + e + 31, y * 16, 1, 16); } }),
  losango: () => textura(640, 768, g => {                                                       // demais: losangos amarelos no eixo, triângulos vinho, faixas grafite em X
    const a = 104, b = 536, m = 320, H = 768, f = 36; g.fillStyle = '#c0a062'; g.fillRect(0, 0, 640, H);
    area(g, '#8e5350', [a, 0], [a, H], [m, H / 2]); area(g, '#8e5350', [b, 0], [b, H], [m, H / 2]); area(g, '#cbb276', [a, 0], [b, 0], [m, H / 2]); area(g, '#cbb276', [a, H], [b, H], [m, H / 2]);
    for (const [p, q] of [[a, b], [b, a]]) area(g, '#5f5c58', [p - f * Math.sign(q - p) * 0, 0], [p + f * Math.sign(q - p), 0], [q, H], [q - f * Math.sign(q - p), H]);
    for (const x of [a, b]) { g.fillStyle = '#6a6660'; g.fillRect(x - 5, 0, 10, H); }
    for (let y = 0; y < H; y += 12) for (let x = 0; x < 640; x += 12) { g.fillStyle = `rgba(${ri(x + y * 7) > 0.5 ? '255,245,220' : '40,30,20'},${ri(x * 3 + y) * 0.09})`; g.fillRect(x, y, 12, 12); }
    g.fillStyle = 'rgba(50,40,30,.2)'; for (let y = 0; y < H; y += 12) g.fillRect(0, y, 640, 1.4); for (let x = 0; x < 640; x += 12) g.fillRect(x, 0, 1.4, H); }),
};
export function fita(rua, S, w, s0, s1, d0, d1, t, alt = 0.3) {
  const n = Math.ceil((s1 - s0) / 1.5), D = 4, p = [], uv = [], ix = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= D; j++) { const s = s0 + (s1 - s0) * i / n, d = d0 + (d1 - d0) * j / D, q = rua(s, d); p.push(q.x, w.height(q.x, q.z) + alt, q.z); uv.push(j / D, s / 12); }
  for (let i = 0; i < n; i++) for (let j = 0; j < D; j++) { const a = i * (D + 1) + j, b = a + D + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  t.wrapT = THREE.RepeatWrapping; const m = new THREE.Mesh(g, toon({ map: t })); if (g.attributes.normal.getY(0) < 0) { g.setIndex(ix.reverse()); g.computeVertexNormals(); } m.receiveShadow = true; S.add(m);
}
function piso(P, S, w) { fita(rua, S, w, -1, 84.4, -4.2, 6.1, PISO.bloquete()); for (const [a, b] of [[94.6, 271], [284.6, 405.6]]) fita(rua, S, w, a, b, -4.7, 5.8, PISO.losango()); }

// ---------------------------------------------------------------- Mercado Municipal
const MOD = 3.077;
function mercado(P, S, w) {
  const k = local(P, S, w, 42, -4.2), H = 6.4, A = [];                                             // A = painéis de arco cego, um desenho em quatro variações de reboco caído
  const painel = v => textura(277, 432, g => {
    g.fillStyle = '#f0ede6'; g.fillRect(0, 0, 277, 432); g.fillStyle = 'rgba(120,112,100,.55)'; g.beginPath(); g.arc(138, 128, 96, Math.PI, 0); g.lineTo(234, 330); g.lineTo(42, 330); g.fill(); g.fillStyle = '#ebe7de'; g.beginPath(); g.arc(141, 132, 92, Math.PI, 0); g.lineTo(233, 330); g.lineTo(49, 330); g.fill();
    for (let i = 0; i < 5 + v * 2; i++) { const x = 60 + ri(i * 3 + v * 11) * 150, y = 60 + ri(i * 5 + v * 7) * 250, r = 5 + ri(i + v * 13) * 16; g.fillStyle = `rgba(150,146,136,${0.5 + ri(i) * 0.4})`; g.beginPath(); g.ellipse(x, y, r, r * (0.5 + ri(i * 9)), ri(i) * 3, 0, 7); g.fill(); g.fillRect(x - 1.5, y, 3, 12 + ri(i * 17 + v) * 44); }
    g.fillStyle = 'rgba(150,120,95,.25)'; for (let i = 0; i < 18; i++) g.fillRect(ri(i + v) * 277, 0, 2 + ri(i * 5) * 4, 20 + ri(i * 3 + v) * 50); });
  const face = (f, W, n, portoes, frontao) => {
    const m = W / n, x = i => -W / 2 + (i + 0.5) * m;
    f.b(0, -0.6, 0.1, W, 1.65, 0.24, SA); f.b(0, 1.05, 0.12, W, 0.1, 0.3, SE); f.b(0, 5.95, 0.14, W + 0.3, 0.22, 0.4, SA); f.b(0, 6.17, 0.22, W + 0.5, 0.2, 0.56, SE); f.b(0, 6.37, 0.14, W + 0.3, 0.3, 0.4, SA);
    for (let i = 0; i <= n; i++) { const a = -W / 2 + i * m; f.b(a, 1.05, 0.14, 0.62, 4.9, 0.28, SA); f.b(a, 4.3, 0.2, 0.86, 0.14, 0.42, SE); f.b(a, 4.44, 0.2, 0.78, 0.16, 0.38, SA); f.b(a, 4.6, 0.2, 0.92, 0.12, 0.46, SE); }
    for (let i = 0; i < n; i++) {
      if (!portoes.includes(i)) { f.b(x(i), 1.98, 0.13, m - 0.75, 0.14, 0.26, SA); f.b(x(i), 1.88, 0.1, m - 0.95, 0.1, 0.2, SE); A.push([f, x(i), i]); continue; }
      const a = x(i), L = 2.4, R = L / 2, y0 = 3.5;                                                 // portão de ferro em arco, moldura salmão e corredor escuro
      f.poli([[a - R, -0.3], [a + R, -0.3], ...Array.from({ length: 13 }, (_, j) => [a + R * Math.cos(j * Math.PI / 12), y0 + R * Math.sin(j * Math.PI / 12)])], 0.26, 0x4a4238); f.b(a, 0, 0.28, L * 0.6, 2.7, 0.03, 0x7a6a50); f.b(a, 0, 0.5, L, 0.06, 0.7, 0xb89a5a);
      for (let j = 0; j < 14; j++) { const g = (j + 0.5) / 14 * Math.PI; f.b(a + (R + 0.14) * Math.cos(g), y0 + (R + 0.14) * Math.sin(g) - 0.16, 0.24, 0.36, 0.34, 0.4, SA); } for (const e of [-1, 1]) { f.b(a + e * (R + 0.14), 0, 0.24, 0.3, y0, 0.4, SA); f.b(a + e * (R + 0.14), y0 - 0.1, 0.26, 0.42, 0.16, 0.48, SE); }
      for (let j = 0; j <= 12; j++) { const u = -R + 0.08 + (L - 0.16) * j / 12; f.b(a + u, 0.05, 0.34, 0.045, y0 + Math.sqrt(Math.max(0, R * R - u * u)) - 0.05, 0.045, PR); } for (const y of [0.12, 1.2, 2.5, y0]) f.b(a, y, 0.35, L, 0.07, 0.06, PR);
    }
    if (frontao) { f.poli([[-3.4, 6.5], [3.4, 6.5], ...Array.from({ length: 15 }, (_, j) => { const t = j / 14 * 2 - 1; return [-3.4 * t, 7 + 1.3 * Math.sqrt(1 - t * t * 0.94) + (Math.abs(t) > 0.75 ? -0.25 : 0)]; })], 0.24, CRE);
      for (let j = 0; j < 16; j++) { const t = (j + 0.5) / 8 - 1; f.b(3.4 * t, 6.86 + 1.3 * Math.sqrt(1 - t * t * 0.94) + (Math.abs(t) > 0.75 ? -0.25 : 0), 0.28, 0.46, 0.2, 0.44, SA); } for (const e of [-1, 1]) { f.b(e * 3.5, 6.4, 0.24, 0.5, 1.5, 0.44, SA); f.b(e * 3.5, 7.9, 0.24, 0.66, 0.14, 0.54, SE); } }
  };
  face(k.f(42, -4.2), 80, 26, [2, 9, 16, 23]); face(k.f(42, -42.6, [-rua(42).v[0], -rua(42).v[1]]), 80, 26, [2, 9, 16, 23]);
  face(k.f(82, -23.4, 'S'), 38.4, 12, [9], 1); face(k.f(2, -23.4, 'N'), 38.4, 12, [2], 1);
  const g = new THREE.PlaneGeometry(1, 1), o = new THREE.Object3D();
  for (let v = 0; v < 4; v++) { const q = A.filter((_, i) => (i * 7 >> 1) % 4 === v), m = new THREE.InstancedMesh(g, toon({ map: painel(v) }), q.length); q.forEach(([f, a], i) => { o.position.set(...f.at(a, 3.55, 0.08)); o.rotation.y = f.ry; o.scale.set(MOD - 0.55, 4.8, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.receiveShadow = true; m.computeBoundingSphere(); S.add(m); }
  // telhado de zinco: abas baixas em volta, nave comprida mais alta no meio, com a parede de respiro
  const Z = [0xb8b9b6, 0xa9aba9, 0xc2c2be]; for (let i = 0; i < 39; i++) { const s = 3.5 + i * 2 + 0.5, c = Z[i % 3]; k.viga([s, -5, H + 0.2], [s, -15, H + 1.5], 0.08, c, 2.02); k.viga([s, -41.8, H + 0.2], [s, -31.6, H + 1.5], 0.08, c, 2.02); if (i > 3 && i < 35) { k.viga([s, -14, H + 2.5], [s, -23.3, H + 4.2], 0.08, c, 2.02); k.viga([s, -32.6, H + 2.5], [s, -23.3, H + 4.2], 0.08, c, 2.02); } }
  k.b(42, -23.3, H, 62, 2.6, 17.6, 0xd8d2c4); for (const s of [11.2, 72.8]) for (let i = 0; i < 6; i++) k.b(s, -23.3, H + 2.6 + i * 0.28, 0.2, 0.28, 17.4 * (1 - i / 6), 0xd8d2c4); k.b(42, -23.3, H + 4.16, 62, 0.14, 0.7, MET);
  for (let i = 0; i < 20; i++) for (const d of [-14.45, -32.15]) k.b(13 + i * 3, d, H + 1.75, 2.2, 0.6, 0.1, 0x5a6268);
}

// ---------------------------------------------------------------- mobiliário
function luminaria(k, s, d) {                                                                    // poste fino com chapa bege dobrada; a chapa pende para o eixo
  const e = Math.sign(d) || 1; k.bc(s, d, 0.1, 0.16, 5.3, 0.16, MET); const y = k.alto(s, d); k.viga([s, d, y + 5.2], [s, d - e * 0.9, y + 5.9], 0.09, MET, 0.09);
  k.viga([s, d + e * 0.5, y + 5.5], [s, d - e * 0.55, y + 6.1], 0.07, BG, 1.5); k.viga([s, d - e * 0.55, y + 6.1], [s, d - e * 1.6, y + 6.2], 0.07, BG, 1.5); k.b(s, d - e * 0.25, y + 5.45, 0.62, 0.16, 0.4, 0xd8d4c8);
}
function arco(k, s) { const y = k.alto(s, 0.5), D0 = -3, D1 = 4, N = 12, p = i => { const t = i / N, d = D0 + (D1 - D0) * t; return [s, d, y + 5 + 1.7 * Math.sin(t * Math.PI)]; }; for (let i = 0; i < N; i++) k.viga(p(i), p(i + 1), 0.13, MET, 0.13); for (const d of [D0, D1]) { k.bc(s, d, 0, 0.18, 5.1, 0.18, MET); k.bc(s, d, 0.1, 0.4, 0.25, 0.4, 0x7a7e80); k.viga([s, d, y + 5], [s, d + (d > 0 ? 0.9 : -0.9), y + 5.2], 0.09, MET, 0.09); } }
function banco(k, s, d) { for (const e of [-0.75, 0.75]) { k.bc(s + e, d, 0.18, 0.16, 0.44, 0.52, 0xc4c2b8); k.bc(s + e, d - 0.24, 0.18, 0.16, 0.95, 0.12, 0xc4c2b8); } for (let i = 0; i < 3; i++) k.bc(s, d - 0.14 + i * 0.17, 0.62, 1.9, 0.06, 0.14, 0x8a9a88); for (let i = 0; i < 2; i++) k.bc(s, d - 0.2, 0.82 + i * 0.18, 1.9, 0.13, 0.05, 0x8a9a88); k.bloco(s, d, 1.9, 0.5); }
function lixeira(k, s, d) { const y = k.alto(s, d); k.c(s, d, y + 0.35, 0.27, 0.78, VD); k.c(s, d, y + 0.62, 0.28, 0.2, 0xe0b830); k.c(s, d, y + 1.1, 0.3, 0.06, 0x24543a); k.c(s, d, y + 0.15, 0.05, 0.3, MET); }
function concreto(k, s, d) { const y = k.alto(s, d); k.c(s, d, y, 0.17, 9.4, 0xa8a49a); for (const h of [8.2, 9]) k.b(s, d, y + h, 0.12, 0.12, 2, 0x6a5a48); k.c(s + 0.3, d, y + 6.6, 0.3, 0.9, 0x9a9ea0); for (const e of [-0.8, 0, 0.8]) k.c(s, d + e, y + 9.12, 0.05, 0.2, 0x7a4a38); }
function mobilia(P, S, w) {
  const k = local(P, S, w, 200, 0); k.alto = (s, d) => { const q = rua(s, d); return w.height(q.x, q.z) + 0.15 - k.y0; };
  for (const [s, d] of [[13, -3.4], [78, -3.4], [255, -2.3], [290.6, -2.3], [325.6, -2.1], [339.7, -2.3], [398.6, -2.4], [366, 3.4], [319.3, 3.3]]) luminaria(k, s, d);
  for (const s of [98, 175, 372]) arco(k, s); for (const [s, d] of [[104, -0.6], [142, -1], [179, 0], [363.5, 0.4], [381, 0]]) banco(k, s, d);
  for (const [s, d] of [[187.6, -2.6], [225, -2.6], [256.4, -2.5], [290, -2.6], [315.6, -2.5], [331.2, -2.5], [340.3, -2.6], [397.8, -2.6], [318.6, 3.5]]) lixeira(k, s, d);
  for (const [s, d] of [[271, -5.4], [94.4, -5.6], [0.4, 7]]) concreto(k, s, d);
  for (const [s, d] of [[127.6, -3.9], [269.4, -4]]) { k.bc(s, d, 0.1, 0.7, 1.5, 0.5, 0xa8aaa8); k.bc(s, d, 1.6, 0.76, 0.06, 0.56, 0x8a8c8a); k.bloco(s, d, 0.7, 0.5); }
  for (let s = 8; s < 405; s += 13.7) if ((s < 84 || s > 95) && (s < 271 || s > 285)) { k.bc(s, 0.7, 0.17, 1.5, 0.035, 0.42, 0x2f3032); for (let i = 0; i < 7; i++) k.bc(s - 0.6 + i * 0.2, 0.7, 0.2, 0.05, 0.02, 0.36, 0x5a5c5e); }      // grelhas de drenagem
  for (const [s, d] of [[116, -2.9], [133, -3], [148, 3], [196, -3], [218, 3.4], [238, -3], [254, 3.2], [296, -3], [320, 3.2], [348, -3], [361, -3], [389, -2.8]]) k.bc(s, d, 0.17, 0.95, 0.03, 0.75, 0x5a544c);      // tampas
}

export function addSete(scene, world) {
  for (const [fn, s, d, L] of [[piso, 200, 0, 900], [mercado, 42, -23, 700], [mobilia, 200, 0, 600]]) { const P = parts(), S = new THREE.Group(), q = rua(s, d); fn(P, S, world); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L)); }
}
