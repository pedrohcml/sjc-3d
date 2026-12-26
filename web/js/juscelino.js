// Av. Pres. Juscelino Kubitschek: abrigos de ônibus, muro ondulado da praça, totens, placas da Via Cambuí, caixa-d'água da Sabesp, tanque do hospital, escadão e barreiras.
// Medidas do Street View (ago a dez/2025) e do satélite de 2026. s = metros da R. Santos Dumont para a Dutra, d = distância do eixo (lado sul +, lado norte -). Os prédios ficam em tools/vias/jk.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { abrigo, banco, totem } from './guilhermino.js';
import { marco, preco } from './cidadejardim.js';

const { rua, local } = via([[673.8,-1293.9],[738.2,-1380.3],[763.8,-1407.5],[857.8,-1531.2],[898.1,-1597.5],[905.3,-1611.1],[912.0,-1626.1],[916.2,-1640.2],[917.4,-1648.0],[918.3,-1657.2],[918.3,-1667.2],[914.0,-1710.7],[903.0,-1779.2],[901.2,-1809.1],[901.8,-1822.9],[905.3,-1851.7],[910.2,-1878.9],[914.1,-1893.7],[922.8,-1920.7],[932.9,-1942.4],[944.1,-1958.5],[1038.5,-2079.7],[1063.3,-2095.7],[1091.9,-2109.1],[1095.9,-2113.1],[1165.7,-2125.3],[1232.9,-2132.8],[1287.1,-2130.0],[1335.3,-2124.4],[1357.2,-2116.0],[1385.6,-2098.9],[1393.7,-2091.1],[1401.7,-2081.9],[1439.3,-2024.4],[1523.6,-1866.9],[1534.1,-1852.0],[1555.4,-1827.8],[1642.6,-1740.9],[1668.5,-1716.2],[1695.0,-1693.1],[1718.8,-1684.1],[1732.3,-1680.6],[1755.0,-1677.9],[1772.1,-1677.1],[1786.0,-1677.4],[1802.0,-1679.4],[1830.6,-1684.7],[1903.3,-1703.6],[1939.1,-1713.7],[1978.0,-1725.3],[2014.2,-1738.7],[2027.8,-1742.6],[2078.1,-1760.1],[2092.8,-1764.2],[2124.9,-1770.2],[2145.2,-1776.0],[2178.2,-1789.8],[2227.0,-1819.0],[2327.2,-1880.5],[2340.3,-1889.5],[2390.5,-1920.9],[2621.2,-2064.1],[2717.9,-2121.9],[2767.7,-2153.8],[2811.2,-2183.1],[2836.7,-2192.0],[2849.3,-2195.2],[2883.6,-2189.0],[2927.0,-2185.4],[2969.0,-2184.3],[3196.7,-2171.2],[3224.7,-2168.7],[3424.3,-2136.7],[3458.2,-2135.7],[3477.3,-2139.4],[3497.0,-2146.3],[3582.6,-2192.7],[3609.7,-2203.2],[3730.6,-2230.4],[3788.8,-2242.7],[3824.5,-2252.7],[3839.3,-2260.4],[3858.6,-2275.1],[3875.2,-2295.2],[3929.4,-2383.5],[3947.2,-2402.9],[3968.9,-2423.6],[3982.4,-2439.9],[3982.0,-2439.8]]);
const PR = 0x26282b, BR = 0xf3f4f2, MET = 0x9a9ea0, VD = 0x2f6a4a, AM = 0xe8c030, CON = 0xb4b2aa, AZC = 0x8ac0e0, VM = 0xc8302a;
const poste2 = (k, s, d, w, y, h, hex, txt, fg) => { for (const e of [-1, 1]) k.bc(s, d + e * w * 0.42, 0, 0.1, y + h, 0.1, MET); k.bc(s, d, y, 0.08, h, w, hex); for (const r of ['N', 'S']) txt.forEach((t, i) => k.f(s, d, r).s(t, 0, y - 0.18 + h - (i + 0.5) * h / txt.length, 0.08, w * 0.94, h / txt.length * 0.82, '#' + hex.toString(16).padStart(6, '0'), fg)); };   // placa de dois postes

function praca(k) {                                                                                             // muro amarelo ondulado, orelhões e corrimão da escada
  for (const [a, z, m, r, h] of [[558, 594, 10.4, 0.55, 0.55], [611, 699, 8.8, 0.25, 0.95]]) { const o = s => -(m + r * Math.sin((s - 558) / 2.6)); for (let s = a; s < z; s += 1.1) k.fita(s, o(s), s + 1.1, o(s + 1.1), -0.1, h, 0.3, 0xe0b440); }
  for (const [s, c] of [[571, 0xe8782c], [573, 0x8a8e92]]) { const y = k.alto(s, -11.6); k.c(s, -11.6, y, 0.06, 1.5, MET); k.c(s, -11.6, y + 1.2, 0.42, 0.75, c); }
  for (const s of [607.2, 609.4]) { for (const d of [-10.6, -12.8]) k.bc(s, d, 0, 0.06, 1, 0.06, VD); k.viga([s, -10.6, k.alto(s, -10.6) + 1], [s, -12.8, k.alto(s, -12.8) + 1], 0.06, VD); }
  banco(k, 580, -11); { const g = { ...k, bc: (s, d, y, ...r) => k.bc(s, d, y + 0.7, ...r) }; for (const s of [620, 652, 684]) banco(g, s, -11); } for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) { const t = j * 1.05, s = 700.5 + i * 1.2, d = -11 - i % 2; k.bc(s + Math.cos(t) * 0.25, d + Math.sin(t) * 0.25, 0, 0.12, 0.7, 0.12, 0x6a8a5a); }
}
function autoshopping(k) {
  { const y = k.alto(985, -24); k.c(985, -24, y, 0.5, 5.4, 0xe8702a); k.c(985, -24, y + 5.4, 0.36, 0.5, 0xd86020); }                                                                    // inflável laranja
  k.bc(1124, -34, 4.2, 26, 0.5, 13, 0xe8702a); k.bc(1124, -34, 4.7, 26.4, 0.35, 13.4, BR); for (const e of [-9, 0, 9]) for (const g of [-4, 4]) k.bc(1124 + e, -34 + g, 0, 0.4, 4.3, 0.4, 0xd8dadc);     // posto de teto laranja
  { const y = k.alto(1060, -26); k.c(1060, -26, y, 0.09, 11, 0xd8dadc); k.bc(1061.4, -26, 9, 2.6, 1.8, 0.05, 0x2f9a4a); k.bc(1061.4, -26, 9.4, 1.5, 1, 0.08, 0xf0d030); k.c(1061.4, -26, y + 9.6, 0.34, 0.6, 0x24489a); }
}
function havan(k) { marco(k, 1164, 9.4, 1.8, 4.6, 0x2f7a3a, ['SUBWAY'], '#f0d030', 2.4); { const y = k.alto(1092, 26.8); k.c(1092, 26.8, y, 0.16, 16, 0xd8dadc); k.bc(1094.4, 26.8, 12.6, 4.6, 3.2, 0.06, 0x2f9a4a); k.bc(1094.4, 26.8, 13.3, 2.8, 1.8, 0.09, 0xf0d030); }
  abrigo(k, 1190, 1195, 7.6, VD); abrigo(k, 1196, 1201, 7.6, VD); }
function atacadao(k) { abrigo(k, 1252, 1259.6, -7, VD); abrigo(k, 1260.4, 1268, -7, VD); for (const s of [1211, 1219]) { k.bc(s, -38, 0, 1, 3.6, 1, 0xa8583a); k.bloco(s, -38, 1, 1); } marco(k, 1224, -37, 2.4, 6.4, 0xe8762a, ['ATACADÃO']); }
function grade(k) { for (const y of [0.45, 0.8]) for (let s = 1485; s < 1505; s += 2.5) k.fita(s, 6.6, s + 2.5, 6.6, y, 0.16, 0.07, 0x9a9ea2); for (let s = 1485; s <= 1505; s += 2.5) k.bc(s, 6.7, 0, 0.12, 1, 0.12, 0x8a8e92); k.parede(1485, 6.6, 1505, 6.6);
  for (const [d, h] of [[-15.6, 0.8], [-17, 1.9]]) for (let i = 0; i < 14; i++) k.bc(1488 + i * 2, d, -0.2, 1.94, h + 0.2, 1.2, i % 2 ? 0x9a968a : 0x8e8a7e); }                                                // gabiões
function cambui(k) {
  poste2(k, 1765, 10.2, 3, 2, 1.7, AM, ['ALTERNATIVA', 'R. de Janeiro →'], '#1f5a34'); poste2(k, 1812, 7.4, 3.2, 2.4, 2.2, 0x1f7a4a, ['Via Cambuí', 'Z. Sudeste', 'Aeroporto', 'Tamoios'], '#f4f4f1');
  for (const s of [1888, 1894, 1900, 1906, 1912, 1918]) { const y = k.alto(s, 13.7); k.c(s, 13.7, y, 0.36, 0.7, 0x3f7a34); k.c(s, 13.7, y + 0.8, 0.28, 0.5, 0x4a8a3c); k.c(s, 13.7, y + 1.35, 0.18, 0.4, 0x4a8a3c); }      // topiaria na frente do muro branco
}
function integracao(k) {
  poste2(k, 1997, 15, 4, 1.6, 2.6, 0xe8c030, ['PRAÇA PAPA', 'PAULO VI'], '#24489a'); abrigo(k, 1959, 1965, -17, BR); abrigo(k, 2195, 2201, -17, BR); for (const s of [1945, 1968, 1991]) { const y = k.alto(s, 13.2); k.c(s, 13.2, y, 0.07, 4.4, PR); k.c(s, 13.2, y + 4.4, 0.24, 0.4, 0xf0ecd8); }
  for (let s = 2096; s < 2124; s += 3) k.fita(s, 7.2, Math.min(2124, s + 3), 7.2, -0.1, 0.5, 0.4, AM);
  marco(k, 1985, -30.6, 1.4, 3.4, 0xe8782c, ['P']);
}
function burger(k) {
  marco(k, 2209, 11, 2.2, 6, 0xb8322a, ['BURGER', 'KING', 'DRIVE', 'THRU'], '#f4e8d0'); marco(k, 2256, 9.4, 1.8, 5.4, 0x24386a, ['6832'], '#f0c830'); for (const e of [-2, 2]) k.bc(2200 + e, 12, 0, 0.3, 3.2, 0.3, VM); k.bc(2200, 12, 3.2, 4.6, 0.6, 0.4, VM); k.f(2200, 12.2).s('DRIVE-THRU', 0, 3.32, 0.3, 4, 0.44, '#c8302a', '#f4f4f1');
  marco(k, 2191, 8.6, 1.6, 4.2, 0x1c1c1e, ['ELITE'], '#c8302a');
}
function conde(k) { marco(k, 2365.6, 7.4, 1.6, 4.8, 0xe04a28, ['FARMA', 'CONDE'], '#f4f4f1'); marco(k, 2437.6, 7, 2.4, 1, AM, ['TRANSPORTES', '(12) 99742-4718'], '#26282b', 3.4);
  for (const s of [2347, 2352, 2357, 2362, 2367]) { const y = k.alto(s, -32); k.c(s, -32, y, 0.06, 8, 0xd8dadc); } }
function vermelho(k) {                                                                                          // carro vermelho no poste de treliça da autoescola e coreto do bar
  const y = k.alto(2497, 7.6); for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) k.c(2497 + a, 7.6 + b, y, 0.04, 4.6, VM); for (let i = 0; i < 9; i++) k.bc(2497, 7.6, 0.4 + i * 0.5, 0.64, 0.05, 0.64, VM);
  k.bc(2497, 7.6, 4.9, 3.4, 0.6, 1.5, 0xd02c28); k.bc(2496.8, 7.6, 5.5, 1.8, 0.5, 1.3, 0x3a4248); for (const e of [-1.1, 1.1]) for (const g of [-0.7, 0.7]) k.bc(2497 + e, 7.6 + g, 4.7, 0.6, 0.5, 0.2, PR); k.bloco(2497, 7.6, 0.8, 0.8);
  marco(k, 2591, 8.6, 2, 5.6, 0x1f8a4a, ['BR', 'PETROBRAS'], '#f0d030');
}
function sabesp(k) {                                                                                            // caixa-d'água: tanque branco sobre pernas azuis, com escada em zigue-zague
  const s = 2705, d = 27, y = k.alto(s, d); for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; k.c(s + Math.cos(t) * 4.6, d + Math.sin(t) * 4.6, y, 0.3, 19, AZC); } k.c(s, d, y, 0.8, 19, 0xd8e4ec);
  for (const h of [6, 12, 18]) for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4, q = t + Math.PI / 4; k.viga([s + Math.cos(t) * 4.6, d + Math.sin(t) * 4.6, y + h], [s + Math.cos(q) * 4.6, d + Math.sin(q) * 4.6, y + h], 0.2, AZC); }
  for (let i = 0; i < 6; i++) { const e = i % 2 ? 1 : -1; k.viga([s - 2.6 * e, d - 5.2, y + i * 3], [s + 2.6 * e, d - 5.2, y + i * 3 + 3], 0.14, 0xe8a030, 0.8); }
  k.c(s, d, y + 19, 5.6, 0.5, 0xd8dcde); k.c(s, d, y + 19.5, 5.4, 7, 0xf4f6f6); k.c(s, d, y + 26.5, 4.2, 0.6, 0xe4e8ea); k.c(s, d, y + 27.1, 2.2, 0.5, 0xd8dcde); k.c(s, d, y + 22, 5.45, 0.5, 0x4a9ad0);
  for (const r of [undefined, 'N', 'S']) k.f(s - (r === 'N' ? 5.4 : r === 'S' ? -5.4 : 0), r ? d : d - 5.4, r).s('sabesp', 0, 23.4, 0.12, 5, 1.3, '#f4f6f6', '#2a78c0'); k.bloco(s, d, 10, 10);
  k.bc(2690, 20, 0, 9, 3.4, 6, 0xf2f4f4); k.bc(2690, 20, 3.4, 9.4, 0.3, 6.4, 0x9a9ea2); k.bc(2690, 20, 0, 9.06, 1, 6.06, 0x7ab0d8); k.bloco(2690, 20, 9, 6);
}
function hospital(k) {
  { const s = 2857.8, d = -32, y = k.alto(s, d); k.c(s, d, y, 1.7, 11.4, BR); k.c(s, d, y + 11.4, 1.3, 0.6, 0xe0e4e6); k.f(s, d + 1.7).s('Air Liquide', 0, 8.4, 0.12, 2.6, 0.8, '#f3f4f2', '#24489a'); k.bloco(s, d, 3.4, 3.4); }
  abrigo(k, 2768, 2773.8, 7.4, VD); abrigo(k, 2774.4, 2780, 7.4, VD); abrigo(k, 2818, 2824, -14.6, BR); marco(k, 2921, -18.6, 1.6, 4.3, BR, ['SAMU 192', 'Entrada', 'Ambulâncias'], '#c8302a');
}
function vila(k) {                                                                                              // Praça Aida Monteiro de Castro Veloso e comércio da Vila Industrial
  for (const [s, d] of [[3036, -17], [3052, -21], [3066, -16]]) banco(k, s, d); { const s = 3115, d = -25; k.bc(s, d, 0, 4, 2.7, 2.6, 0x3aa8a8); k.bc(s, d, 2.7, 4.4, 0.4, 3, 0x2458a8); k.f(s, d + 1.35).s('BANCA VILA INDUSTRIAL', 0, 2.72, 0.12, 3.8, 0.3, '#2458a8', '#f4f4f1'); k.bloco(s, d, 4, 2.6); }
  abrigo(k, 3236.6, 3242, -11.2, VD); { const s = 3225.5, d = 8.4; for (const e of [-1.8, 1.8]) k.bc(s + e, d, 0, 0.12, 2.6, 0.12, VD); k.viga([s, d - 1, k.alto(s, d) + 2.9], [s, d + 1.2, k.alto(s, d) + 2.4], 0.1, 0x3f8a5a, 4.2); }
}
function shell(k) { preco(k, 3467.4, 7.4, 2.6, 5.8, BR, 'Shell', ['3,69', '5,59']); preco(k, 3512, 8.8, 2, 5, 0xc8302a, 'SHELL', ['3,69', '5,59']); abrigo(k, 3496, 3500.6, -14.4, VD); abrigo(k, 3501.2, 3505.8, -14.4, VD);
  { const s = 3632, d = 22, y = k.alto(s, d); k.c(s, d, y, 2.2, 8, BR); k.c(s, d, y + 8, 1.6, 0.4, 0xd8dadc); k.bloco(s, d, 4.4, 4.4); } k.f(3564.4, 7.4).s('REMMETAIS', 0, 2.7, 0.3, 7, 0.9, '#f0c428', '#c8262c'); k.f(3564.4, 7.4).s('RECICLAGEM · COBRE · INOX · FERRO', 0, 1.8, 0.3, 7, 0.5, '#f0c428', '#26282b');
  for (let i = 0; i < 6; i++) k.bc(3541 + i * 2.4, -18.5, 0, 1.4, 0.6, 0.5, i % 2 ? AM : 0xd8d8d2); }
function escadao(k) {                                                                                           // caminho do Escadão: degraus que acompanham o morro, com corrimão cinza dos dois lados
  const C = [[4027.2, -14.5], [4043, -46.9], [4058.8, -76.8]], p = t => { const i = Math.min(1, Math.floor(t * 2)), f = t * 2 - i; return C[i].map((a, j) => a + (C[i + 1][j] - a) * f); }, N = 74; let ant;
  for (let i = 0; i <= N; i++) { const [s, d] = p(i / N); k.bc(s, d, -0.4, 2.6, 0.58, 1.1, i % 2 ? 0xb8b6ae : 0xaeaca4); if (i % 6 === 0) { for (const e of [-1.35, 1.35]) { k.bc(s + e, d, 0, 0.07, 1.1, 0.07, MET); if (ant) k.viga([ant[0] + e, ant[1], k.alto(...ant) + 1.1], [s + e, d, k.alto(s, d) + 1.1], 0.06, MET); } ant = [s, d]; } }
  preco(k, 4012.6, 9, 2.4, 3.6, BR, 'Ipiranga', ['3,27']); abrigo(k, 3941.4, 3946.2, -18, VD); abrigo(k, 3946.8, 3951.6, -18, VD); banco(k, 4146, 14); for (let i = 0; i < 12; i++) k.bc(3976 + i * 2.6, -15.4, 0, 0.18, 0.7, 0.18, 0xa89a84);
}

export function addJuscelino(scene, world) {
  for (const [fn, s, d, L] of [[praca, 630, -11, 300], [autoshopping, 1040, -24, 380], [havan, 1150, 12, 420], [atacadao, 1240, -22, 360], [grade, 1500, 0, 300], [cambui, 1840, 9, 320], [integracao, 2050, 0, 360], [burger, 2215, 10, 340], [conde, 2390, 0, 340], [vermelho, 2530, 8, 320], [sabesp, 2705, 24, 600], [hospital, 2850, -10, 380], [vila, 3140, -10, 340], [shell, 3550, 0, 360], [escadao, 4030, -20, 400]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
