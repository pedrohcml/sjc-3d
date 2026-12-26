// Av. Cidade Jardim: abrigos, bancos, a praça com academia e quadra de areia, caixa d'água, copo gigante do Emborachado, totens de posto e de loja, toldos em arco das portarias, letreiros pintados em muro e a trilha da faixa verde.
// Medidas do Street View (2017 a 2025). s = metros da Rod. Pres. Dutra (Vale Sul) para a Av. Andrômeda, d = distância do eixo (lado oeste +, lado leste -). Os prédios ficam em tools/vias/cj.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { abrigo, banco } from './guilhermino.js';

const { rua, local } = via([[-1272.6,1522.2],[-1209.8,1580.7],[-1166.9,1624.8],[-1135.8,1655.4],[-988.2,1797.5],[-960.7,1824.8],[-887.2,1901.6],[-867.5,1921.0],[-778.4,2005.4],[-735.8,2049.5],[-650.1,2132.3],[-518.0,2262.8],[-492.5,2286.7],[-465.7,2313.1],[-441.7,2336.9],[-345.8,2436.6],[-290.5,2490.6],[-261.9,2526.5],[-232.4,2560.9],[-205.8,2596.4],[-174.3,2644.9],[-160.1,2670.1],[-138.5,2713.4],[-122.8,2743.3],[-104.9,2782.7],[-77.6,2856.9],[-58.0,2926.7],[-50.0,2953.0],[-40.2,2994.6],[-31.3,3051.2],[-24.7,3134.4],[-25.8,3233.4],[-24.9,3256.5],[-25.0,3275.5],[-30.3,3340.8],[-32.6,3398.6],[-46.8,3669.2],[-50.5,3721.5],[-56.9,3791.2],[-64.9,3915.0],[-80.0,4102.8],[-95.7,4214.4],[-130.4,4409.5],[-162.9,4543.2],[-213.1,4704.2],[-250.4,4816.5],[-258.4,4839.0],[-325.6,4997.2],[-347.2,5044.0],[-390.0,5131.0],[-408.0,5161.3],[-424.8,5185.8],[-452.3,5229.3],[-455.6,5232.7],[-458.4,5234.2],[-461.2,5234.6],[-475.5,5234.1]]);
const PR = 0x26282b, MET = 0x9a9ea0, BR = 0xf3f4f2, VM = 0xc8302a, CON = 0xb4b2aa, AZ = 0x2a62b8, VD = 0x2f7a4a, AM = 0xf0c03a;
const hx = c => '#' + c.toString(16).padStart(6, '0');
export function marco(k, s, d, w, h, hex, linhas, fg = '#f4f4f1', y0 = 0) {                                            // totem com linhas de texto nas duas faces
  k.bc(s, d, y0, 0.3, h, w, hex); if (y0) k.bc(s, d, 0, 0.2, y0, 0.2, MET); k.bloco(s, d, 0.3, w); const y = y0 - 0.18;   // o quadro k.f já nasce no chão do ponto (+0,3)
  for (const r of ['N', 'S']) linhas.forEach((t, i) => k.f(s, d, r).s(t, 0, y + h - 0.25 - (i + 0.5) * Math.min(0.9, (h - 0.4) / linhas.length), 0.17, w * 0.92, Math.min(0.6, (h - 0.4) / linhas.length * 0.8), hx(hex), fg));
}
export const letra = (k, s, d, y, w, h, t, bg, fg) => k.f(s, d).s(t, 0, -0.18 + y, 0.12, w, h, bg, fg);        // letreiro pintado no muro, virado para a avenida
function toldo(k, s, d0, d1, w = 3, hex = 0x4a4e52) {                                                          // túnel em arco da portaria até a calçada
  const m = (d0 + d1) / 2, l = Math.abs(d1 - d0), n = 6; for (const e of [-1, 1]) for (const d of [d0, d1]) k.c(s + e * w * 0.46, d, k.alto(s, d), 0.06, 2.4, PR);
  for (let i = 0; i < n; i++) { const p = t => [s - w / 2 + w * t, m, k.alto(s, m) + 2.35 + Math.sin(Math.PI * t) * 0.7]; k.viga(p(i / n), p((i + 1) / n), 0.07, hex, l); }
}
function trilha(k, a, z, d, w = 2, hex = 0xb8b2a6) { for (let s = a; s < z; s += 2.4) k.fita(s, d, s + 2.4, d, -0.02, 0.18, w, hex); }
function poste(k, s, d, h = 7, dupla) { const y = k.alto(s, d); k.c(s, d, y, 0.09, h, 0x3a5a48); for (const e of dupla ? [-1, 1] : [1]) { k.bc(s + e * 0.6, d, h - 0.1, 1.2, 0.1, 0.12, 0x3a5a48); k.bc(s + e * 1.2, d, h - 0.18, 0.7, 0.12, 0.3, 0xe8e4d0); } }
function vaso(k, s, d) { const y = k.alto(s, d); k.c(s, d, y, 0.75, 0.5, 0xd4d0c4); k.c(s, d, y + 0.5, 0.5, 0.6, 0x4a7a3a); k.bloco(s, d, 1.3, 1.3); }
export function preco(k, s, d, w, h, hex, nome, P) {                                                                  // totem de preço: nome em cima, valores em painel escuro
  marco(k, s, d, w, h, hex, []); const y = -0.18; for (const r of ['N', 'S']) { const f = k.f(s, d, r); f.s(nome, 0, y + h - 0.8, 0.17, w * 0.9, 0.7, hx(hex), hex === BR ? '#c8302a' : '#f4f4f1'); P.forEach((t, i) => f.s(t, 0, y + h - 2 - i * 1.05, 0.18, w * 0.86, 0.85, '#1c1e20', '#f4f4f1')); }
}
function ibis(k) {
  marco(k, 96, -24.6, 1.8, 2, 0xc83040, ['ibis'], '#f4f4f1', 3); for (const s of [104, 110, 115, 120]) { const y = k.alto(s, -21.4); k.c(s, -21.4, y, 0.18, 0.12, PR); k.c(s, -21.4, y, 0.05, 1, PR); } for (const [a, b] of [[104, 110], [110, 115], [115, 120]]) k.viga([a, -21.4, k.alto(a, -21.4) + 0.85], [b, -21.4, k.alto(b, -21.4) + 0.85], 0.03, PR);
  letra(k, 146, -23.2, 1.5, 16, 1.4, 'CAPRICHO VEÍCULOS 2139', '#b4b2aa', '#7a7c7a'); letra(k, 278, -22.7, 1.5, 22, 1.5, 'CAPRICHO VEÍCULOS 2139', '#c8c6be', '#5a5c5a');
}
function vituzzo(k) {
  letra(k, 642, 17.2, 1.6, 12, 0.8, 'MVITUZZO.COM.BR/WONDER', '#5a2a8a', '#f4f4f1'); letra(k, 656.6, 17.2, 1.6, 11, 0.7, 'ATENDIMENTO NO PQ. INDUSTRIAL', '#2a5ab0', '#f4f4f1'); letra(k, 683, 17.2, 1.6, 12, 0.8, '99714-0093', '#5a2a8a', '#f4f4f1');
  letra(k, 609, -24.1, 1.5, 6.4, 1, 'SATÉLITE', '#7a7e84', '#2a4a9a'); letra(k, 608.6, -24.1, 0.7, 3, 0.7, '631', '#7a7e84', '#e8b83a'); for (const [s, y, c] of [[614, 1.7, 0xc83a4a], [615.2, 1.7, AM], [614, 0.9, 0x2a5ab0], [615.2, 0.9, 0x3a3e42]]) k.bc(s, -24.1, y, 1.1, 0.75, 0.08, c);
  k.bc(629.4, -24.2, 1.6, 3.6, 1.5, 0.1, 0xe8d84a); letra(k, 629.4, -24.1, 2.6, 3.4, 0.5, 'MH MÁQUINAS E EQUIPAMENTOS', '#e8d84a', '#26282b'); letra(k, 629.4, -24.1, 2, 3.4, 0.4, 'ASSISTÊNCIA TÉCNICA KÄRCHER', '#26282b', '#e8d84a');
}
function jacarandas(k) { trilha(k, 777, 852, 7, 1.8); abrigo(k, 802, 806.4, 8.8, VD); banco(k, 811, 9.4); poste(k, 826, 9.4, 7, true); }
function emborachado(k) {
  abrigo(k, 970, 974.4, 8.6, VD);
  preco(k, 1033, 10.6, 1.5, 6, AM, 'POSTO', ['3,69', '5,49', '5,99']);
  { const s = 1055, d = 11.6, y = k.alto(s, d); k.c(s, d, y, 0.7, 0.5, 0xd8a01e); k.c(s, d, y + 0.5, 0.8, 0.9, AM); k.c(s, d, y + 1.4, 0.92, 1, AM); k.c(s, d, y + 2.4, 1.04, 0.24, BR); k.c(s, d, y + 2.6, 0.7, 0.4, 0xf4f0e0); k.bloco(s, d, 1.6, 1.6); letra(k, s, 10.7, 1.5, 1.4, 0.5, 'EMBORACHADO', '#f0c03a', '#26282b'); }
  { const s = 1058.6, d = 11.4, y = -0.18; k.c(s, d, y, 0.1, 5, PR); k.bc(s, d, 4.4, 0.2, 1.9, 1.3, PR); k.bc(s, d, 4.7, 0.22, 1.3, 1.9, PR); for (const r of ['N', 'S']) k.f(s, d, r).s('Emborachado', 0, y + 5.35, 0.14, 1.7, 0.6, '#26282b', '#f0c03a'); }
  preco(k, 1097.4, 10.8, 1.6, 6.4, 0x1f7a4a, 'PETROBRAS', ['3,89', '5,79', '5,99']);
  abrigo(k, 1324, 1328.4, -20.6, VD);
}
function satelite(k) {
  letra(k, 1155.2, -21.2, 3.7, 6.2, 0.8, 'Arena ESCOLA DE MÚSICA', '#e8eaec', '#3a3e44'); letra(k, 1155.2, -21.2, 2.95, 6, 0.5, '98852-3672 / 3346-2050', '#e8eaec', '#3a3e44'); k.bc(1155.2, -21.4, 2.6, 6.6, 1.7, 0.16, 0xe8eaec); for (const s of [1152.1, 1158.3]) k.bc(s, -21.4, 0, 0.2, 2.7, 0.2, 0xe8eaec); k.bc(1155.2, -21.3, 0, 6.2, 0.7, 0.05, 0x3a4a6a);
  k.c(1441.2, -22, k.alto(1441.2, -22), 0.08, 4, MET); marco(k, 1441.2, -22.2, 1.9, 1.5, 0xc8e0e8, ['LAVANDERIA', '99232-5621'], '#2a5a6a', 3.4);
}
function mata(k) { for (let s = 1522; s < 1645; s += 6) k.bc(s, -19, 0, 0.16, 1.1, 0.16, 0x8a8278); marco(k, 1561.4, -19.6, 0.9, 2, 0x5a8ac8, ['ÁREA', 'VERDE'], '#f4f4f1', 0.3); }
function itaipu(k) {
  abrigo(k, 1764.6, 1769, -23.4, VD); { const d = -27.6; k.bc(1765, d, 3, 13, 4.6, 0.3, 0x4a3a4a); for (const s of [1760, 1765, 1770]) k.bc(s, d - 0.3, 0, 0.2, 3.2, 0.2, MET); letra(k, 1762.4, d + 0.1, 6, 7, 0.9, 'ZERO ADIÇÃO', '#4a3a4a', '#f4f4f1'); letra(k, 1762.4, d + 0.1, 5, 7, 0.9, 'DE AÇÚCARES', '#4a3a4a', '#f4f4f1'); k.bc(1769.4, d + 0.18, 3.2, 3.6, 4.2, 0.06, 0xc8602a); }
  marco(k, 1866.6, 10, 1.3, 3, 0x3a8ad0, ['HOT CAR', 'PNEUS'], '#f4f4f1', 1);
}
function plazas(k) {
  k.bc(2183.6, 10.6, 3.5, 6, 1.4, 0.2, 0xeceee8); letra(k, 2183.6, 10.4, 4.2, 5.6, 0.8, 'Ponto de Orvalho', '#eceee8', '#3a7a9a');
  marco(k, 2217.6, 10.4, 1.4, 6.6, 0x3a4a5a, ['GRUPO', 'CARRARA']); marco(k, 2289.6, 10.6, 1.4, 7.6, BR, ['DERMATO', 'OFTALMO'], '#5a3a30');
  for (const [s, d] of [[2149.4, -19.6], [2160, -19.8]]) { k.bc(s, d, 0.42, 2.2, 0.12, 0.6, CON); for (const e of [-0.8, 0.8]) k.bc(s + e, d, 0, 0.3, 0.44, 0.5, 0xa86a5a); k.bloco(s, d, 2.2, 0.6); }
  preco(k, 2198, -37, 1.4, 5, VD, 'TAIADA', ['3,69', '5,79', '5,79']); abrigo(k, 2330, 2334.4, 8.8, VD);
}
function praca(k) {
  trilha(k, 2496, 2606, 8.6, 1.8); for (let i = 0; i < 20; i++) k.fita(2508 + i * 1.6, 10.5 + i * 1.5, 2509.6 + i * 1.6, 12 + i * 1.5, -0.02, 0.18, 2, 0xb8b2a6);
  for (const s of [2520, 2536, 2563]) banco(k, s, 10.6); banco(k, 2602, 10.4); for (const s of [2528, 2559]) poste(k, s, 10.4, 7, true); marco(k, 2559.6, 10.8, 1.2, 1.8, AZ, ['PRAÇA'], '#f4f4f1', 0.4);
  k.bc(2567.6, 18, 0, 10, 0.08, 5, 0xc8c4ba); for (const [s, d, c] of [[2564, 17, AZ], [2567, 19, AM], [2570, 17, AZ], [2571.6, 19.4, VM]]) { k.bc(s, d, 0, 0.12, 1.7, 0.12, c); k.bc(s, d, 1.5, 1.1, 0.1, 0.1, c); k.bc(s + 0.5, d, 0.4, 0.8, 0.1, 0.4, PR); k.bc(s - 0.5, d, 0, 0.1, 1.1, 0.1, c); k.bloco(s, d, 1.2, 0.5); }                 // academia ao ar livre
  k.bc(2547.6, 36, 0, 25, 0.06, 15, 0xe0c890); for (const s of [2535.4, 2559.8]) { for (const d of [28.8, 43.2]) k.c(s, d, k.alto(s, d), 0.06, 4, AZ); k.viga([s, 28.8, k.alto(s, 28.8) + 4], [s, 43.2, k.alto(s, 43.2) + 4], 0.06, AZ); for (let i = 1; i < 8; i++) k.c(s, 28.8 + i * 1.8, k.alto(s, 28.8 + i * 1.8), 0.02, 4, 0x6a8ac8); }   // quadra de areia com alambrado azul
  marco(k, 2451, -23.6, 1.5, 7.4, BR, ['BR', '', ''], '#1f7a4a'); k.bc(2451, -23.6, 4.6, 0.34, 0.9, 1.54, VD); k.bc(2451, -23.6, 5.5, 0.34, 0.3, 1.54, 0xe8902a);
  abrigo(k, 2638, 2642.4, -19.4, VD); k.bc(2628, 8.6, 0, 0.4, 0.8, 0.4, VM);
}
function iguape(k) {
  { const d = -23.4; k.bc(2761.4, d, 1.9, 2.6, 1.7, 0.12, AZ); letra(k, 2761.4, d + 0.05, 3.2, 2.2, 0.5, 'Safira VetCare', '#2a62b8', '#f4f4f1'); k.bc(2752.6, -27, 0, 3.4, 2.6, 0.4, 0xb8643e); letra(k, 2752.6, -26.8, 1.9, 2.4, 0.8, '2431', '#b8643e', '#4a2a20'); }
  { const d = -26; k.bc(2788.6, d, 3, 9, 4.4, 0.3, 0x4a4a78); for (const s of [2785.6, 2791.6]) k.bc(s, d, 0, 0.24, 3.2, 0.24, PR); letra(k, 2788.6, d + 0.1, 5.4, 6, 1.6, 'TIM', '#4a4a78', '#f4f4f1'); }
  preco(k, 2866.2, 11.6, 1.5, 5.8, BR, 'JPS', ['3,69', '5,34', '5,34', '5,79']); k.bc(2867.4, 9.6, 0, 0.9, 1.9, 0.1, 0xd8305a); letra(k, 2867.4, 9.5, 1.2, 0.8, 0.8, 'SEM PARAR', '#d8305a', '#f4f4f1');
  k.bc(2866.8, 11.6, 0, 2.6, 0.45, 1, 0xc06a58); k.bc(2866.8, 11.6, 0.45, 2.2, 0.6, 0.7, 0x5a8a3a); k.bloco(2866.8, 11.6, 2.6, 1);
}
function caixa(k) {                                                                                            // reservatório de concreto em cálice e placas da obra
  const s = 2934, d = 25, y = k.alto(s, d); k.c(s, d, y, 1.7, 22, 0xc8bca0); k.c(s, d, y, 1.76, 2.4, 0xe0dcd0); for (let i = 0; i < 9; i++) k.c(s, d, y + 21 + i * 0.7, 2 + i * 0.78, 0.72, 0xc0b498); k.c(s, d, y + 27.3, 8.6, 3, 0xccc0a4); k.c(s, d, y + 30.3, 8.8, 0.4, 0xb4a88c); k.bloco(s, d, 3.4, 3.4);
  k.bc(2922, 12.4, 1.5, 2.4, 2.4, 0.1, BR); for (const e of [-1, 1]) k.bc(2922 + e, 12.5, 0, 0.12, 1.6, 0.12, 0x8a6a48); letra(k, 2922, 12.3, 3.3, 2.2, 0.6, 'SUPRESSÃO DE ÁRVORES', '#f3f4f2', '#26282b');
  k.bc(2917.4, 13.4, 1.8, 5, 2.8, 0.1, 0x2f8a4a); for (const e of [-2, 2]) k.bc(2917.4 + e, 13.6, 0, 0.14, 2, 0.14, 0x8a6a48); letra(k, 2917.4, 13.3, 3.8, 4.6, 0.8, 'CONSTRUÇÃO', '#2f8a4a', '#f4f4f1');
  for (let i = 0; i < 12; i++) { k.bc(2936 + (i % 3) * 0.7, 9 + i * 3.4, -0.02, 6, 0.05, 3.5, 0xb09a78); k.bc(2968.4, 9 + i * 3.4, -0.02, 2, 0.06, 3.5, 0xa8a294); }
  for (const p of [2928, 2941, 2951, 3036]) vaso(k, p, -21.2);
}
function torres(k) { toldo(k, 3009.4, 10, 15.4); toldo(k, 3065, 10.4, 16, 3); toldo(k, 3131, 10.6, 16, 3.2); trilha(k, 3158, 3262, -23.4); for (const s of [3170, 3204, 3238]) poste(k, s, -21); }
function memphis(k) {
  { k.bc(3209.4, 9.2, 0, 2.6, 2, 0.24, 0xc8cac8); letra(k, 3209.4, 9, 1.2, 1.8, 1.1, 'M', '#c8cac8', '#3a3e3c'); letra(k, 3209.4, 9, 0.4, 2, 0.36, 'MEMPHIS', '#c8cac8', '#3a3e3c'); }
  toldo(k, 3354, 11, 18, 3.4); trilha(k, 3262, 3484, -22.4); for (const s of [3272, 3306, 3340, 3374, 3408, 3442, 3472]) poste(k, s, -20.6); { const s = 3340, d = -24.6; k.bc(s, d, 0.42, 2, 0.1, 0.5, BR); k.bc(s, d - 0.25, 0.5, 2, 0.5, 0.08, BR); for (const e of [-0.8, 0.8]) k.bc(s + e, d, 0, 0.1, 0.44, 0.44, BR); k.c(s + 2, d, k.alto(s + 2, d), 0.25, 0.8, VD); k.bloco(s, d, 2, 0.5); }
  letra(k, 3370.6, 9.8, 1.2, 4.6, 0.4, 'CLÍNICA DA FAMÍLIA CARD', '#e8eaea', '#24407a'); letra(k, 3370.6, 9.8, 0.7, 4.6, 0.36, 'www.clinicadafamiliacard.com.br', '#e8eaea', '#24407a'); k.bc(3375.8, 9.9, 0, 2.6, 1.7, 0.05, AZ);
}
function azimute(k) {
  letra(k, 3432, 9.8, 1.5, 4.2, 0.9, 'Bendita Beleza', '#c8a8b0', '#26282b'); { const d = 10.3; k.bc(3441.6, d, 2.6, 9, 1.6, 0.16, BR); k.bc(3449.6, d, 2.6, 6, 1.6, 0.16, BR); letra(k, 3438.6, d - 0.1, 3.4, 4, 0.6, '(12) 3302-0167', '#f3f4f2', '#2a4a9a'); k.bc(3444, d - 0.1, 2.4, 3, 2, 0.12, 0x2a6ad0); letra(k, 3444, d - 0.2, 3.3, 2.7, 0.8, 'CE AZIMUTE', '#2a6ad0', '#f4f4f1');
    [['Escola Bilíngue', '#c8302a'], ['Capoeira  Ballet', '#2f8a4a'], ['Ensino Religioso', '#e8702a']].forEach(([t, c], i) => letra(k, 3449.6, d - 0.1, 3.95 - i * 0.5, 4.6, 0.44, t, c, '#f4f4f1')); }
  for (const [s, c] of [[3437.8, 0xe8b83a], [3438.6, VM], [3439.4, 0x2f8a4a], [3440.2, 0xe88aa8]]) { k.bc(s, 9.9, 0.4, 0.5, 0.9, 0.06, c); k.bc(s, 9.88, 1.3, 0.4, 0.4, 0.06, 0xf0c8a0); }
  marco(k, 3548.6, 10, 1, 4.4, 0x7a4a30, ['Á', 'R', 'V', 'O', 'R', 'E'], '#f4ead8'); { const y = k.alto(3548.6, 10); k.c(3548.6, 10, y + 4.4, 0.7, 0.3, 0xd8c8a8); }
  trilha(k, 3560, 3592, 8, 2); marco(k, 3462, 9.6, 2.6, 0.5, PR, [], '#e8c86a', 2.7);
}
function quinta(k) {
  for (const s of [3565.6, 3574.4]) { k.bc(s, -23.4, 0, 1, 3.4, 1, 0x9a958a); k.bc(s, -23.4, 3.4, 1.3, 0.24, 1.3, 0xb4b0a4); }
  { const s = 3706, d = 12; k.bc(s, d, 0, 5, 3.4, 4, 0xf0f2f2); k.bc(s, d, 3.4, 7, 0.8, 5, 0x3a6ad0); k.bc(s, d - 0.02, 1.3, 3, 1.4, 4.06, 0x34404a); letra(k, s, d - 2.6, 3.8, 6, 0.5, 'QUINTA DAS FLORES', '#3a6ad0', '#d8e4f4'); k.bloco(s, d, 5, 4); }
  for (let i = 0; i < 34; i++) { k.bc(3672 + i * 0.5, 15.9, 2.5, 0.06, 1, 0.16, BR); if (i < 6) k.bc(3680.2, 15.9, 2.5 + i * 0.2, 17, 0.05, 0.16, BR); }                          // faixa de cobogó sobre o muro
  { const s = 3738, d = 24; for (const a of [-7, 7]) { k.c(s + a, d, k.alto(s + a, d), 0.08, 3.4, MET); k.bc(s + a * 0.92, d, 2.7, 0.08, 1, 1.6, 0x3a3e42); } }                  // tabelas da quadra
  trilha(k, 3640, 3800, -24); for (let s = 3650; s < 3800; s += 34) poste(k, s, -21);
}
function rodoil(k) {
  for (const [s, d, h] of [[3754.6, 10, 8.4], [3796.4, 11.6, 7]]) { k.bc(s, d, 0, 0.5, h, 1.9, BR); k.bc(s, d, 0, 0.54, h * 0.55, 1.94, VM); k.bc(s, d, h * 0.55, 0.54, 0.4, 1.94, 0xe8a83a); k.bloco(s, d, 0.5, 1.9); const y = -0.18; for (const r of ['N', 'S']) { const f = k.f(s, d, r); f.s('RodOil', 0, y + h - 1.6, 0.27, 1.7, 0.6, '#f3f4f2', '#c8302a'); f.s('3,69', 0, y + h * 0.42, 0.29, 1.6, 1, '#1c1e20', '#f4f4f1'); f.s('5,49', 0, y + h * 0.2, 0.29, 1.6, 1, '#1c1e20', '#f4f4f1'); } }
  for (const s of [3899.4, 3884.6]) { k.bc(s, 9.6, 0, 0.8, 3, 0.1, 0x24306a); 'LAVA RÁPIDO'.split(' ').forEach((t, i) => letra(k, s, 9.4, 2.2 - i * 0.9, 0.76, 0.4, t, '#24306a', '#e8d83a')); }
  letra(k, 3879.8, 9.8, 1.6, 6, 0.9, 'VENDE-SE', '#e4e4e0', '#c8302a'); trilha(k, 3800, 4000, -24); for (let s = 3820; s < 4000; s += 34) poste(k, s, -21);
}
function lagoa(k) {
  k.bc(4055, 11, 0, 0.4, 7, 1.4, 0xb8bcbe); k.bloco(4055, 11, 0.4, 1.4); for (const r of ['N', 'S']) k.f(4055, 11, r).s('Drogaria SP', 0, -0.18 + 6, 0.22, 1.3, 0.5, '#8a9094', '#f4f4f1');
  k.bc(4053, 11.4, 0, 9, 0.3, 3, 0x8a9a8a); k.bc(4053, 11.4, 0.1, 8.4, 0.24, 2.5, 0x8a6a4a); for (const s of [4051, 4054, 4056.4]) for (let i = 0; i < 6; i++) { const a = i * 1.05, y = k.alto(s, 11.4); k.viga([s, 11.4, y + 0.4], [s + Math.cos(a) * 0.8, 11.4 + Math.sin(a) * 0.8, y + 0.9], 0.05, 0x5a7a4a, 0.2); } k.bloco(4053, 11.4, 9, 3);
  { const d = 12.6; k.bc(4207, d, 2.4, 6, 1.6, 0.2, 0xe8e4dc); for (const s of [4204.4, 4209.6]) k.bc(s, d, 0, 0.3, 2.6, 0.3, 0xa8583c); letra(k, 4206, d - 0.1, 3.5, 4, 0.5, 'ADVOCACIA', '#e8e4dc', '#6a2a30'); letra(k, 4206.4, d - 0.1, 2.9, 4.6, 0.44, 'DIREITO DE FAMÍLIA', '#e8e4dc', '#6a2a30'); }
  trilha(k, 4000, 4236, -24); for (let s = 4020; s < 4236; s += 34) poste(k, s, -21); k.c(4180, 9.4, k.alto(4180, 9.4), 0.25, 0.9, VD);
}

export function addCidadeJardim(scene, world) {
  for (const [fn, s, d, L] of [[ibis, 190, -22, 320], [vituzzo, 645, 0, 300], [jacarandas, 812, 8, 280], [emborachado, 1100, 0, 340], [satelite, 1300, -22, 330], [mata, 1580, -20, 280], [itaipu, 1815, 0, 300], [plazas, 2230, 0, 320], [praca, 2550, 4, 340], [iguape, 2810, 0, 300], [caixa, 2960, 6, 420], [torres, 3130, 0, 330], [memphis, 3340, 0, 380], [azimute, 3500, 9, 300], [quinta, 3700, 0, 360], [rodoil, 3880, 0, 360], [lagoa, 4130, 0, 380]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
