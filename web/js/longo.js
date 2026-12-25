// Av. Eng. Francisco José Longo: totem da Matarazzo, prédio redondo da Sodimac, praça do Servidor, subestação e torres, portais das escolas, bancas, abrigos e praça da Paulo Becker.
// Medidas do Street View (2021 a 2025) e do satélite de 2026. s = metros da Matarazzo para norte, d = distância do eixo (leste +, oeste -). Os prédios ficam em tools/vias/fl.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { abrigo, banco, totem } from './guilhermino.js';

const { rua, local } = via([[-784.4, 841.7], [-788.8, 835.7], [-798.3, 784.9], [-809.9, 704.2], [-828.4, 585.9], [-831.9, 550.6], [-833.8, 542.3], [-852.1, 430], [-869.1, 330.6], [-946.4, -152.9], [-971.3, -305.8], [-986.1, -390.3], [-1000.2, -476.8], [-1009.4, -555], [-1023.9, -620.1], [-1034.4, -689.7], [-1041.1, -744.4], [-1041.6, -755.1]]);
const PR = 0x26282b, MET = 0x9a9ea0, BR = 0xf3f4f2, VM = 0xc8302a, CON = 0xb4b2aa, AZ = 0x2a62b8, VD = 0x2f7a4a, AM = 0xf0c038;

function sul(k) {
  for (let i = 0; i < 12; i++) k.bc(19.5, 14, i, 1.5 - i * 0.05, 1.02, 2.6 - i * 0.12, i % 3 ? 0xa4a49e : 0x9a9a94); k.bloco(19.5, 14, 1.5, 2.6);                                    // marco de concreto afunilado
  for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2, r = 10.75, s = 39.5 + Math.cos(a) * r, d = 26.6 + Math.sin(a) * r, a2 = (i + 1) / 44 * Math.PI * 2, p = [39.5 + Math.cos(a2) * r, 26.6 + Math.sin(a2) * r], Y = k.alto(39.5, 26.6); k.viga([s, d, Y + 2], [...p, Y + 2], 1.4, i % 4 ? 0x5a6468 : 0xd8d8d4, 0.24); k.viga([s, d, Y + 5.4], [...p, Y + 5.4], 0.4, 0xb8302a, 0.4); }
  for (let i = 0; i < 9; i++) k.bc(53 + i * 2.2, 9.6, 0, 1.1, 0.03, 3.4, BR);                                                                                                                                          // faixa e zebra da entrada
  for (const s of [56, 68]) { k.bc(s, 17, 0, 0.3, 0.03, 4, 0xf0c020); for (const e of [-1, 1]) k.viga([s, 13.6, k.alto(s, 14) + 0.02], [s + e, 15, k.alto(s, 15) + 0.02], 0.03, 0xf0c020, 0.3); }
  k.bc(82, 26, 0, 0.8, 7.4, 0.8, 0x3c3e42); k.bc(82, 26, 6.4, 0.6, 3.2, 5.2, VM); for (const r of ['N', 'S']) { const f = k.f(82, 26, r), Y = k.alto(82, 26); f.s('SODIMAC', 0, Y + 8.7, 0.34, 4.6, 0.9, '#c8302a', '#f4f4f1'); f.s('DICICO', 0, Y + 7.4, 0.34, 3.6, 0.8, '#c8302a', '#f4f4f1'); } k.bloco(82, 26, 0.9, 0.9);
}
function servidor(k) {
  for (let s = 108; s < 172; s += 3) k.bc(s + 1.5, -6.9, 0, 3, 0.16, 0.18, 0xd87a3a);                                                                                                                                    // guia laranja do canteiro
  for (const [s, d] of [[118, -12], [132, -11], [144, -11], [140, -26], [150, -26], [134, -24]]) banco(k, s, d);
  for (let i = 0; i < 5; i++) for (const d of [-26, -30]) { k.bc(136 + i * 3.2, d, 0, 0.2, 2.7, 0.2, VM); if (d === -26) k.bc(136 + i * 3.2, -28, 2.7, 0.14, 0.2, 5.2, VM); } for (const d of [-26, -30]) k.bc(142.4, d, 2.55, 13.6, 0.18, 0.16, VM);     // pérgola vermelha
  for (const s of [155.6, 158.4]) k.bc(s, -8.6, 0, 0.12, 2.4, 0.12, MET); k.bc(157, -8.6, 2.3, 3.8, 0.12, 2.2, BR); k.bc(157, -7.5, 2.1, 3.8, 0.45, 0.08, BR); k.f(157, -7.4).s('PONTO JOSÉ LONGO 24HS', 0, k.alto(157, -7.4) + 2.32, 0.1, 3.5, 0.32, '#f3f4f2', '#2a4a8a'); k.bc(157, -9.2, 0.42, 2.6, 0.08, 0.4, 0x9a5c3a); k.bc(157, -9.2, 0, 0.2, 0.42, 0.3, CON); k.bloco(157, -9.2, 2.6, 0.4);     // ponto de táxi
}
function banca(k, s, d, L, h, hex, txt, fg, toldo) {
  const f = k.f(s, d - Math.sign(d) * 1.1), y = k.alto(s, d); k.bc(s, d, 0, L, h, 2.2, hex); k.bc(s, d, h, L + 0.4, 0.12, 2.7, 0xd8d8d4); k.bloco(s, d, L, 2.2);
  f.b(0, y + 0.5, 0.06, L * 0.8, h - 1, 0.08, 0x8a8c8e); for (let i = 0; i < 6; i++) f.b(0, y + 0.6 + i * (h - 1.2) / 6, 0.12, L * 0.8, 0.05, 0.05, 0x6a6c6e);
  if (toldo) k.viga([s, d - Math.sign(d) * 1.1, y + h - 0.1], [s, d - Math.sign(d) * 2, y + h - 0.5], 0.07, toldo, L); if (txt) f.s(txt, 0, y + h + (toldo ? 0.35 : -0.24), 0.08, L * 0.92, 0.36, '#' + hex.toString(16).padStart(6, '0'), fg);
}
const guarda = (k, s, d, hex) => { k.bc(s, d, 0, 0.06, 2.3, 0.06, MET); for (let i = 0; i < 4; i++) k.bc(s, d, 2.05 + i * 0.12, 2.5 - i * 0.6, 0.12, 2.5 - i * 0.6, hex); k.bc(s, d + 0.5, 0.1, 1.2, 0.75, 0.6, 0x8a6a48); k.bloco(s, d + 0.3, 1.2, 1.2); };
function trelica(k, s, d, H, L0, L1, hex, bracos = [], N = Math.round(H / 2.4)) {                     // torre treliçada de quatro pés
  const y = k.alto(s, d), L = j => L0 + (L1 - L0) * Math.min(1, j / N * 1.25);
  for (let j = 0; j < N; j++) { const a = L(j), b = L(j + 1), y0 = y + H * j / N, y1 = y + H * (j + 1) / N, P = [[-1, -1], [1, -1], [1, 1], [-1, 1]], c = Array.isArray(hex) ? hex[Math.floor(j / 2) % 2] : hex; P.forEach(([e, g], i) => { const [e2, g2] = P[(i + 1) % 4]; k.viga([s + e * a, d + g * a, y0], [s + e * b, d + g * b, y1], 0.14, c); k.viga([s + e * a, d + g * a, y0], [s + e2 * b, d + g2 * b, y1], 0.07, c); k.viga([s + e2 * a, d + g2 * a, y0], [s + e * b, d + g * b, y1], 0.07, c); }); }
  for (const [h, w] of bracos) for (const e of [-1, 1]) { k.viga([s, d, y + h], [s, d + e * w, y + h], 0.14, hex); k.viga([s, d, y + h + 1.2], [s, d + e * w, y + h], 0.09, hex); k.c(s, d + e * (w - 0.1), y + h - 1.3, 0.12, 1.3, 0x7a5a4a); }
  k.bloco(s, d, L0 * 2, L0 * 2);
}
function subestacao(k) {
  for (const d of [-20, -32, -44]) { for (let s = 528; s <= 648; s += 15) { const y = k.alto(s, d); for (const e of [-0.4, 0.4]) { k.viga([s + e, d - 0.5, y], [s + e * 0.3, d, y + 9], 0.12, MET); k.viga([s + e, d + 0.5, y], [s + e * 0.3, d, y + 9], 0.12, MET); } for (let i = 1; i < 5; i++) k.bc(s, d, i * 1.8, 0.8 - i * 0.1, 0.07, 0.8 - i * 0.1, MET); k.bloco(s, d, 1, 1); if (s < 648) { const z = k.alto(s + 15, d); for (const h of [8.2, 9]) k.viga([s, d, y + h], [s + 15, d, z + h], 0.12, MET); for (let i = 0; i < 6; i++) k.viga([s + i * 2.5, d, y + (z - y) * i / 6 + (i % 2 ? 9 : 8.2)], [s + i * 2.5 + 2.5, d, y + (z - y) * (i + 1) / 6 + (i % 2 ? 8.2 : 9)], 0.07, MET); for (const e of [4, 7.5, 11]) k.c(s + e, d, k.alto(s + e, d) + 7, 0.1, 1.2, 0x7a5a4a); } } }
  for (let s = 534; s < 646; s += 7.5) for (const d of [-25, -38]) { k.bc(s, d, 0, 0.3, 2.2, 0.3, CON); for (const e of [-0.5, 0, 0.5]) k.c(s, d + e, k.alto(s, d) + 2.4, 0.13, 1.5, 0x7a5a4a); k.bc(s, d, 2.2, 0.3, 0.2, 1.5, MET); }     // isoladores em pedestal
  for (const s of [548, 580, 612]) { k.bc(s, -51, 0, 6, 0.4, 5, CON); k.bc(s, -51, 0.4, 4.4, 3, 2.8, 0x8a9290); for (let i = 0; i < 7; i++) for (const e of [-1.9, 1.9]) k.bc(s - 1.8 + i * 0.6, -51 + e, 0.8, 0.1, 2.3, 0.8, 0x7a8280); for (const e of [-1.2, 0, 1.2]) k.c(s + e, -51, k.alto(s, -51) + 3.4, 0.14, 1.4, 0x7a4a3a); k.bloco(s, -51, 6, 5); }     // transformadores
  trelica(k, 653, -55, 42, 2.6, 0.5, [VM, BR]);
}
function ame(k) {
  totem(k, 702, 8.6, 1.5, 6.3, 0x2a5aa8, 'AME'); guarda(k, 718, 6, 0xe0e0dc);
}
function portal(k, s, d, L, h, hex, txt, fg, tela) {                                                 // pórtico de escola: duas colunas, viga com nome e portão
  for (const e of [-1, 1]) { k.bc(s + e * (L / 2 - 0.25), d, 0, 0.5, h, 0.7, hex); k.bloco(s + e * (L / 2 - 0.25), d, 0.5, 0.7); } k.bc(s, d, h - 0.7, L + 0.3, 0.75, 0.9, hex); if (txt) k.f(s, d + 0.45).s(txt, 0, k.alto(s, d) + h - 0.32, 0.04, L * 0.94, 0.46, '#' + hex.toString(16).padStart(6, '0'), fg);
  const n = Math.round((L - 1) / 0.2); for (let i = 0; i < n; i++) k.bc(s - (L - 1) / 2 + (i + 0.5) * 0.2, d, 0.1, 0.05, h - 0.95, 0.05, tela); for (const y of [0.3, h - 1.1]) k.bc(s, d, y, L - 1, 0.07, 0.06, tela); k.parede(s - L / 2, d, s + L / 2, d);
}
function escolas(k) { portal(k, 809, -11.2, 4.6, 3, AZ, '', '#fff', 0x3a9ab8); portal(k, 877, -11.2, 6.4, 3.1, 0x8ac0e4, 'E.E. JOÃO CURSINO', '#24409a', 0x2a72d0); }
function unesp(k) {
  k.bc(836, 20, 0, 1.6, 6.5, 1.6, CON); k.c(836, 20, k.alto(836, 20) + 6.5, 1.5, 2.6, 0x3a7ac8); k.bloco(836, 20, 1.8, 1.8); abrigo(k, 905, 911, 5.2);
  banca(k, 959.8, 6.2, 3.6, 2.6, 0x2a62b8, 'BANCA UNIVERSITÁRIA', '#f4f4f1');
}
function brises(k) {                                                                                  // fachada curva da UNESP: lâminas cinza em três andares
  const q = [[881.4, 19.5], [893.9, 19.9], [906.4, 22.7], [913.6, 25.5], [920.7, 29.2], [925.7, 34.1], [930.5, 40.5], [934.9, 47.9], [938.7, 55.9], [940.7, 63.4], [941.9, 71.4]].map(([s, d], i, a) => { const [p, n] = [a[Math.max(0, i - 1)], a[Math.min(a.length - 1, i + 1)]], u = n[0] - p[0], v = n[1] - p[1], l = Math.hypot(u, v); return [s + v / l * 0.22, d - u / l * 0.22]; }), y = Math.max(...q.map(p => k.alto(...p)));
  for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], v = (h, e, hex, l) => k.viga([...a, y + h], [...b, y + h], e, hex, l); for (const f of [0.6, 4.4, 8.2]) { v(f, 0.6, 0xc8c8c4, 0.5); for (let j = 0; j < 9; j++) v(f + 0.7 + j * 0.34, 0.09, 0x8a9094, 0.36); } v(11.7, 0.7, 0xc8c8c4, 0.5); }
  for (const p of q) k.bc(...p, 0, 0.34, 11.9, 0.4, 0xa8acac);
}
function hotel(k) { for (const [i, c] of [[0, 0x2f8a4a], [1, BR], [2, VM]]) { const s = 1147 + i * 1.7, y = k.alto(s, 11); k.c(s, 11, y, 0.05, 7, MET); k.bc(s + 0.65, 11, 5.7, 1.2, 0.85, 0.05, c); } }
function cedin(k) {
  const y = k.alto(1109, -20); k.c(1109, -20, y, 2.9, 14, AM); k.c(1109, -20, y + 14, 3.1, 0.4, 0xd8a828); for (const h of [3.4, 6.8, 10.2]) k.c(1109, -20, y + h, 2.95, 0.14, 0xd8a828); for (let i = 0; i < 4; i++) k.bc(1109, -17.1, 2 + i * 3, 0.9, 1.1, 0.2, 0x4a5a62); k.bloco(1109, -20, 5, 5);     // caixa-d'água amarela
  portal(k, 1122.2, -11.4, 5.2, 2.9, 0x3a7ac8, 'CEDIN HELENA VAZ', '#f4f4f1', AZ);
}
function becker(k) {
  for (const [s, d] of [[1294, -10], [1297, -10], [1323, -11], [1350, -11], [1360, -12], [1308, -13], [1338, -13]]) banco(k, s, d);
  for (const e of [-1.2, 1.2]) k.bc(1335 + e, -9, 0, 0.1, 2.8, 0.1, MET); k.bc(1335, -9, 1.7, 2.8, 1.1, 0.08, AZ); k.f(1335, -8.94).s('JUSTIÇA ELEITORAL', 0, k.alto(1335, -9) + 2.25, 0.05, 2.6, 0.5, '#2a62b8', '#f4f4f1');
  k.bc(1387.5, -13, 0, 4.6, 2.1, 1.7, 0xa0a4a2); k.bc(1387.5, -13, 2.1, 4.9, 0.12, 2, 0x8a8e8c); for (let i = 0; i < 4; i++) k.bc(1385.9 + i * 1.07, -12.1, 0.2, 0.9, 1.7, 0.06, 0x8e9290); k.bloco(1387.5, -13, 4.6, 1.7);
}
function hyundai(k) {
  k.bc(1444.8, 15.4, 0, 0.6, 8, 2, 0xc8cccc); k.bc(1444.8, 15.4, 6.2, 0.7, 1.8, 2.2, 0x2448a8); for (const r of ['N', 'S']) k.f(1444.8, 15.4, r).s('HYUNDAI', 0, k.alto(1444.8, 15.4) + 7, 0.4, 1.9, 0.45, '#2448a8', '#f4f4f1'); k.bloco(1444.8, 15.4, 0.6, 2);
}
function norte(k) {
  banca(k, 1539, 6.4, 4, 2.6, 0x2a9a98, '', '', 0xe8803a); abrigo(k, 1559, 1565, 5.2);
  for (const e of [-1.1, 1.1]) k.bc(1586 + e, 10, 0, 0.1, 2.7, 0.1, MET); k.bc(1586, 10, 1.6, 2.5, 1.1, 0.08, AZ); k.f(1586, 9.94).s('JUSTIÇA ELEITORAL', 0, k.alto(1586, 10) + 2.4, 0.05, 2.3, 0.36, '#2a62b8', '#f4f4f1'); k.f(1586, 9.94).s('CEJUSC', 0, k.alto(1586, 10) + 1.95, 0.05, 1.5, 0.36, '#2a62b8', '#f4f4f1');
}

export function addLongo(scene, world) {
  for (const [fn, s, d, L] of [[sul, 45, 18, 420], [servidor, 142, -18, 320], [k => abrigo(k, 183.5, 187.6, 5), 185, 6, 260], [k => { abrigo(k, 430.6, 440, 5.6); banca(k, 420, 6, 5, 2.2, 0xe8e6e0, 'TRAILLER AVENIDA', '#2a7a3c', 0x2f8a4a); }, 430, 6, 300], [subestacao, 590, -34, 700], [k => { ame(k); abrigo(k, 691, 700, 5.4); }, 704, 7, 320], [escolas, 843, -11, 360], [unesp, 895, 10, 420], [brises, 915, 30, 420], [hotel, 1149, 11, 300], [cedin, 1114, -16, 480], [becker, 1338, -11, 300], [hyundai, 1444.8, 15.4, 360], [norte, 1562, 7, 300]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
