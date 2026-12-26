// Marcos da Av. Cassiano Ricardo feitos à mão: Sunset Park (torii), posto Ipiranga, Vinac, Aquarius Center, Golden Grill, Time Center, praça do Aquarius, The View, Spani, Planck, EDP e canteiros.
// Medidas do satélite de 2026 e do Street View (2024 e 2025). Tudo em coordenadas da rua: s = metros do Colinas para a Dutra, d = distância do eixo (oeste +, leste -).
// A massa dos prédios vem dos chunks (LOTES e MASSA em tools/vias/cr.py); aqui entram fachadas, coberturas e o que fica nos pátios.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { toon } from './materials.js';
import { kit, carro, folha, poste } from './andromeda.js';

const EIXO = [[-3035.9,1351.7],[-3033.1,1366.4],[-3031.4,1406.2],[-3037.4,1445.7],[-3044.2,1485.1],[-3050.6,1524.6],[-3051.4,1564.6],[-3049.2,1604.5],[-3049.9,1644.3],[-3055.3,1684.0],[-3065.3,1722.2],[-3080.6,1759.2],[-3089.1,1798.2],[-3095.8,1837.6],[-3102.6,1877.1],[-3109.3,1916.5],[-3115.8,1956.0],[-3118.1,1995.8],[-3114.8,2035.7],[-3121.9,2075.0],[-3130.0,2114.1],[-3144.9,2151.0],[-3157.2,2189.0],[-3165.8,2228.0],[-3172.8,2267.4],[-3179.6,2306.8],[-3186.5,2346.2],[-3193.3,2385.6],[-3200.1,2425.0],[-3207.0,2464.5],[-3213.8,2503.9],[-3220.7,2543.3],[-3226.5,2582.8],[-3231.8,2622.5],[-3238.7,2661.9],[-3248.1,2700.7],[-3255.2,2740.1],[-3262.0,2779.5],[-3268.7,2818.9],[-3275.5,2858.4],[-3282.3,2897.8],[-3289.0,2937.2],[-3295.8,2976.6],[-3302.6,3016.0],[-3309.3,3055.5],[-3316.1,3094.9],[-3322.5,3134.4],[-3328.8,3173.9],[-3335.1,3213.4],[-3341.4,3252.9],[-3347.7,3292.4],[-3353.5,3332.0],[-3359.4,3371.5],[-3361.8,3411.0],[-3365.3,3450.0],[-3385.2,3483.9],[-3412.5,3513.2],[-3416.4,3517.4]];
const BR = 0xf3f4f2, PR = 0x26282b, ALU = 0xb4b8bc, CZ = 0x9a9ea2, BG = 0xe4d8c0, AZ = 0x2a62b8, AM = 0xf6c21c, VM = 0xc8202a, MAD = 0x6a4a34, VDC = 0x9ac0a0;
const ri = i => { const v = Math.sin(i * 127.1) * 43758.55; return v - Math.floor(v); };

// ferramentas de uma via: rua(s, d) = ponto no mapa; local(...) = peças em coordenadas da rua
export function via(EIXO) {
const LEN = [0]; for (let i = 1; i < EIXO.length; i++) LEN.push(LEN[i - 1] + Math.hypot(EIXO[i][0] - EIXO[i - 1][0], EIXO[i][1] - EIXO[i - 1][1]));
const eixo = s => { let i = 1; while (i < EIXO.length - 1 && LEN[i] < s) i++; const t = (s - LEN[i - 1]) / (LEN[i] - LEN[i - 1]), [a, b] = [EIXO[i - 1], EIXO[i]]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
function rua(s, d = 0) { const a = eixo(s - 4), b = eixo(s + 4), c = eixo(s), l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { x: c[0] - u[1] * d, z: c[1] + u[0] * d, u, v: [-u[1], u[0]] }; }
// peças em coordenadas da rua sobre um piso só (y0 no ponto pedido); chao = altura do terreno em cada peça
function local(P, S, w, s0, d0) {
  const q0 = rua(s0, d0), y0 = w.height(q0.x, q0.z) + 0.15, F = kit(P, S, w);
  const k = { y0, at: (s, d, y = 0) => { const q = rua(s, d); return [q.x, y0 + y, q.z]; },
    b: (s, d, y, ls, h, ld, hex, up, base) => { const q = rua(s, d); P.box([q.x, (base ?? y0) + y, q.z], [q.u[0], 0, q.u[1]], [q.v[0], 0, q.v[1]], ls / 2, h, ld / 2, hex, up); },
    c: (s, d, y, r, h, hex) => P.cyl(k.at(s, d, y), r, h, hex),
    bc: (s, d, y, ls, h, ld, hex) => { const q = rua(s, d); k.b(s, d, y, ls, h, ld, hex, undefined, w.height(q.x, q.z) + 0.12); },
    // faixa de muro de (s0, d0) a (s1, d1) que acompanha a ladeira: emendada na vizinha não faz degrau
    fita: (s0, d0, s1, d1, y, h, e, hex) => { const p = rua(s0, d0), q = rua(s1, d1), a = w.height(p.x, p.z) + 0.12, b = w.height(q.x, q.z) + 0.12, L = Math.hypot(q.x - p.x, q.z - p.z), u = [(q.x - p.x) / L, (b - a) / L, (q.z - p.z) / L]; P.box([(p.x + q.x) / 2, (a + b) / 2 + y, (p.z + q.z) / 2], u, [-u[2], 0, u[0]], L / 2 + 0.01, h, e / 2, hex); },
    // viga entre dois pontos (s, d, y)
    viga: (a, b, e, hex, larg = e) => { const p = k.at(...a), q = k.at(...b), v = p.map((m, i) => q[i] - m), l = Math.hypot(...v), u = v.map(m => m / l), h = Math.hypot(u[0], u[2]) || 1, n = [-u[2] / h, 0, u[0] / h]; P.box(p.map((m, i) => (m + q[i]) / 2), u, n, l / 2, e, larg / 2, hex, [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]].map(m => m * -1)); },
    f: (s, d, rumo) => { const q = rua(s, d), e = Math.sign(d) || 1, n = rumo === 'N' ? [-q.u[0], -q.u[1]] : rumo === 'S' ? q.u : rumo ? rumo : [-q.v[0] * e, -q.v[1] * e]; return F(q.x, q.z, ...n); },
    parede: (s0, d0, s1, d1) => { const a = rua(s0, d0), b = rua(s1, d1); w.addStaticWall(a.x, a.z, b.x, b.z); },
    bloco: (s, d, ls, ld) => { for (const [a, b, c, e] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) k.parede(s + a * ls / 2, d + b * ld / 2, s + c * ls / 2, d + e * ld / 2); },
    carro: (s, d, rumo, i) => { const q = rua(s, d), u = rumo === 's' ? q.u : q.v, e = ri(i * 7) > 0.5 ? 1 : -1; carro(P, w, q.x, q.z, u[0] * e, u[1] * e, i); },
  };
  return k;
}
// inverso de rua: [s, d] do ponto do mapa
const sd = (x, z) => { let m = Infinity, r; for (let i = 1; i < EIXO.length; i++) { const [a, b] = [EIXO[i - 1], EIXO[i]], l = LEN[i] - LEN[i - 1], ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, t = Math.max(0, Math.min(l, (x - a[0]) * ux + (z - a[1]) * uz)), px = x - a[0] - ux * t, pz = z - a[1] - uz * t, q = px * px + pz * pz; if (q < m) { m = q; r = [LEN[i - 1] + t, Math.sign(pz * ux - px * uz) * Math.sqrt(q)]; } } return r; };
// faixas [s0, s1, d0, d1, alt] de piso desenhado em que se anda de verdade
const pisa = (w, faixas) => { const c = rua(LEN.at(-1) / 2), R = LEN.at(-1) / 2 + 60, acha = (x, z) => { if (Math.hypot(x - c.x, z - c.z) > R) return; const [s, d] = sd(x, z); return faixas.find(f => s >= f[0] && s <= f[1] && d >= f[2] && d <= f[3]); }; w.decks.push({ dentro: (x, z) => !!acha(x, z), ys: (x, z) => [w.height(x, z) + acha(x, z)[4]], prende() {} }); };
return { rua, local, sd, pisa };
}
export const { rua, local } = via(EIXO);
// fileira de vagas: linhas brancas e carros
function vagas(k, s0, s1, d0, d1, cheia, sem = 1, passo = 2.5) { const n = Math.floor((s1 - s0) / passo); for (let i = 0; i <= n; i++) { k.bc(s0 + i * passo, (d0 + d1) / 2, 0.05, 0.1, 0.03, Math.abs(d1 - d0), BR); if (i < n && ri(sem + i * 3.7) < cheia) k.carro(s0 + (i + 0.5) * passo, (d0 + d1) / 2, 'd', sem + i); } }
// alambrado de quadra: postes finos e tela
function alambrado(k, s0, d0, s1, d1, h, hex) { const l = Math.hypot(s1 - s0, d1 - d0), n = Math.round(l / 3); for (let i = 0; i <= n; i++) k.b(s0 + (s1 - s0) * i / n, d0 + (d1 - d0) * i / n, 0, 0.09, h, 0.09, hex); for (let y = 0.1; y <= h; y += h / 7) k.viga([s0, d0, y], [s1, d1, y], 0.03, hex, 0.03); for (let i = 0; i < l / 0.7; i++) { const t = i * 0.7 / l; k.b(s0 + (s1 - s0) * t, d0 + (d1 - d0) * t, 0, 0.025, h, 0.025, hex); } k.parede(s0, d0, s1, d1); }
const bola = (k, s, d, r, hex = 0x4a8238) => { k.bc(s, d, 0, r * 1.5, r * 0.5, r * 1.5, hex); k.bc(s, d, r * 0.4, r * 2, r * 0.9, r * 1.5, hex); k.bc(s, d, r * 0.4, r * 1.5, r * 0.9, r * 2, hex); k.bc(s, d, r * 1.2, r * 1.4, r * 0.45, r * 1.4, hex); };

// ---------------------------------------------------------------- Sunset Park: torii do Monumento Colônia Japonesa, mureta curva e jardim de arbustos podados
// medidas da prefeitura: 17 m de altura e 21 m de largura; pés, rumo e mureta em anel pelas fotos e pelo satélite
function torii(P, S, w) {
  const k = local(P, S, w, 79, 30), LJ = 0xd84a28, LE = 0xb03a1c, CZ = 0x8e9294, C = [-3065.2, 1425.2], X = [-0.971, 0.24], Y0 = w.height(...C) + 0.1;
  const at = (u, v, y) => [C[0] + X[0] * u - X[1] * v, Y0 + y, C[1] + X[1] * u + X[0] * v];                      // u ao longo do portal, v para as frentes
  const viga = (a, b, h, larg, hex) => { const v = a.map((m, i) => b[i] - m), l = Math.hypot(...v), u = v.map(m => m / l), q = Math.hypot(u[0], u[2]), n = q > 0.01 ? [-u[2] / q, 0, u[0] / q] : [1, 0, 0], up = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]], s = up[1] < 0 ? -1 : 1; P.box(a.map((m, i) => (m + b[i]) / 2 - up[i] * s * h / 2), u, n, l / 2, h, larg / 2, hex, up.map(m => m * s)); };
  for (const e of [-1, 1]) {
    const g = new THREE.CylinderGeometry(1.5, 3, 3.1, 4).rotateY(Math.PI / 4).toNonIndexed(); g.computeVertexNormals(); const m = new THREE.Mesh(g, toon({ color: CZ })); m.position.set(...at(6.65 * e, 0, 0.95)); m.rotation.y = Math.atan2(-X[1], X[0]); m.castShadow = m.receiveShadow = true; S.add(m);
    const pe = f => at(e * (6.65 - 2.45 * f), 0, 2.4 + 11.8 * f); for (let i = 0; i < 9; i++) { const l = 1.55 - i * 0.045; viga(pe(i / 9), pe((i + 1) / 9), l, l, LJ); viga(pe((i + 0.98) / 9), pe((i + 1) / 9), l + 0.03, l + 0.03, LE); }      // coluna em gomos, afinando
  }
  k.bloco(76.1, 24.5, 4, 4); k.bloco(81.2, 36.7, 4, 4);
  for (const [y, l] of [[9.95, 6.7], [10.45, 7], [10.95, 7.3]]) viga(at(-l, 0, y), at(l, 0, y), 0.51, 0.95, LJ); for (let u = -6; u <= 6; u += 1.5) for (const v of [-0.5, 0.5]) viga(at(u, v, 9.7), at(u, v, 11.2), 0.1, 0.08, LE);                                // viga baixa, pontas em bisel
  // cumeeira e beirais sobem para as pontas; o beiral é mais curto, mais baixo e cinturado no meio
  const cume = t => at(10.5 * t, 0, 15.2 + 1.8 * t * t), beira = (t, e) => at(8.3 * t, e * (2.3 + 1.6 * t * t), 14.2 - 1.8 * t * t), mix = (a, b, f) => a.map((m, i) => m + (b[i] - m) * f), N = 16, T = i => -1 + 2 * i / N;
  for (let i = 0; i < N; i++) {
    const a = T(i), b = T(i + 1), alto = t => at(9 * t, 0, 14.4 + 0.9 * t * t); viga(alto(a), alto(b), 1.35, 1.1, LJ); viga(cume(a), cume(b), 0.34, 0.4, LJ);
    for (const e of [-1, 1]) for (const f of [0.33, 0.66, 1]) viga(mix(cume(a), beira(a, e), f), mix(cume(b), beira(b, e), f), 0.14, 0.16, PR);
  }
  for (let i = 0; i <= 66; i++) { const t = -1 + i / 33; for (const e of [-1, 1]) viga(cume(t), beira(t, e), 0.07, 0.21, CZ); }          // ripas do telhado: fechado de longe, vazado de perto
  { const x = -3063.4, z = 1410, y = w.height(x, z); P.cyl([x, y, z], 0.08, 9.5, 0xa8acae); P.box([x, y + 9.4, z], [X[0], 0, X[1]], [-X[1], 0, X[0]], 0.45, 0.14, 0.15, 0x5a5e62); }      // poste fino do jardim
  // mureta em anel em volta do portal, aberta onde o caminho passa por baixo dele
  for (let i = 0; i < 60; i++) { const [a, b] = [i, i + 1].map(j => { const g = j * Math.PI / 30, q = at(11.7 * Math.cos(g), 7.8 * Math.sin(g), 0); q[1] = w.height(q[0], q[2]) + 0.35; return q; }); if (Math.abs(11.7 * Math.cos((i + 0.5) * Math.PI / 30)) < 2.4) continue; viga(a, b, 1.3, 0.35, 0xe2e0da); w.addStaticWall(a[0], a[2], b[0], b[2]); }
  // jardim japonês: bolas podadas, pedras e o riacho
  for (const [s, d, r] of [[34, 47, .6], [38, 45, .5], [48, 50, .7], [57, 38, .6], [61, 35, .7], [63, 41, .5], [68, 43, .6], [70, 36, .5], [56, 48, .7], [14, 43, .6], [10, 46, .5], [24, 40, .6], [30, 41, .5], [36, 39, .7], [42, 40, .5], [86, 22, .5], [88, 25, .5], [92, 26, .5], [96, 25, .5], [100, 24, .6], [98, 38, .7]]) bola(k, s, d, r);
  for (const [s, d, r] of [[66, 39, 1], [67.6, 41, .7], [64.6, 42, .8], [44, 53, .6], [50, 54.5, .7], [31, 49, .6]]) k.bc(s, d, -0.1, r * 1.5, r * 0.8, r, 0x8a8880);
  for (const [a, b] of [[[28, 47], [38, 51]], [[38, 51], [46, 50]], [[46, 50], [54, 54]], [[54, 54], [66, 55]]]) { for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6; k.bc(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.01, 2.1, 0.05, 1.3, 0x4a8aa0); } }
  for (const [s, d] of [[118, 37], [104, 50], [135, 50], [120, 63], [222, 31], [238, 45]]) { k.bc(s, d, 0, 1.6, 0.42, 0.45, 0xc8c4b8); }                                                     // bancos de concreto
}

// ---------------------------------------------------------------- posto Ipiranga: cobertura comprida em diagonal
function ipiranga(P, S, w) {
  const k = local(P, S, w, 287, -40), n = rua(287, -40), c = Math.cos(0.42), e = Math.sin(0.42), u = [n.u[0] * c - n.v[0] * e, n.u[1] * c - n.v[1] * e], f = k.f(287, -40, [u[1], -u[0]].map(q => q * ((u[1] * -n.v[0] - u[0] * -n.v[1]) > 0 ? -1 : 1)));   // frente para a avenida
  f.b(0, 5.2, 0, 27, 1.05, 11, BR); f.b(0, 5.2, 5.54, 27.1, 0.5, 0.08, AZ); f.b(0, 5.7, 5.54, 27.1, 0.55, 0.08, AM); for (const a of [-13.54, 13.54]) { f.b(a, 5.2, 0, 0.08, 0.5, 11, AZ); f.b(a, 5.7, 0, 0.08, 0.55, 11, AM); }
  f.s('IPIRANGA', -7, 5.98, 5.64, 5, 0.5, '#f6c21c', '#24489a'); for (const a of [-9, 0, 9]) for (const d of [-3, 3]) { f.b(a, 0, d, 0.45, 5.2, 0.45, AZ); f.solido(a, 1.4, d - 0.5, d + 0.5); f.b(a + 1.4, 0, d, 1.6, 0.16, 0.9, 0xc8c8c4); f.b(a + 1.4, 0.16, d, 0.9, 1.6, 0.6, AM); f.b(a + 1.4, 1.2, d, 0.92, 0.45, 0.62, PR); }
  f.b(-16.5, 0, 6, 1.5, 7, 0.35, AZ); f.b(-16.5, 5.2, 6, 1.7, 1.6, 0.42, AM); f.s('IPIRANGA', -16.5, 6, 6.24, 1.6, 0.45, '#f6c21c', '#24489a');
}

// ---------------------------------------------------------------- Vinac: prédio redondo de vidro e o poste-totem
function vinac(P, S, w) {
  const k = local(P, S, w, 480, -20), C = [486.6, -34.4], R = 16.45, N = 48, H = k.y0;
  for (let i = 0; i < N; i++) { const g = (i + 0.5) / N * 2 * Math.PI, o = rua(C[0], C[1]), n = [Math.cos(g), Math.sin(g)], T = [-n[1], 0, n[0]], p = (r, y) => [o.x + n[0] * r, H + y, o.z + n[1] * r], l = 2 * Math.PI * R / N;
    P.box(p(R, 0), T, [n[0], 0, n[1]], 0.06, 7.2, 0.12, 0x24302e); for (const y of [0.1, 2.4, 4.8]) P.box(p(R, y), T, [n[0], 0, n[1]], l / 2 + 0.02, 0.1, 0.08, 0x24302e); P.box(p(R, 0.3), T, [n[0], 0, n[1]], l / 2, 6.8, 0.04, i % 4 ? 0x3a6a62 : 0x4a7a72);
    P.box(p(R + 0.6, 7.1), T, [n[0], 0, n[1]], l / 2 + 0.06, 0.95, 0.75, 0x2f5ab0); P.box(p(R + 0.62, 7.9), T, [n[0], 0, n[1]], l / 2 + 0.06, 0.14, 0.78, 0xd8dce4); }
  // porta branca, rampa e o porquinho rosa
  { const f = k.f(497.6, -20.6, [rua(497.6).u[0] * 0.6 + -rua(497.6).v[0] * -0.8, rua(497.6).u[1] * 0.6 + -rua(497.6).v[1] * -0.8]); f.b(0, 0, 0.4, 4.4, 3.4, 0.7, BR); f.b(0, 0, 0.8, 3, 2.7, 0.1, 0x7a9a98); f.b(0, -0.1, 3.4, 4, 0.2, 5, 0xc8c4b8); f.b(3.8, 0.35, 2, 1.3, 0.8, 0.8, 0xe88aa8); f.b(4.4, 0.75, 2, 0.5, 0.5, 0.55, 0xf09ab8); for (const a of [3.4, 4.2]) f.b(a, 0, 2, 0.2, 0.4, 0.6, 0xd87a98); }
  // ala baixa: azulejo roxo-azul e telhado azul
  { const f = k.f(465.3, -18); for (let i = 0; i < 24; i++) for (let j = 0; j < 5; j++) f.b(-9.3 + (i + 0.5) * 0.81, 0.2 + j * 0.8, 0.05, 0.78, 0.77, 0.06, [0x6a6ab0, 0x5a5aa0, 0x7a7ac0][(i * 5 + j * 3) % 3]); f.b(0, 4.4, 0.3, 20, 0.7, 1, AZ); f.b(4, 1, 0.1, 6, 1.6, 0.1, 0x3a4a60); }
  { const q = [454.4, -15.4]; k.b(...q, 0, 0.7, 14.4, 1.9, AZ); for (const r of ['N', 'S']) { const g = k.f(454.4 + (r === 'S' ? 0.36 : -0.36), -15.4, r); for (let i = 0; i < 5; i++) g.s('VINAC'[i], 0, 13 - i * 1.7, 0.05, 1.5, 1.5, '#2a62b8', '#f3f4f2'); g.s('consórcios', 0, 4.6, 0.05, 1.7, 0.4, '#2a62b8', '#f3f4f2'); } k.bloco(...q, 0.8, 2); }
  vagas(k, 438, 452, -11.5, -16.4, 0.7, 11); vagas(k, 441, 460, -46, -51, 0.8, 31); vagas(k, 441, 456, -31, -36, 0.4, 51);
}

// ---------------------------------------------------------------- Aquarius Center: dois blocos de vidro azul, cilindro com o logotipo, vagas e mureta de tubos
function aquarius(P, S, w) {
  const k = local(P, S, w, 600, -22), VZ = [0x4a7ab0, 0x3f6ca0, 0x5a8abc];
  const bloco = (f, L, H, lojas) => {
    f.b(0, 0, 0.05, L, 3.5, 0.08, 0x5a4634); for (let i = 0; i < L / 3.6 - 0.3; i++) { const a = -L / 2 + 1.9 + i * 3.6; f.b(a, 0.1, 0.12, 2.9, 2.7, 0.08, 0x2c3a44); f.b(a, 0.1, 0.18, 0.08, 2.7, 0.06, ALU); f.b(a + 1.65, 0, 0.3, 0.45, 3.6, 0.6, 0x9a9ea4); }
    f.b(0, 3.5, 1.5, L + 0.4, 0.32, 3, 0x4a4e54);                                                                        // marquise fina
    for (let j = 0; j < 3; j++) for (let i = 0; i < Math.round(L / 2.4); i++) { const l = L / Math.round(L / 2.4), a = -L / 2 + (i + 0.5) * l; f.b(a, 4.1 + j * 3, 0.1, l - 0.1, 2.8, 0.1, VZ[(i * 7 + j * 3) % 3]); }
    for (let y = 4; y < 13.2; y += 1.5) f.b(0, y, 0.18, L, 0.09, 0.08, 0xaab4be); for (let a = -L / 2; a <= L / 2 + 0.1; a += L / Math.round(L / 9)) f.b(a, 3.8, 0.3, 0.7, H - 3.8, 0.6, 0x9aa0a8); f.b(0, 13.1, 0.3, L + 0.4, 1.7, 0.7, 0xa4a8ae);
    for (const [t, a, l, bg, fg] of lojas) f.s(t, a, 3.05, 0.5, l, 0.62, bg, fg);
  };
  bloco(k.f(593, -32), 64, 14.8, [['FLOR DO YPÊ', 19, 5.4, '#24489a', '#e8c04a'], ['Santander', -10, 5, '#c8202a', '#f3f4f2'], ['Liberal', -22, 4, '#3f8a5a', '#f3f4f2']]);
  { const a = rua(637, -34), b = rua(668, -36.5), c = rua(695.6, -43), g = (p, q, l) => { const v = [q.x - p.x, q.z - p.z], L = Math.hypot(...v), m = [-v[1] / L, v[0] / L], o = rua((p === a ? 652 : 682), 0), s = (o.x - p.x) * m[0] + (o.z - p.z) * m[1] > 0 ? 1 : -1; bloco(kit(P, S, w)((p.x + q.x) / 2, (p.z + q.z) / 2, m[0] * s, m[1] * s), L, 14.8, l); }; g(a, b, [['SUBWAY', 11, 4.4, '#2f7a45', '#f6c21c'], ['LABORATÓRIO OSWALDO CRUZ', -8, 9, '#f3f4f2', '#c8202a']]); g(b, c, []); }
  // cilindro
  { const C = [631.4, -34.6], o = rua(...C), R = 6.5, N = 30; for (let i = 0; i < N; i++) { const g = (i + 0.5) / N * 2 * Math.PI, n = [Math.cos(g), 0, Math.sin(g)], T = [-n[2], 0, n[0]], l = Math.PI * R / N, p = (r, y) => [o.x + n[0] * r, k.y0 + y, o.z + n[2] * r]; for (let j = 0; j < 6; j++) P.box(p(R, 0.2 + j * 2.95), T, n, l - 0.04, 2.8, 0.05, VZ[(i * 5 + j) % 3]); P.box(p(R + 0.06, 0), T, n, 0.05, 18, 0.08, 0xaab4be); P.box(p(R + 0.2, 17.6), T, n, l + 0.03, 1.1, 0.35, 0xb4b8be); P.box(p(R + 1.6, 3.6), T, n, l * 1.3, 0.4, 1.7, PR); }
    const f = k.f(631.4, -27.9); f.arte(0, 12, 0.2, 4.4, 4.6, (g, W, H) => { g.fillStyle = '#d8b04a'; g.font = `900 ${W * 0.5}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AC', W / 2, H * 0.36); g.font = `bold ${W * 0.13}px Arial, sans-serif`; g.fillText('AQUARIUS', W / 2, H * 0.74); g.fillText('CENTER', W / 2, H * 0.9); }, true); f.b(0, 0, 0.3, 5, 3.4, 0.3, 0x2c3a44); }
  // vagas: duas fileiras até a ponta, acompanhando a pista
  const gu = s => s < 640 ? 10.6 : s < 660 ? 10.6 + (s - 640) * 0.17 : s < 680 ? 14 + (s - 660) * 0.25 : 19 + (s - 680) * 0.36;
  for (let i = 0; i < 52; i++) { const s = 563 + i * 2.55, d = gu(s) + 6.4; if (s > 695) break; k.bc(s, -d, 0.05, 0.1, 0.03, 4.8, BR); if (ri(i * 3.1) < 0.86) k.carro(s + 1.27, -d, 'd', i + 200); if (s < 624 || (s > 640 && s < 660)) { k.bc(s, -(d + 11.6), 0.05, 0.1, 0.03, 3, BR); if (ri(i * 5.3) < 0.4) k.carro(s + 1.27, -(d + 11), 's', i + 300); } }
  vagas(k, 699, 714, -48, -53, 0.5, 61); vagas(k, 699, 714, -58, -63, 0.4, 71);
  // mureta verde-clara com quatro tubos e pilares bege inclinados
  for (let i = 0; i < 48; i++) { const s = 562.5 + i * 2.8, d = gu(s) + 3.5; if (s > 700) break; const q = rua(s, -d), e = w.height(q.x, q.z), t = rua(s + 2.8, -(gu(s + 2.8) + 3.5)), e2 = w.height(t.x, t.z);
    const u = [t.x - q.x, 0, t.z - q.z], l = Math.hypot(u[0], u[2]), U = u.map(v => v / l), V = [-U[2], 0, U[0]], M = y => [(q.x + t.x) / 2, (e + e2) / 2 + y, (q.z + t.z) / 2]; P.box(M(-0.4), U, V, l / 2 + 0.02, 1.35, 0.1, VDC); for (const y of [1.1, 1.3, 1.5, 1.7]) P.box(M(y), U, V, l / 2, 0.06, 0.03, 0xd0d8d0); P.box([q.x, e + 0.9, q.z], U, V, 0.05, 0.95, 0.12, 0x8ab090);
    if (i % 4 === 0) for (let j = 0; j < 5; j++) { const o = rua(s + 0.1 * j - 0.2, -(d - 0.25)); P.box([o.x, e + j * 0.55, o.z], U, V, 0.42 - j * 0.03, 0.56, 0.3, BG); } w.addStaticWall(q.x, q.z, t.x, t.z); }
  // totem cinza com as placas das lojas
  { k.bc(705.5, -34, 0, 2.6, 11, 0.7, 0x8a8e94); const f = k.f(705.5, -33.6); f.s('AQUARIUS CENTER', 0, 10, 0.06, 2.4, 0.7, '#8a8e94', '#f3f4f2'); for (const [i, c] of [0xc8202a, 0x2f7a45, 0x24489a, 0xe8e8e4, 0xe0a030].entries()) f.b(0, 8.2 - i * 1.25, 0.05, 2.2, 1.1, 0.08, c); k.bloco(705.5, -34, 2.8, 0.9); }
}

// ---------------------------------------------------------------- Golden Grill: telhados escuros, empena pontuda na entrada, topiarias cúbicas
function golden(P, S, w) {
  const k = local(P, S, w, 790, -30), TE = 0x34363a, T2 = 0x2c2e32;
  // telhado de duas águas em degraus de telha
  const agua = (s, d, L, larg, y, h, dir) => { for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9, o = larg / 2 * (1 - t); for (const e of [-1, 1]) dir === 's' ? k.b(s, d + e * o, y + t * h, L, 0.34, larg / 18 + 0.35, i % 2 ? TE : T2) : k.b(s + e * o, d, y + t * h, larg / 18 + 0.35, 0.34, L, i % 2 ? TE : T2); } };
  agua(794, -48, 26, 30, 3.9, 4.2, 's'); agua(773, -51.5, 19, 22, 3.9, 3.6, 's');
  // entrada: empena alta e pontuda, madeira escura, letreiro
  { const f = k.f(791, -33.2), H = 9.4; f.b(0, 0, 0.3, 9, 3.3, 0.5, 0x3a2a20); f.b(0, 0, 0.7, 4.2, 2.9, 0.3, 0x5a3a26); f.b(0, 0.1, 0.9, 3.4, 2.6, 0.1, 0x7a8a90); f.poli([[-5.4, 3.2], [5.4, 3.2], [0, H]], 1.8, 0x4a3424); for (let i = 0; i < 9; i++) f.b(-4.4 + i * 1.1, 3.2, 1.86, 0.1, Math.max(0.2, (1 - Math.abs(-4.4 + i * 1.1) / 5.4) * (H - 3.4)), 0.06, 0x2e2018);
    for (let i = 0; i < 14; i++) for (const e of [-1, 1]) f.b(e * 5.8 * (1 - (i + 0.5) / 14), 3.05 + (H - 2.9) * (i + 0.5) / 14, 0, 0.5, 0.6, 5, TE); f.b(0, 4.2, 1.95, 6.2, 1.5, 0.15, VM); f.s('GOLDEN', 0, 5.05, 2.06, 5.8, 1, '#c8202a', '#f6c23a'); f.s('GRILL', 0, 4.4, 2.06, 2.4, 0.36, '#c8202a', '#f3f4f2'); for (const a of [-4.8, 4.8]) { f.b(a, 0, 2.2, 0.4, 3.2, 0.4, 0x4a3424); f.solido(a, 0.4, 2, 2.4); }
    for (const a of [-11.5, 9.5]) { f.b(a, 0.5, 0.15, 7, 2.3, 0.12, 0x3a4650); for (let i = 0; i < 5; i++) f.b(a - 3.5 + i * 1.75, 0.4, 0.25, 0.12, 2.5, 0.12, 0x5a3a26); } }
  // topiarias cúbicas em duas fileiras, com mourões amarelos e carros entre elas
  const gu = s => s < 800 ? 27 - (s - 780) * 0.4 : s < 820 ? 19 - (s - 800) * 0.3 : 13 - (s - 820) * 0.15;
  for (let i = 0; i < 9; i++) { const s = 786 + i * 4.4, d = gu(s) + 3.2; k.bc(s, -d, 0, 0.22, 1.5, 0.22, 0x6a4a34); k.bc(s, -d, 1.4, 1.7, 1.7, 1.7, 0x3a7030); k.bc(s, -d, 1.5, 1.76, 0.5, 1.76, 0x437c38); k.bc(s + 2.2, -d + 0.6, 0, 0.16, 0.8, 0.16, AM); if (s > 792 && s < 820 && ri(i * 9) > 0.35) k.carro(s + 2.2, -(d + 3), 'd', i + 400); }
  // Time Center: totens da entrada
  k.bc(825, -13.6, 0, 1.3, 7.4, 0.5, 0xc4c8cc); { const f = k.f(825, -13.3); f.s('TIME CENTER', 0, 6.4, 0.06, 1.2, 0.5, '#c4c8cc', '#3a4a5a'); f.b(0, 2, 0.02, 1, 3.6, 0.06, 0x8a98a6); } k.bloco(825, -13.6, 1.4, 0.6);
  k.bc(836, -13.4, 0, 1.6, 3.6, 0.35, BR); { const f = k.f(836, -13.2); f.s('MINISTÉRIO PÚBLICO', 0, 3, 0.06, 1.5, 0.3, '#f3f4f2', '#7a1c24'); f.s('DO TRABALHO', 0, 2.6, 0.06, 1.5, 0.3, '#f3f4f2', '#7a1c24'); }
  // geradores: três contêineres verdes atrás do alambrado
  for (const [i, s] of [902, 906.4, 910.8].entries()) { k.bc(s, -13.8, 0.2, 3.8, 2.5, 2.4, 0x3f7a4a); for (let j = 0; j < 6; j++) k.bc(s - 1.5 + j * 0.6, -12.55, 0.5, 0.36, 1.8, 0.08, 0x2f5f3a); k.bloco(s, -13.8, 3.8, 2.4); }
}

// ---------------------------------------------------------------- quadras dos condomínios (118 e 1080) e parque linear do Aquarius
function quadras(P, S, w) {
  const k = local(P, S, w, 100, -25), piso = (s0, s1, d0, d1, fora, dentro) => { k.bc((s0 + s1) / 2, -(d0 + d1) / 2, 0.02, s1 - s0, 0.06, d1 - d0, fora); k.bc((s0 + s1) / 2, -(d0 + d1) / 2, 0.05, s1 - s0 - 3, 0.06, d1 - d0 - 2.4, dentro); const L = (s, d, a, b) => k.bc(s, -d, 0.09, a, 0.04, b, BR), a = s0 + 1.5, b = s1 - 1.5, c = d0 + 1.2, e = d1 - 1.2; L((a + b) / 2, c, b - a, 0.1); L((a + b) / 2, e, b - a, 0.1); for (const q of [a, b, (a + b) / 2]) L(q, (c + e) / 2, 0.1, e - c); };
  piso(84, 113.5, 19, 33, 0xb8503a, 0x3f8a5a); piso(115, 128, 19, 32, 0x3f8a5a, 0x4a9a6a); piso(130, 145, 19, 32, 0xb8a888, 0xc8b898);
  for (const s of [87, 110.5]) { k.bc(s, -26, 0, 0.14, 3, 0.14, CZ); k.bc(s, -26, 2.8, 0.1, 1, 1.7, BR); }
for (const [a, b, c, d] of [[114.3, 18.4, 114.3, 33.4], [83, 33.4, 114.3, 33.4], [129.2, 18.4, 129.2, 33.4], [129.2, 33.4, 146, 33.4], [83, 18.4, 83, 33.4], [146, 18.4, 146, 33.4]]) alambrado(k, a, -b, c, -d, 4.6, 0x3f8a4a);
  piso(1070, 1083, 12.8, 31, 0x7a80b8, 0x8a90c8);
  for (const [s, d, a, b] of [[108.5, 40, 8, 9], [122, 38, 8, 8], [33, 31, 6, 12]]) { k.bc(s, -d, 0.02, a + 1.4, 0.16, b + 1.4, 0xe8e4d8); k.bc(s, -d, 0.1, a, 0.1, b, 0x3fa8d8); for (const e of [-1, 1]) { const q = [s + e * (a / 2 + 1.6), -d + e * 2]; k.bc(...q, 0, 0.08, 2.2, 0.08, BR); k.bc(...q, 2.1, 2, 0.16, 2, e > 0 ? AZ : BR); } }
}
function parque(P, S, w) {
  const k = local(P, S, w, 1220, -30); { const f = k.f(1215, -28); f.b(0, 0, 0, 5.4, 0.3, 1, 0xb8b4aa); f.b(-1.8, 0.3, 0, 1.6, 2, 0.5, AZ); f.b(0, 0.3, 0, 1.6, 2, 0.5, 0xe8803a); f.b(1.8, 0.3, 0, 1.6, 2, 0.5, AZ); f.s('rdc', 0, 1.3, 0.3, 5, 1.7, '#2a62b8', '#f3f4f2'); f.solido(0, 5.4, -0.5, 0.5); }
  k.bc(1155, -33, 0.02, 9, 0.08, 9, 0x6a9a4a); bola(k, 1155, -33, 0.8);
  // pavilhão térreo de vidro da RDC, com o tapume roxo
  { const f = k.f(1236, -47); f.b(0, 0, -5, 56, 3.4, 10, 0xe8e8e4); f.b(0, 0.2, 0.05, 52, 2.7, 0.1, 0x6a94a8); for (let i = 0; i <= 18; i++) f.b(-26 + i * 2.9, 0, 0.14, 0.14, 3.2, 0.12, BR); f.b(0, 3.2, 0.4, 57, 0.6, 1.2, BR); f.solido(0, 56, -10, 0); }
  for (let i = 0; i < 10; i++) { k.fita(1177 + i * 2.6, -54, 1179.6 + i * 2.6, -54, 0, 2.4, 0.1, i % 3 ? 0x4a3a8a : 0x5a4a9a); } k.parede(1177, -54, 1203, -54);
  for (const [s, d] of [[1160, 24], [1150, 24], [1192, 14], [1226, 20], [1254, 28]]) k.bc(s, -d, 0, 1.6, 0.42, 0.45, 0xc8c4b8);
  for (const s of [1112, 1150, 1190, 1232]) { const q = rua(s, -16); poste(P, w, q.x, q.z, 7); }
}

// ---------------------------------------------------------------- The View, Spani e Planck
function view(P, S, w) {
  const k = local(P, S, w, 1384, -22), a0 = [1377, -26.6], a1 = [1392.4, -22.6], m = t => [a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t];
  for (let i = 0; i < 5; i++) { const [s, d] = m(i / 4); for (const e of [-1.5, 1.5]) k.b(s, d - e, 0, 0.8, 4.4, 0.8, BG); k.bloco(s, d, 0.9, 3.8); if (i < 4 && i !== 1) { const p = m((i + 0.5) / 4); k.b(p[0], p[1], 0.1, 3.1, 2.8, 0.12, PR); k.parede(p[0] - 1.9, p[1] - 0.5, p[0] + 1.9, p[1] + 0.5); } }
  for (let i = 0; i < 10; i++) { const [s, d] = m((i + 0.5) / 10); k.b(s, d, 4.4, 1.72, 0.7, 4.6, 0xece2cc); if (i % 2) k.b(s, d, 5.1, 0.3, 0.12, 4.2, 0xd8ccb0); }
  { const f = k.f(1360, -17.4); f.b(0, 0.9, 0.1, 2.6, 1.3, 0.12, BR); f.s('the view', 0, 1.6, 0.2, 2.4, 0.8, '#f3f4f2', '#6a5a40'); }
  { const f = k.f(1384, -29); f.b(0, 0, -2, 7, 3, 3.4, BG); f.b(0, 1, -0.2, 5, 1.6, 0.1, 0x3a4650); f.b(0, 3, -2, 7.8, 0.3, 4.2, 0xece2cc); f.solido(0, 7, -3.7, -0.3); }
  // Spani: faixas amarelas presas na tela, vagas e postes
  for (const [i, [s, t]] of [[1434, 'LINGUIÇA'], [1448, 'MUSSARELA'], [1462, 'CAFÉ'], [1494, 'OFERTAS'], [1508, 'SPANI']].entries()) { const f = k.f(s, -15.9 + (i > 2 ? 0 : -0.2)); f.b(0, 0.8, 0.5, 4.2, 1.2, 0.05, AM); f.s(t, 0, 1.4, 0.56, 4, 0.9, '#f6c21c', '#c8202a'); }
  for (const [i, s] of [1428, 1444, 1460].entries()) for (let j = 0; j < 14; j++) for (const e of [-2.6, 2.6]) { const d = 21 + j * 2.55; k.bc(s + e, -d, 0.05, 4.8, 0.03, 0.1, BR); if (ri(i * 41 + j * 3.3 + e) < 0.22) k.carro(s + e, -(d + 1.27), 's', i * 50 + j + 500); }
  for (const s of [1500, 1516]) for (let j = 0; j < 12; j++) { const d = 30 + j * 2.55; k.bc(s, -d, 0.05, 9.6, 0.03, 0.1, BR); for (const e of [-2.6, 2.6]) if (ri(s + j * 7.1 + e) < 0.35) k.carro(s + e, -(d + 1.27), 's', s + j); }
  for (const [s, d] of [[1436, 30], [1436, 52], [1452, 30], [1452, 52], [1508, 40]]) { const q = rua(s, -d); poste(P, w, q.x, q.z, 10); }
  for (const [s, l] of [[1474, 28], [1482, 20]]) { k.bc(s, -(18 + l / 2), 0, 1.6, 0.16, l, 0xc8c4b8); k.bc(s, -(18 + l / 2), 0.12, 1.2, 0.08, l - 0.6, 0x6a9a4a); }
}
function planck(P, S, w) {
  const a = rua(1551, -32), b = rua(1578, -23), v = [b.x - a.x, b.z - a.z], L = Math.hypot(...v), o = rua(1564, 0), n = [-v[1] / L, v[0] / L], e = (o.x - a.x) * n[0] + (o.z - a.z) * n[1] > 0 ? 1 : -1, f = kit(P, S, w)((a.x + b.x) / 2, (a.z + b.z) / 2, n[0] * e, n[1] * e), T = 0x9a3a2a;
  for (let i = 0; i < 18; i++) for (let j = 0; j < 9; j++) f.b(-L / 2 + (i + 0.5) * L / 18, 0.1 + j, 0.06, L / 18 - 0.06, 0.95, 0.1, [0x8a8a86, 0x9a9a96, 0x7e7e7a, 0xa4a29c][(i * 7 + j * 5 + i * j) % 4]);
  f.b(0, 9, 0.5, L + 0.6, 0.8, 1.3, T); for (const s of [-1, 1]) f.b(s * (L / 2 - 0.1), 0, 0.5, 0.8, 9.2, 1.3, T);
  f.s('colégio', -1.5, 6.6, 0.2, 4, 1, '#9a9a96', '#f3f4f2'); f.s('PLANCK', 1, 5.2, 0.2, 9, 1.7, '#9a9a96', '#f3f4f2'); f.b(-6, 5.6, 0.2, 1.7, 1.7, 0.16, AZ); f.b(-6, 5.95, 0.3, 1, 1, 0.1, BR);
  for (const q of [-9, 9]) { f.b(q, 0.8, 0.14, 4, 2.2, 0.12, 0x34424e); f.b(q, 0.8, 0.22, 0.1, 2.2, 0.1, BR); }
  // jardim com primaveras, portaria branca
  const k = local(P, S, w, 1560, -18); for (let i = 0; i < 9; i++) bola(k, 1552 + i * 3, -(17.4 + (i % 2)), 0.7, i % 3 ? 0x4a8238 : 0xc83a8a); { const h = k.f(1546, -20); h.b(0, 0, -1.4, 2.6, 2.9, 2.6, BR); h.b(0, 1, 0, 1.6, 1.1, 0.1, 0x3a4650); h.b(0, 2.9, -1.2, 3.4, 0.2, 3.4, 0xd8d8d4); h.solido(0, 2.6, -2.7, -0.1); }
  folha(P, w, rua(1540, -16).x, rua(1540, -16).z, ...rua(1540).u, 5, 2, BR);
}

// ---------------------------------------------------------------- EDP, torres d'água, casa de força, Sam's Club, Renault e Fiat
function edp(P, S, w) {
  const k = local(P, S, w, 1660, -20), T = 0xc8202a;
  k.bc(1653, -17.6, 0, 1.5, 8, 1.5, T); for (const r of ['', 'N', 'S']) { const f = k.f(1653 + (r === 'N' ? -0.76 : r === 'S' ? 0.76 : 0), r ? -17.6 : -16.84, r); f.s('edp', 0, 6.6, 0.05, 1.3, 1, '#c8202a', '#f3f4f2'); } k.bloco(1653, -17.6, 1.6, 1.6);
  // pórtico preto da entrada
  for (const s of [1658.6, 1667]) { k.b(s, -20, 0, 0.45, 5, 0.45, PR); k.b(s, -24, 0, 0.45, 5, 0.45, PR); k.bloco(s, -22, 0.6, 4.4); } k.b(1662.8, -22, 5, 9.4, 0.5, 5, PR); for (const s of [1660.6, 1665]) k.b(s, -20.4, 0.9, 3.8, 0.1, 0.1, AM);
  // gramado do estacionamento e vagas atrás
  vagas(k, 1622, 1644, -38, -43, 0.75, 81); vagas(k, 1622, 1650, -49, -54, 0.6, 91);
  // pátio de bloquete: linhas da quadra e portão recuado
  for (const [s, d, a, b] of [[1716, -26, 26, 0.12], [1716, -44, 26, 0.12], [1703, -35, 0.12, 18], [1729, -35, 0.12, 18], [1716, -35, 0.12, 18]]) k.bc(s, d, 0.05, a, 0.03, b, BR);
  for (const s of [1717.6, 1722.2]) { const q = rua(s, -17.4), t = rua(s).u; folha(P, w, q.x, q.z, ...t, 4.5, 2.2, PR, 0.16); } for (const s of [1717.3, 1726.9]) { k.bc(s, -16.6, 0, 0.6, 2.5, 2.4, 0xd8c0b0); k.bloco(s, -16.6, 0.6, 2.4); }
  // torres d'água: a azul de base larga e a cinza
  const torre = (s, d, r, h, hex, base) => { for (let i = 0; i < 24; i++) { const y = i * h / 24, R = base ? r + Math.max(0, 1 - i / 7) ** 2 * (base - r) : r, q = rua(s, d); P.cyl([q.x, w.height(q.x, q.z) + y, q.z], R, h / 24 + 0.02, i % 8 === 7 ? 0xd8dce0 : hex); } k.bloco(s, d, 2 * (base || r), 2 * (base || r)); };
  torre(1762, -36, 2.3, 23, 0x2f6ab8, 4); torre(1732, -58, 3, 22, 0x6a7078); torre(1757, -31, 1.4, 21, 0x9a9ea4);
  // casa de força na gaiola e a entrada do Sam's Club
  { const f = k.f(1792.6, -17); f.b(0, 0, -2.4, 5, 2.6, 4, 0xb4b2aa); f.b(0, 2.6, -2.4, 5.8, 0.25, 4.8, 0x8a8880); f.b(-1.2, 0, -0.34, 1, 2.1, 0.08, 0x5a6068); for (const a of [-3, 3]) f.c(a, 0, -1, 0.14, 7.6, 0xa8a69e); f.b(0, 7, -1, 7, 0.2, 0.2, 0x8a8880); for (const a of [-1.6, 0, 1.6]) f.b(a, 5.4, -1, 0.8, 1.3, 0.7, 0x7a8088); f.solido(0, 5, -4.4, -0.4); }
  { const q = rua(1801.4, -17), u = rua(1801.4).u; folha(P, w, q.x, q.z, u[0] * 0.3 - rua(1801).v[0], u[1] * 0.3 - rua(1801).v[1], 7, 2, 0xb83a34, 0.3); }
  // carros em exposição na frente da Renault e da Fiat
  for (let i = 0; i < 9; i++) k.carro(1824 + i * 2.8, -18.6, 'd', i + 700); for (let i = 0; i < 12; i++) k.carro(1907 + i * 2.7, -19.6, 'd', i + 720);
  vagas(k, 1948, 1990, -22, -27, 0.85, 740); vagas(k, 1950, 1992, -33, -38, 0.6, 770); vagas(k, 1952, 1992, -44, -49, 0.5, 800); vagas(k, 2024, 2050, -26, -31, 0.6, 830);
  for (const [s, d] of [[1960, 30], [1984, 41], [2030, 22]]) { const q = rua(s, -d); poste(P, w, q.x, q.z, 9); }
  // Telhanorte: canteiro da entrada e totem
  k.bc(2006, -22, 0, 2.4, 0.18, 12, 0xc8c4b8); k.bc(2006, -22, 0.14, 2, 0.08, 11.4, 0x6a9a4a); k.bc(2006, -20, 0.1, 1.8, 8.4, 0.6, 0xb83a34); { const f = k.f(2006, -19.7); f.s('Telhanorte', 0, 7.4, 0.06, 1.7, 0.6, '#b83a34', '#f3f4f2'); } k.bloco(2006, -20, 1.9, 0.7);
}

// ---------------------------------------------------------------- canteiro central estreito de concreto onde as duas pistas do mapa se encostam (leito 0,45 m acima do terreno) e placa do terrenão
function canteiros(P, S, w) {
  const k = local(P, S, w, 1000, 0); for (const [a, b] of [[424, 516], [523, 640], [856, 1036], [1045, 1240]]) for (let s = a; s < b; s += 4) { const l = Math.min(4, b - s); k.fita(s, 0, s + l, 0, -0.02, 0.54, 0.7, 0xc4c0b4); }
}
function terreno(P, S, w) {
  const k = local(P, S, w, 1042, 16), f = k.f(1042, 15.6); f.b(0, 0.4, 0, 8, 3.4, 0.12, AZ); f.b(0, 0.5, 0.07, 7.8, 1.4, 0.04, BR); f.s('RIBEIRO AQUINO', 0, 3, 0.12, 7, 1, '#2a62b8', '#f3f4f2'); f.s('IDEALIZA', 0, 1.2, 0.12, 5, 0.9, '#f3f4f2', '#24489a'); for (const a of [-3.6, 3.6]) f.b(a, 0, -0.15, 0.16, 3.8, 0.16, MAD);
}

// letreiros das lojas de fundo, sobre as massas azul (Spani) e vermelha (Telhanorte)
function fundos(P, S, w) {
  const F = kit(P, S, w), face = (a, b, c) => { const p = rua(...a), q = rua(...b), o = rua(...c), n = [-(q.z - p.z), q.x - p.x], x = (p.x + q.x) / 2, z = (p.z + q.z) / 2, e = (o.x - x) * n[0] + (o.z - z) * n[1] > 0 ? 1 : -1, f = F(x, z, n[0] * e, n[1] * e); f.L = Math.hypot(q.x - p.x, q.z - p.z); return f; };
  { const f = face([1464, -113], [1557, -83], [1500, 0]); f.b(0, 0, 0.1, f.L, 3.2, 0.2, VM); f.b(0, 11.2, 0.2, f.L + 0.4, 0.9, 0.5, BR); f.s('SPANI', 0, 7.2, 0.25, 26, 4.6, '#2458a4', '#f3f4f2'); f.b(0, 0, 0.3, 22, 4, 0.2, 0x3a4650); f.b(0, 4, 2.4, 26, 0.4, 4.6, BR); for (const a of [-12, -4, 4, 12]) f.b(a, 0, 4.4, 0.4, 4, 0.4, BR); }
  { const f = face([1960, -58], [1981, -86], [2010, -40]); f.s('Telhanorte', 0, 7, 0.25, 20, 3.2, '#b83a34', '#f3f4f2'); f.b(0, 0, 0.15, 12, 4, 0.2, 0x3a4650); f.b(0, 4, 1.4, 15, 0.4, 2.8, BR); f.b(0, 9.6, 0.2, f.L, 0.5, 0.4, BR); }
  { const f = face([1905, -73], [1960, -58], [1930, 0]); f.s('Telhanorte', f.L / 2 - 8, 7, 0.25, 13, 2, '#b83a34', '#f3f4f2'); }
}

export function addCassiano(scene, world) {
  for (const [fn, s, d] of [[torii, 80, 30], [quadras, 110, -26], [ipiranga, 285, -40], [vinac, 480, -30], [aquarius, 630, -25], [golden, 800, -35], [terreno, 1042, 16], [canteiros, 1100, 0], [parque, 1200, -30], [view, 1440, -30], [planck, 1564, -28], [edp, 1790, -30], [fundos, 1700, -80]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d); fn(P, S, world); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, fn === canteiros || fn === fundos ? 1400 : 900));
  }
}
